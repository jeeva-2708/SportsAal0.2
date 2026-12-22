
  // credit: the wicket goes to the bowler.  fielder: a fielder can be recorded.
  const WICKETS = {
    bowled: { label: "Bowled", credit: true },
    caught: { label: "Caught", credit: true, fielder: true },
    lbw: { label: "LBW", credit: true },
    runout: { label: "Run out", credit: false, fielder: true },
    stumped: { label: "Stumped", credit: true, fielder: true },
    hitwicket: { label: "Hit wicket", credit: true },
    retired: { label: "Retired out", credit: false },
  };

  // Ways of getting out that are possible on each kind of delivery ("" = a normal legal ball).
  const ALLOWED = {
    "": ["bowled", "caught", "lbw", "runout", "stumped", "hitwicket"],
    wd: ["runout", "stumped", "hitwicket"],
    nb: ["runout"],
    b: ["runout"],
    lb: ["runout"],
  };

  const MATCH_TYPES = ["Limited overs", "Box cricket", "Friendly"];
  const BALLS = ["Tennis", "Leather", "Other"];
  const PITCHES = ["Turf", "Cement", "Matting", "Astroturf", "Rough"];
  const ROLES = ["Batter", "Bowler", "All-rounder", "Wicket-keeper"];

  const clean = (s, max = 40) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, max);
  const int = (v, lo, hi, dflt) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const oversStr = (balls, bpo = 6) => `${Math.floor(balls / bpo)}.${balls % bpo}`;
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  function uniqueNames(list) {
    const seen = new Set(), out = [];
    for (const raw of list || []) {
      const name = clean(raw), key = name.toLowerCase();
      if (name && !seen.has(key)) { seen.add(key); out.push(name); }
    }
    return out;
  }

  /* ---------- creating and changing a match ---------- */

  function createMatch(o) {
    const teams = [0, 1].map((i) => {
      const src = (o.teams && o.teams[i]) || {};
      // A squad is a list of { name, role, hand }; a plain list of names still works.
      const squad = Array.isArray(src.squad) ? src.squad.filter((p) => p && clean(p.name)) : [];
      const players = uniqueNames(squad.length ? squad.map((p) => p.name) : src.players);
      const key = (s) => clean(s).toLowerCase();
      const at = (name) => (name ? players.findIndex((p) => p.toLowerCase() === key(name)) : -1);
      return {
        name: clean(src.name) || `Team ${i + 1}`,
        players,
        meta: players.map((p) => { const q = squad.find((x) => key(x.name) === p.toLowerCase()) || {}; return { role: ROLES.includes(q.role) ? q.role : "", hand: q.hand === "L" ? "L" : q.hand === "R" ? "R" : "" }; }),
        captain: at(src.captain), keeper: at(src.keeper),
      };
    });
    const inf = o.info || {}, ovs = int(o.overs, 1, 100, 20);
    const ppFrom = int(inf.ppFrom, 1, ovs, 0), ppTo = int(inf.ppTo, 1, ovs, 0);
    const winner = o.toss && o.toss.winner === 1 ? 1 : 0;
    const decision = o.toss && o.toss.decision === "bowl" ? "bowl" : "bat";
    return {
      v: 1,
      id: o.id || uid(),
      created: o.created || Date.now(),
      title: clean(o.title, 80),
      venue: clean(o.venue, 80),
      date: /^\d{4}-\d{2}-\d{2}$/.test(o.date || "") ? o.date : "",
      overs: ovs,
      players: int(o.players, 2, 15, 11),
      bpo: 6,
      rules: { wide: int(o.rules && o.rules.wide, 0, 5, 1), noBall: int(o.rules && o.rules.noBall, 0, 5, 1) }, // penalty runs for a wide and for a no ball
      info: {
        type: MATCH_TYPES.includes(inf.type) ? inf.type : MATCH_TYPES[0],
        ball: BALLS.includes(inf.ball) ? inf.ball : BALLS[0],
        pitch: PITCHES.includes(inf.pitch) ? inf.pitch : "",
        city: clean(inf.city, 60), time: /^\d{2}:\d{2}$/.test(inf.time || "") ? inf.time : "",
        perBowler: int(inf.perBowler, 0, 50, 0), // most overs one bowler may bowl; 0 = no limit
        powerplay: ppFrom && ppTo && ppFrom <= ppTo ? [ppFrom, ppTo] : null, // overs, counted from 1
        umpires: clean(inf.umpires, 80), scorer: clean(inf.scorer, 40),
      },
      teams,
      toss: { winner, decision },
      innings: [{ bat: decision === "bat" ? winner : 1 - winner, events: [] }],
    };
  }

  // Adds a player to a team's list (or finds them, ignoring capitals) and returns their number in the list.
  function addPlayer(match, team, name) {
    name = clean(name);
    if (!name) return -1;
    const list = match.teams[team].players;
    const at = list.findIndex((x) => x.toLowerCase() === name.toLowerCase());
    if (at >= 0) return at;
    list.push(name);
    return list.length - 1;
  }

  const lastInnings = (match) => match.innings[match.innings.length - 1];

  function push(match, ev) {
    lastInnings(match).events.push(ev);
    return match;
  }

  function startSecondInnings(match) {
    if (match.innings.length !== 1 || !replay(match, 0, null).closed) return false;
    match.innings.push({ bat: 1 - match.innings[0].bat, events: [] });
    return true;
  }

  // Takes back the last thing that was entered. Returns { ev, n } (n = innings number) or null.
  function undo(match) {
    const n = match.innings.length - 1;
    const inn = match.innings[n];
    if (inn.events.length) return { ev: inn.events.pop(), n };
    if (n === 1) { match.innings.pop(); return { ev: { t: "innings" }, n: 0 }; }
    return null;
  }

  /* ---------- working out the score ---------- */

  function ballLabel(e, rules) {
    const ex = e.ex || "", r = Math.max(0, e.r | 0);
    let txt, cls;
    if (ex === "wd") { const t = rules.wide + r; txt = (t > 1 ? t : "") + "wd"; cls = "ex"; }
    else if (ex === "nb") { txt = "nb" + (r ? "+" + r + (e.from === "b" || e.from === "lb" ? e.from : "") : ""); cls = "ex"; }
    else if (ex === "b" || ex === "lb") { txt = r + ex; cls = "ex"; }
    else { txt = String(r); cls = r === 4 ? "four" : r === 6 ? "six" : r === 0 ? "dot" : "run"; }
    if (e.w) { txt = ex === "" && r === 0 ? "W" : txt + "+W"; cls = "wkt"; }
    return { txt, cls };
  }

  // Replays one innings from its events. `target` is the score to chase (second innings), otherwise null.
  function replay(match, n, target) {
    const inn = match.innings[n];
    const bpo = match.bpo || 6;
    const rules = Object.assign({ wide: 1, noBall: 1 }, match.rules);
    const maxBalls = match.overs * bpo;
    const maxWkts = match.players - 1;
    const S = {
      n, bat: inn.bat, bowl: 1 - inn.bat,
      target: target == null ? null : target,
      runs: 0, wkts: 0, balls: 0,
      extras: { b: 0, lb: 0, wd: 0, nb: 0 },
      batters: [],  // in the order they came in
      bowlers: [],  // in the order they first bowled
      overs: [],    // [{ no, bowlers, balls: [{txt, cls}], runs, conceded, legal, wkts }]
      fow: [],      // fall of wickets
      striker: null, nonStriker: null, bowler: null, lastOverBowler: null,
      partnership: { runs: 0, balls: 0 },
      closed: null, // null while the innings is on, else "allout" | "overs" | "chased" | "ended"
    };
    let over = null; // the over being bowled

    const batter = (p) => {
      let b = S.batters.find((x) => x.p === p);
      if (!b) { b = { p, runs: 0, balls: 0, fours: 0, sixes: 0, out: null, retired: false }; S.batters.push(b); }
      return b;
    };
    const bowlerRec = (p) => {
      let b = S.bowlers.find((x) => x.p === p);
      if (!b) { b = { p, balls: 0, runs: 0, wkts: 0, maidens: 0, wd: 0, nb: 0 }; S.bowlers.push(b); }
      return b;
    };
    const swap = () => { const s = S.striker; S.striker = S.nonStriker; S.nonStriker = s; };
    const leave = (p) => {
      if (S.striker === p) S.striker = null; else if (S.nonStriker === p) S.nonStriker = null;
      S.partnership = { runs: 0, balls: 0 };
    };
    const fall = (p) => {
      S.wkts++;
      S.fow.push({ n: S.wkts, score: S.runs, p, at: oversStr(S.balls, bpo) });
      leave(p);
    };

    for (const e of inn.events) {
      if (S.closed) break;
      if ((e.t === "bat" || e.t === "bowl") && !(Number.isInteger(e.p) && e.p >= 0)) continue;

      if (e.t === "bat") {
        // A batter walks in and takes whichever end is empty (the striker's end first).
        if (S.striker != null && S.nonStriker != null) continue;
        if (S.striker === e.p || S.nonStriker === e.p) continue;
        const known = S.batters.find((x) => x.p === e.p);
        if (known && known.out) continue;
        batter(e.p).retired = false;
        if (S.striker == null) S.striker = e.p; else S.nonStriker = e.p;
      } else if (e.t === "bowl") {
        S.bowler = e.p; // joins the bowling figures with the first ball, so a wrong pick leaves no trace
      } else if (e.t === "swap") {
        swap();
      } else if (e.t === "retire") {
        if (e.p !== S.striker && e.p !== S.nonStriker) continue;
        const b = batter(e.p);
        if (e.hurt) { b.retired = true; leave(e.p); }
        else {
          b.out = { k: "retired", bowler: null, f: null };
          fall(e.p);
          if (S.wkts >= maxWkts) S.closed = "allout";
        }
      } else if (e.t === "end") {
        S.closed = "ended";
      } else if (e.t === "ball") {
        if (S.striker == null || S.nonStriker == null || S.bowler == null) continue;
        const ex = e.ex || "";
        const r = Math.max(0, e.r | 0);
        // Off a no ball the runs are the batter's if it was hit, otherwise byes or leg byes.
        const from = ex === "nb" && (e.from === "b" || e.from === "lb") ? e.from : "bat";
        const legal = ex !== "wd" && ex !== "nb";
        const batRuns = ex === "" || (ex === "nb" && from === "bat") ? r : 0;
        let total = r, conceded = 0; // conceded = what goes against the bowler
        if (ex === "wd") { total = rules.wide + r; conceded = total; S.extras.wd += total; }
        else if (ex === "nb") {
          total = rules.noBall + r; conceded = rules.noBall + batRuns;
          S.extras.nb += rules.noBall;
          if (from !== "bat") S.extras[from] += r;
        }
        else if (ex === "b" || ex === "lb") S.extras[ex] += r;
        else conceded = r;

        const facing = S.striker;
        const st = batter(facing), bw = bowlerRec(S.bowler);
        st.runs += batRuns;
        if (ex !== "wd") st.balls++; // a wide is not a ball faced; a no ball is
        if (batRuns === 4) st.fours++; else if (batRuns === 6) st.sixes++;
        bw.runs += conceded;
        if (legal) bw.balls++;
        if (ex === "wd") bw.wd += total;
        if (ex === "nb") bw.nb++;
        S.runs += total;
        S.partnership.runs += total;
        if (ex !== "wd") S.partnership.balls++;

        if (!over) {
          over = { no: S.overs.length + 1, bowlers: [], balls: [], runs: 0, conceded: 0, legal: 0, wkts: 0 };
          S.overs.push(over);
        }
        if (!over.bowlers.includes(S.bowler)) over.bowlers.push(S.bowler);
        over.runs += total;
        over.conceded += conceded;
        if (legal) { over.legal++; S.balls++; }

        if (r % 2 === 1) swap(); // the batters crossed

        if (e.w && WICKETS[e.w.k]) {
          const k = e.w.k;
          // Only a run out can dismiss either batter; everything else is the batter who faced.
          const who = k === "runout" && (e.w.who === S.striker || e.w.who === S.nonStriker) ? e.w.who : facing;
          batter(who).out = { k, bowler: WICKETS[k].credit ? S.bowler : null, f: e.w.f == null ? null : e.w.f };
          if (WICKETS[k].credit) bw.wkts++;
          over.wkts++;
          fall(who);
        }
        over.balls.push(ballLabel(e, rules));

        if (over.legal >= bpo) {
          // Over complete: a maiden if nothing went against the bowler, then the batters change ends.
          if (over.conceded === 0 && over.bowlers.length === 1) bw.maidens++;
          S.lastOverBowler = S.bowler;
          S.bowler = null;
          over = null;
          swap();
        }

        if (S.target != null && S.runs >= S.target) S.closed = "chased";
        else if (S.wkts >= maxWkts) S.closed = "allout";
        else if (S.balls >= maxBalls) S.closed = "overs";
      }
    }

    S.over = over; // the over in progress, or null between overs
    S.maxBalls = maxBalls;
    S.ballsLeft = Math.max(0, maxBalls - S.balls);
    S.oversText = oversStr(S.balls, bpo);
    S.rr = S.balls ? (S.runs * bpo) / S.balls : 0;
    S.extrasTotal = S.extras.b + S.extras.lb + S.extras.wd + S.extras.nb;
    if (S.target != null) {
      S.required = Math.max(0, S.target - S.runs);
      S.rrr = S.ballsLeft ? (S.required * bpo) / S.ballsLeft : 0;
    }
    // What the scorer has to choose before the next ball can be entered.
    S.need = S.closed ? null
      : S.striker == null ? "striker"
      : S.nonStriker == null ? "nonStriker"
      : S.bowler == null ? "bowler"
      : null;
    return S;
  }

  // The whole match: both innings, what stage it is at, and the result once it is over.
  function compute(match) {
    const a = replay(match, 0, null);
    const b = match.innings[1] ? replay(match, 1, a.runs + 1) : null;
    const t = match.teams;
    let result = null;
    if (b && b.closed) {
      if (b.runs >= b.target) {
        const w = match.players - 1 - b.wkts;
        result = { winner: b.bat, text: `${t[b.bat].name} won by ${plural(w, "wicket")}`, note: b.ballsLeft ? `${plural(b.ballsLeft, "ball")} left` : "" };
      } else if (b.runs === b.target - 1) {
        result = { winner: null, text: "Match tied", note: "" };
      } else {
        result = { winner: a.bat, text: `${t[a.bat].name} won by ${plural(b.target - 1 - b.runs, "run")}`, note: "" };
      }
    }
    const stage = !a.closed ? "first" : !b ? "break" : !b.closed ? "second" : "done";
    return { innings: b ? [a, b] : [a], stage, target: a.closed ? a.runs + 1 : null, result };
  }

  /* ---------- words for the scorecard ---------- */

  function howOut(match, S, b) {
    if (!b.out) return b.retired ? "retired hurt" : "not out";
    const names = match.teams[S.bowl].players;
    const bw = b.out.bowler != null ? names[b.out.bowler] : "";
    const f = b.out.f != null ? names[b.out.f] : "";
    switch (b.out.k) {
      case "bowled": return `b ${bw}`;
      case "caught": return !f ? `caught b ${bw}` : b.out.f === b.out.bowler ? `c & b ${bw}` : `c ${f} b ${bw}`;
      case "lbw": return `lbw b ${bw}`;
      case "stumped": return f ? `st ${f} b ${bw}` : `stumped b ${bw}`;
      case "hitwicket": return `hit wicket b ${bw}`;
      case "runout": return f ? `run out (${f})` : "run out";
      default: return "retired out";
    }
  }

  // One line saying where the match stands.
  function statusLine(match, C) {
    C = C || compute(match);
    const t = match.teams, a = C.innings[0], b = C.innings[1];
    if (C.stage === "done") return C.result.text;
    if (C.stage === "second") return `${t[b.bat].name} need ${plural(b.required, "run")} from ${plural(b.ballsLeft, "ball")}`;
    if (C.stage === "break") return `${t[a.bowl].name} need ${a.runs + 1} to win`;
    return a.balls || a.runs ? `${t[a.bat].name} batting first` : "Not started yet";
  }

  // What an event was, in words (used for the "Undone: ..." message).
  function describe(match, n, e) {
    const inn = match.innings[n] || lastInnings(match);
    const bat = match.teams[inn.bat].players, bowl = match.teams[1 - inn.bat].players;
    if (e.t === "bat") return `${bat[e.p]} coming in`;
    if (e.t === "bowl") return `${bowl[e.p]} to bowl`;
    if (e.t === "swap") return "strike swap";
    if (e.t === "retire") return `${bat[e.p]} retiring`;
    if (e.t === "end") return "end of innings";
    if (e.t === "innings") return "start of the second innings";
    if (e.w) return "wicket";
    const r = e.r | 0;
    if (e.ex === "wd") return "wide";
    if (e.ex === "nb") return "no ball";
    if (e.ex === "b") return plural(r, "bye");
    if (e.ex === "lb") return plural(r, "leg bye");
    return r === 0 ? "dot ball" : plural(r, "run");
  }

  // A short text version of the scorecard, for pasting into WhatsApp (*bold* is WhatsApp's own marking).
  function summaryText(match) {
    const C = compute(match), t = match.teams, L = [];
    L.push(`\ud83c\udfcf *${t[C.innings[0].bat].name} vs ${t[C.innings[0].bowl].name}*`);
    const meta = [match.title, match.venue, match.date].filter(Boolean).join(" \u00b7 ");
    if (meta) L.push(meta);
    for (const S of C.innings) {
      const bat = t[S.bat].players, bowl = t[S.bowl].players;
      L.push("");
      L.push(`*${t[S.bat].name}* ${S.runs}/${S.wkts} (${S.oversText} ov)`);
      const topBat = S.batters.filter((b) => b.balls || b.runs)
        .sort((x, y) => y.runs - x.runs || x.balls - y.balls).slice(0, 3)
        .map((b) => `${bat[b.p]} ${b.runs}${b.out ? "" : "*"} (${b.balls})`);
      if (topBat.length) L.push("Bat: " + topBat.join(", "));
      const topBowl = S.bowlers.filter((b) => b.wkts)
        .sort((x, y) => y.wkts - x.wkts || x.runs - y.runs).slice(0, 3)
        .map((b) => `${bowl[b.p]} ${b.wkts}/${b.runs} (${oversStr(b.balls, match.bpo || 6)})`);
      if (topBowl.length) L.push("Bowl: " + topBowl.join(", "));
    }
    L.push("");
    L.push(C.result ? `\ud83c\udfc6 ${C.result.text}${C.result.note ? ` (${C.result.note})` : ""}` : statusLine(match, C));
    L.push("Scored on Sportsaal");
    return L.join("\n");
  }

  // Is the over now being bowled inside the power play?
  function inPowerplay(match, S) {
    const pp = match.info && match.info.powerplay;
    if (!pp || S.closed) return false;
    const over = Math.floor(S.balls / (match.bpo || 6)) + 1;
    return over >= pp[0] && over <= pp[1];
  }
  // A player's name with (c) / (wk) after it, as on a scorecard.
  function nameTag(match, team, p) {
    const t = match.teams[team];
    return t.players[p] + (t.captain === p ? " (c)" : "") + (t.keeper === p ? " (wk)" : "");
  }

export { MATCH_TYPES, BALLS, PITCHES, ROLES, inPowerplay, nameTag, WICKETS, ALLOWED, createMatch, addPlayer, push, undo, startSecondInnings, compute, howOut, statusLine, describe, summaryText, oversStr, plural };
export default { MATCH_TYPES, BALLS, PITCHES, ROLES, inPowerplay, nameTag, WICKETS, ALLOWED, createMatch, addPlayer, push, undo, startSecondInnings, compute, howOut, statusLine, describe, summaryText, oversStr, plural };
