/**
 * In-memory Server-Sent Events (SSE) hub per league.
 * Replaces Supabase Realtime postgres_changes channels.
 */

const leagueClients = new Map(); // leagueId -> Set<res>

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

export function broadcastLeagueEvent(leagueId, eventName, payload) {
  const set = leagueClients.get(leagueId);
  if (!set || set.size === 0) return;

  const data = JSON.stringify(payload ?? {});
  const frame = `event: ${eventName}\ndata: ${data}\n\n`;

  for (const res of set) {
    try {
      res.write(frame);
    } catch {
      removeLeagueClient(leagueId, res);
    }
  }
}

export function closeLeagueClients(leagueId, reason = 'closed') {
  const set = leagueClients.get(leagueId);
  if (!set || set.size === 0) return;

  const frame = `event: access_closed\ndata: ${JSON.stringify({ reason })}\n\n`;
  for (const res of set) {
    try {
      res.write(frame);
      res.end();
    } catch {
      // ignore
    }
  }
  leagueClients.delete(leagueId);
}
