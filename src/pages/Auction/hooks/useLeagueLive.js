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

  const loadLeague = useCallback(async () => {
    if (!leagueId) {
      throw new Error("This link is missing the league. Open it from the league's links page.");
    }
    const snap = await auctionApi.getLeague(leagueId);
    if (snap.closed) {
      applyAccess(snap.access);
      setClosed(true);
      throw new Error('Access to this auction has ended.');
    }
    setLeague(snap.league);
    setTeams(snap.teams || []);
    setPlayers(snap.players || []);
    setLive(snap.live || null);
    applyAccess(snap.access);
    setReady(true);
    return snap;
  }, [leagueId, applyAccess]);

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
    let tick = 0;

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

        await loadLeague();
        if (!active) return;

        // Subscribe to SSE live updates
        let firstConnect = true;
        const sseUrl = `/api/auction/leagues/${encodeURIComponent(leagueId)}/events`;
        eventSource = new EventSource(sseUrl);

        eventSource.addEventListener('ready', async () => {
          if (!active) return;
          setConnected(true);
          if (!firstConnect) {
            try {
              await loadLeague();
              onPlayersOrAllRef.current?.('all');
            } catch {
              // ignore reconnect reload failures
            }
          }
          firstConnect = false;
        });

        eventSource.addEventListener('live', (e) => {
          if (!active) return;
          if (holdLiveRef?.current) return;
          try {
            const payload = JSON.parse(e.data);
            if (payload?.row) setLive(payload.row);
          } catch {
            // ignore
          }
        });

        eventSource.addEventListener('players', (e) => {
          if (!active) return;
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

        eventSource.addEventListener('teams', (e) => {
          if (!active) return;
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

        eventSource.addEventListener('league', (e) => {
          if (!active) return;
          try {
            const payload = JSON.parse(e.data);
            if (payload?.row) setLeague(payload.row);
          } catch {
            // ignore
          }
        });

        eventSource.addEventListener('access', () => {
          if (!active) return;
          refreshAccess();
        });

        eventSource.addEventListener('all', async () => {
          if (!active) return;
          try {
            await loadLeague();
            onPlayersOrAllRef.current?.('all');
          } catch {
            // ignore
          }
        });

        eventSource.addEventListener('access_closed', () => {
          if (!active) return;
          setClosed(true);
          eventSource?.close();
        });

        eventSource.onerror = () => {
          if (!active) return;
          setConnected(false);
        };

        // 15-second access countdown tick & 2-minute server check
        accessInterval = setInterval(() => {
          tick++;
          setAccess((prev) => {
            if (!prev) return prev;
            const ms = prev.ends_at
              ? Date.parse(prev.ends_at) - (Date.now() + (prev.offset || 0))
              : null;
            if ((ms !== null && ms <= 0) || tick % 8 === 0) {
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
      if (eventSource) eventSource.close();
      if (accessInterval) clearInterval(accessInterval);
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
