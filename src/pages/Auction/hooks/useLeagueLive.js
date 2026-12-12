import { useState, useEffect, useCallback, useRef } from 'react';
import { auctionApi } from '../utils/auctionApi.js';

function upsertRow(list, row) {
  const idx = list.findIndex((x) => x.id === row.id);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = { ...next[idx], ...row };
    return next;
  }
  return [...list, row];
}

function mergePreservingMedia(prevList, nextList, mediaKey) {
  if (!Array.isArray(nextList)) return [];
  const prevById = new Map((prevList || []).map((item) => [item.id, item]));
  return nextList.map((item) => {
    if (item[mediaKey] !== undefined) return item;
    const prev = prevById.get(item.id);
    return prev && prev[mediaKey] !== undefined
      ? { ...item, [mediaKey]: prev[mediaKey] }
      : item;
  });
}

export function useLeagueLive(leagueId, options = {}) {
  const { requireRole = null, accessKey = null, holdLiveRef = null, onPlayersOrAll = null } = options;

  const [league, setLeague] = useState(null);
  const [teams, setTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [live, setLive] = useState(null);
  const [access, setAccess] = useState(null);
  const [ready, setReady] = useState(false);
  const [connected, setConnected] = useState(false);
  const [closed, setClosed] = useState(false);
  const [fatalError, setFatalError] = useState('');

  const onPlayersOrAllRef = useRef(onPlayersOrAll);
  onPlayersOrAllRef.current = onPlayersOrAll;
  const connectedRef = useRef(false);
  const loadSeqRef = useRef(0);

  const applyAccess = useCallback((a) => {
    if (!a) return a;
    const offset = Date.parse(a.now) - Date.now();
    const enriched = { ...a, offset };
    setAccess(enriched);
    if (!enriched.open) {
      setClosed(true);
    }
    return enriched;
  }, []);

  const loadLeague = useCallback(
    async ({ includeMedia = true } = {}) => {
      if (!leagueId) {
        throw new Error("This link is missing the league. Open it from the league's links page.");
      }
      const seq = ++loadSeqRef.current;
      const snap = await auctionApi.getLeague(leagueId, { includeMedia });
      if (seq !== loadSeqRef.current) return snap;
      if (snap.closed) {
        applyAccess(snap.access);
        setClosed(true);
        throw new Error('Access to this auction has ended.');
      }
      setLeague(snap.league);
      setTeams((prev) =>
        includeMedia ? snap.teams || [] : mergePreservingMedia(prev, snap.teams || [], 'logo')
      );
      setPlayers((prev) =>
        includeMedia ? snap.players || [] : mergePreservingMedia(prev, snap.players || [], 'photo')
      );
      if (includeMedia || !holdLiveRef?.current) {
        setLive(snap.live || null);
      }
      applyAccess(snap.access);
      setReady(true);
      return snap;
    },
    [leagueId, applyAccess, holdLiveRef]
  );

  const refreshAccess = useCallback(async () => {
    if (!leagueId) return null;
    try {
      const a = await auctionApi.getAccess(leagueId);
      return applyAccess(a);
    } catch {
      return null;
    }
  }, [leagueId, applyAccess]);

  useEffect(() => {
    let active = true;
    let eventSource = null;
    let accessInterval = null;
    let reconnectTimer = null;
    let snapshotRetryTimer = null;
    let tick = 0;
    let firstConnect = true;
    let retryDelayMs = 2000;

    const markConnected = (val) => {
      connectedRef.current = val;
      setConnected(val);
    };

    const scheduleSnapshotRefresh = () => {
      if (!active || snapshotRetryTimer) return;
      snapshotRetryTimer = setTimeout(async () => {
        snapshotRetryTimer = null;
        if (!active) return;
        try {
          await loadLeague({ includeMedia: false });
          if (!active) return;
          onPlayersOrAllRef.current?.('all');
          markConnected(true);
        } catch {
          markConnected(false);
          scheduleSnapshotRefresh();
        }
      }, 1500 + Math.floor(Math.random() * 2000));
    };

    function openStream() {
      if (!active) return;
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }

      const sseUrl = `/api/auction/leagues/${encodeURIComponent(leagueId)}/events`;
      const es = new EventSource(sseUrl);
      eventSource = es;

      es.addEventListener('ready', async (e) => {
        if (!active || eventSource !== es) return;
        retryDelayMs = 2000;

        let info = null;
        try {
          info = e?.data ? JSON.parse(e.data) : null;
        } catch {
          info = null;
        }

        if (firstConnect) {
          firstConnect = false;
          markConnected(true);
          return;
        }

        // If the server replayed missed events via Last-Event-ID, skip full snapshot reload
        if (info?.replayed) {
          markConnected(true);
          return;
        }

        try {
          await loadLeague({ includeMedia: false });
          if (!active) return;
          onPlayersOrAllRef.current?.('all');
          markConnected(true);
        } catch {
          if (!active) return;
          markConnected(false);
          scheduleSnapshotRefresh();
        }
      });

      es.addEventListener('live', (e) => {
        if (!active || eventSource !== es) return;
        if (holdLiveRef?.current) return;
        try {
          const payload = JSON.parse(e.data);
          if (payload?.row) setLive(payload.row);
        } catch {
          // ignore
        }
      });

      es.addEventListener('players', (e) => {
        if (!active || eventSource !== es) return;
        try {
          const payload = JSON.parse(e.data);
          if (payload.eventType === 'DELETE') {
            setPlayers((prev) => prev.filter((x) => x.id !== payload.old?.id));
          } else if (payload.row) {
            setPlayers((prev) =>
              upsertRow(prev, payload.row).sort((a, b) => a.no - b.no)
            );
          }
          onPlayersOrAllRef.current?.('players');
        } catch {
          // ignore
        }
      });

      es.addEventListener('teams', (e) => {
        if (!active || eventSource !== es) return;
        try {
          const payload = JSON.parse(e.data);
          if (payload.eventType === 'DELETE') {
            setTeams((prev) => prev.filter((x) => x.id !== payload.old?.id));
          } else if (payload.row) {
            setTeams((prev) => upsertRow(prev, payload.row));
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('league', (e) => {
        if (!active || eventSource !== es) return;
        try {
          const payload = JSON.parse(e.data);
          if (payload?.row) setLeague(payload.row);
        } catch {
          // ignore
        }
      });

      es.addEventListener('access', () => {
        if (!active || eventSource !== es) return;
        refreshAccess();
      });

      es.addEventListener('all', async () => {
        if (!active || eventSource !== es) return;
        try {
          await loadLeague({ includeMedia: false });
          onPlayersOrAllRef.current?.('all');
        } catch {
          // ignore
        }
      });

      es.addEventListener('access_closed', () => {
        if (!active || eventSource !== es) return;
        markConnected(false);
        setClosed(true);
        es.close();
      });

      es.onerror = async () => {
        if (!active || eventSource !== es) return;
        markConnected(false);

        // If browser gave up (e.g. 403 / 503 HTML proxy error), check access and manually recover
        if (es.readyState === EventSource.CLOSED) {
          es.close();
          if (eventSource === es) eventSource = null;

          const acc = await refreshAccess();
          if (!active || (acc && !acc.open)) return;

          if (!reconnectTimer) {
            const jitter = Math.floor(Math.random() * 2000);
            const wait = retryDelayMs + jitter;
            retryDelayMs = Math.min(15000, Math.round(retryDelayMs * 1.6));
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              openStream();
            }, wait);
          }
        }
      };
    }

    async function init() {
      try {
        if (!leagueId) {
          throw new Error("This link is missing the league. Open it from the league's links page.");
        }
        if (requireRole) {
          const { role } = await auctionApi.whoami(leagueId, accessKey);
          if (requireRole === 'admin' && role !== 'admin') {
            throw new Error("This auctioneer link is not valid. Open it from the league's links page.");
          }
          if (requireRole === 'org' && !role) {
            throw new Error('This organizer link is not valid. Ask the league admin for the correct link.');
          }
        }

        await loadLeague({ includeMedia: true });
        if (!active) return;

        openStream();

        // 15-second access countdown tick; poll server only when disconnected or near expiry
        accessInterval = setInterval(() => {
          tick++;
          setAccess((prev) => {
            if (!prev) return prev;
            const ms = prev.ends_at
              ? Date.parse(prev.ends_at) - (Date.now() + (prev.offset || 0))
              : null;
            const nearExpiry = ms !== null && ms <= 180000;
            if ((ms !== null && ms <= 0) || (tick % 8 === 0 && (!connectedRef.current || nearExpiry))) {
              refreshAccess();
            }
            return { ...prev };
          });
        }, 15000);
      } catch (err) {
        if (!active) return;
        if (err?.data?.closed) {
          applyAccess(err.data.access);
          setClosed(true);
        } else {
          setFatalError(err.message || "Can't open this league");
        }
      }
    }

    init();

    return () => {
      active = false;
      connectedRef.current = false;
      if (eventSource) eventSource.close();
      if (accessInterval) clearInterval(accessInterval);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (snapshotRetryTimer) clearTimeout(snapshotRetryTimer);
    };
  }, [leagueId, requireRole, accessKey, loadLeague, refreshAccess, applyAccess, holdLiveRef]);

  return {
    league,
    setLeague,
    teams,
    setTeams,
    players,
    setPlayers,
    live,
    setLive,
    access,
    ready,
    connected,
    closed,
    fatalError,
    loadLeague,
    refreshAccess,
  };
}
