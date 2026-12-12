async function apiFetch(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  let res;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    throw new Error("Can't reach the server — check your internet connection.");
  }

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text || `HTTP ${res.status}` };
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const auctionApi = {
  // Auth / Login
  customerLogin: (username, password) =>
    apiFetch('/api/auction/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  whoami: (leagueId, key) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/whoami?k=${encodeURIComponent(key || '')}`),

  getAccess: (leagueId) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/access`),

  getLeague: (leagueId, { includeMedia = true } = {}) =>
    apiFetch(
      `/api/auction/leagues/${encodeURIComponent(leagueId)}${includeMedia ? '' : '?includeMedia=0'}`
    ),

  getLinks: (leagueId, key) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/links?k=${encodeURIComponent(key)}`),

  // Organizer
  saveSettings: (leagueId, key, name, settings) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/settings`, {
      method: 'PUT',
      body: JSON.stringify({ k: key, name, settings }),
    }),

  saveTeam: (leagueId, key, team) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/teams`, {
      method: 'POST',
      body: JSON.stringify({ k: key, team }),
    }),

  deleteTeam: (leagueId, key, teamId) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/teams/${encodeURIComponent(teamId)}?k=${encodeURIComponent(key)}`, {
      method: 'DELETE',
    }),

  getPrivatePlayers: (leagueId, key) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/private?k=${encodeURIComponent(key)}`),

  savePlayer: (leagueId, key, player, phone, cricheroes) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/players`, {
      method: 'POST',
      body: JSON.stringify({ k: key, player, phone, cricheroes }),
    }),

  deletePlayer: (leagueId, key, playerId) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/players/${encodeURIComponent(playerId)}?k=${encodeURIComponent(key)}`, {
      method: 'DELETE',
    }),

  // Auctioneer
  startAuction: (leagueId, key) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/start`, {
      method: 'POST',
      body: JSON.stringify({ k: key }),
    }),

  loadPlayer: (leagueId, key, playerId) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/load-player`, {
      method: 'POST',
      body: JSON.stringify({ k: key, playerId }),
    }),

  setBid: (leagueId, key, bid, log, restart = false, expectedUpdatedAt = null) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/bid`, {
      method: 'POST',
      body: JSON.stringify({ k: key, bid, log, restart, expectedUpdatedAt }),
    }),

  setTimer: (leagueId, key, paused, phase) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/timer`, {
      method: 'POST',
      body: JSON.stringify({ k: key, paused, phase }),
    }),

  sell: (leagueId, key, teamId) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/sell`, {
      method: 'POST',
      body: JSON.stringify({ k: key, teamId }),
    }),

  unsold: (leagueId, key) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/unsold`, {
      method: 'POST',
      body: JSON.stringify({ k: key }),
    }),

  undoResult: (leagueId, key) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/undo-result`, {
      method: 'POST',
      body: JSON.stringify({ k: key }),
    }),

  resetAuction: (leagueId, key) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/reset`, {
      method: 'POST',
      body: JSON.stringify({ k: key }),
    }),

  reauction: (leagueId, key, players, allUnsold) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/reauction`, {
      method: 'POST',
      body: JSON.stringify({ k: key, players, allUnsold }),
    }),

  setScreen: (leagueId, key, screen) =>
    apiFetch(`/api/auction/leagues/${encodeURIComponent(leagueId)}/screen`, {
      method: 'POST',
      body: JSON.stringify({ k: key, screen }),
    }),

  // Owner Panel
  ownerLogin: (pass) =>
    apiFetch('/api/auction/owner/login', {
      method: 'POST',
      body: JSON.stringify({ pass }),
    }),

  ownerLogout: (token) =>
    apiFetch('/api/auction/owner/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),

  ownerList: (token) =>
    apiFetch('/api/auction/owner/leagues', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  ownerCreate: (token, payload) =>
    apiFetch('/api/auction/owner/leagues', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  ownerAction: (token, leagueId, action, value = null) =>
    apiFetch(`/api/auction/owner/leagues/${encodeURIComponent(leagueId)}/action`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, value }),
    }),
};
