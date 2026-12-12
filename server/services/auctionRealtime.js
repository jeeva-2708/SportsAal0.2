/**
 * In-memory Server-Sent Events (SSE) hub per league with bounded replay buffer.
 * Supports Last-Event-ID replay across short disconnects (e.g., 120s proxy timeouts).
 */

const MAX_BUFFER_EVENTS = 100;
const leagueClients = new Map(); // leagueId -> Set<res>
const leagueBuffers = new Map(); // leagueId -> { seq: number, events: Array<{ id: number, frame: string }> }

function getOrCreateBuffer(leagueId) {
  let buf = leagueBuffers.get(leagueId);
  if (!buf) {
    buf = { seq: 0, events: [] };
    leagueBuffers.set(leagueId, buf);
  }
  return buf;
}

export function addLeagueClient(leagueId, res) {
  if (!leagueClients.has(leagueId)) {
    leagueClients.set(leagueId, new Set());
  }
  leagueClients.get(leagueId).add(res);
}

export function removeLeagueClient(leagueId, res) {
  const set = leagueClients.get(leagueId);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) {
    leagueClients.delete(leagueId);
  }
}

export function getLeagueEventSeq(leagueId) {
  return leagueBuffers.get(leagueId)?.seq || 0;
}

export function replayLeagueEvents(leagueId, lastEventIdRaw, res) {
  const buf = leagueBuffers.get(leagueId);
  const currentSeq = buf?.seq || 0;
  const lastId = Number(lastEventIdRaw);

  if (!buf || !Number.isFinite(lastId) || lastId <= 0) {
    return { replayed: false, seq: currentSeq, count: 0 };
  }

  // If client is already caught up to the latest event
  if (lastId >= currentSeq) {
    return { replayed: true, seq: currentSeq, count: 0 };
  }

  const oldestId = buf.events.length > 0 ? buf.events[0].id : currentSeq + 1;
  // If client missed more events than our ring buffer retains, require a snapshot refresh
  if (lastId < oldestId - 1) {
    return { replayed: false, seq: currentSeq, count: 0 };
  }

  let count = 0;
  for (const ev of buf.events) {
    if (ev.id > lastId) {
      if (res.writableEnded || res.destroyed) break;
      res.write(ev.frame);
      count++;
    }
  }
  return { replayed: true, seq: currentSeq, count };
}

export function broadcastLeagueEvent(leagueId, eventName, payload) {
  const buf = getOrCreateBuffer(leagueId);
  buf.seq += 1;
  const id = buf.seq;
  const data = JSON.stringify(payload ?? {});
  const frame = `id: ${id}\nevent: ${eventName}\ndata: ${data}\n\n`;

  buf.events.push({ id, frame });
  if (buf.events.length > MAX_BUFFER_EVENTS) {
    buf.events.shift();
  }

  const set = leagueClients.get(leagueId);
  if (!set || set.size === 0) return;

  for (const res of set) {
    if (res.writableEnded || res.destroyed) {
      removeLeagueClient(leagueId, res);
      continue;
    }
    try {
      res.write(frame);
    } catch {
      removeLeagueClient(leagueId, res);
    }
  }
}

export function closeLeagueClients(leagueId, reason = 'closed') {
  leagueBuffers.delete(leagueId);
  const set = leagueClients.get(leagueId);
  if (!set || set.size === 0) return;

  const frame = `event: access_closed\ndata: ${JSON.stringify({ reason })}\n\n`;
  for (const res of set) {
    try {
      if (!res.writableEnded && !res.destroyed) {
        res.write(frame);
        res.end();
      }
    } catch {
      // ignore
    }
  }
  leagueClients.delete(leagueId);
}
