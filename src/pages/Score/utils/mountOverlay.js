/* Sportsaal score overlay: ONE page for OBS. It always shows the score bar, plays FOUR / SIX / OUT animations by
   itself, shows a summary at the end of each over and innings, and shows whatever the studio page asks for. */
import { SCORE_THEMES, SCORE_LAYOUT_COLOURS } from './scoreThemes.js';
export function mountScoreOverlay(stage, { streamKey = 'main', demoOk = false } = {}) {
  let disposed = false;
  const STREAM = /^[a-z0-9]{1,12}$/.test(streamKey) ? streamKey : 'main';
  
          stage.innerHTML = '<div id="under"></div><div id="brand"></div><div id="bar"></div><div id="side"></div><div id="panel"></div><div id="fx"></div>';
  const byId = (id) => stage.querySelector("#" + id);
  const EVERY = 1000;

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ballsOf = (overs) => { const [o, b] = String(overs || "0").split("."); return (parseInt(o, 10) || 0) * 6 + (parseInt(b, 10) || 0); };
  const shortName = (name) => {
    const w = String(name || "").replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean);
    return !w.length ? "" : (w.length === 1 ? w[0].slice(0, 3) : w.map((x) => x[0]).join("").slice(0, 4)).toUpperCase();
  };

  // Black or white text, whichever reads better on a colour.
  function textOn(hex) {
    const n = parseInt(hex.slice(1), 16);
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255) > 0.42 ? "#14100f" : "#ffffff";
  }
  let themeKey = "";
  function setTheme(key, layout) {
    if (key + layout === themeKey) return;
    themeKey = key + layout;
    const own = (SCORE_LAYOUT_COLOURS || {})[layout || "classic"];
    const t = key === "orig" && own ? { a: own[0], b: own[1] } : SCORE_THEMES[key] || SCORE_THEMES.sportsaal;
    const target = (stage.parentElement || document.documentElement).style;
    target.setProperty("--a", t.a); target.setProperty("--b", t.b);
    target.setProperty("--on-a", textOn(t.a)); target.setProperty("--on-b", textOn(t.b));
    const root = document.documentElement.style;
    root.setProperty("--a", t.a); root.setProperty("--b", t.b);
    root.setProperty("--on-a", textOn(t.a)); root.setProperty("--on-b", textOn(t.b));
  }

  function fit() { stage.style.transform = `translate(-50%, -50%) scale(${Math.min(innerWidth / 1920, innerHeight / 1080)})`; }
  window.addEventListener("resize", fit);
  fit();

  const DEMO = {
    ok: true, id: "demo", status: "live", live: true, title: "Sample Premier League", round: "Final", ground: "City Ground", overs: 20,
    toss: "Toss: Royal Kings opt to field", result: "", note: "",
    teams: [
      { name: "Red Strikers", short: "RS", logo: "", score: "168/6", overs: "20.0", rr: "8.40", runs: 168, wkts: 6, inning: 1 },
      { name: "Royal Kings", short: "RK", logo: "", score: "121/3", overs: "14.2", rr: "8.44", runs: 121, wkts: 3, inning: 2 },
    ],
    batting: 1,
    batters: [{ name: "Senthil Kumar", runs: 54, balls: 36, fours: 5, sixes: 2, strike: true }, { name: "Naveen", runs: 23, balls: 15, fours: 2, sixes: 1 }],
    bowler: { name: "Gokul", overs: "2.2", maidens: 0, runs: 19, wickets: 1, econ: "8.14" },
    recent: ["1", "4", "0", "W", "6", "1", "0wd", "2"],
    chase: { target: 169, need: 48, balls: 34, rrr: "8.47" },
    extra: { partnership: "41(27)", lastWicket: "Ashwin 28(19)", projected: 0 },
    innings: [
      { team: "Red Strikers", score: "168/6", overs: "20.0", bat: [{ name: "Surya", runs: 72, balls: 44 }, { name: "Arun", runs: 31, balls: 22 }, { name: "Dinesh", runs: 24, balls: 12 }], bowl: [{ name: "Siva", overs: "4", runs: 26, wickets: 3 }, { name: "Mani", overs: "4", runs: 31, wickets: 2 }] },
      { team: "Royal Kings", score: "121/3", overs: "14.2", bat: [{ name: "Senthil Kumar", runs: 54, balls: 36 }, { name: "Ashwin", runs: 28, balls: 19 }, { name: "Naveen", runs: 23, balls: 15 }], bowl: [{ name: "Gokul", overs: "2.2", runs: 19, wickets: 1 }, { name: "Hari", overs: "3", runs: 22, wickets: 1 }] },
    ],
  };

  /* ---------- the studio's edits (names, logos, title) laid over the CricHeroes data ---------- */
  function withEdits(raw, c) {
    const d = JSON.parse(JSON.stringify(raw));
    if (c.title) { d.title = c.title; d.round = ""; }
    d.teams.forEach((t, i) => {
      const e = (c.teams && c.teams[i]) || {}, was = t.name;
      if (e.name) { t.name = e.name; t.short = shortName(e.name); }
      if (e.short) t.short = e.short;
      const up = c.logos && c.logos[i ? "b" : "a"];
      if (up) t.logo = up;
      if (t.name !== was) {
        (d.innings || []).forEach((x) => { if (x.team === was) x.team = t.name; });
        const swap = (s) => String(s || "").split(was).join(t.name);
        d.toss = swap(d.toss); d.result = swap(d.result); d.note = swap(d.note);
      }
    });
    return d;
  }

  /* ---------- pieces ---------- */
  const badge = (t) => t.logo
    ? `<span class="badge"><img src="${esc(t.logo)}" alt="" onerror="this.parentNode.textContent='${esc(t.short).replace(/'/g, "")}'" /></span>`
    : `<span class="badge">${esc(t.short)}</span>`;
  const ballCls = (b) => { const s = String(b).toUpperCase(); return s.includes("W") && !s.includes("WD") ? "w" : s === "4" ? "four" : s === "6" ? "six" : s === "0" || s === "." ? "dot" : /[A-Z]/.test(s) ? "ex" : "run"; };
  const ballTxt = (b) => { const s = String(b); return s === "0" ? "\u2022" : s.replace(/^0(?=[a-z])/i, ""); };
  const balls = (d) => d.recent && d.recent.length ? `<span class="balls">${d.recent.map((b) => `<i class="${ballCls(b)}">${esc(ballTxt(b))}</i>`).join("")}</span>` : "";
  function status(d) {
    if (d.result) return d.result;
    if (d.chase) return d.chase.need > 0 ? `Need ${d.chase.need} from ${d.chase.balls} balls` : "Scores level";
    if (d.note) return d.note;
    if (d.status === "upcoming") return "Match starts soon";
    return d.toss || d.title || "";
  }
  const sides = (d) => { const i = d.batting >= 0 ? d.batting : 0; return [d.teams[i], d.teams[1 - i]]; };
  const scoreParts = (t) => { const [r, w] = String(t.score || "").split("/"); return t.score ? `${esc(r)}<i>/${esc(w == null ? "0" : w)}</i>` : "\u2013"; };
  const heading = (d) => [d.title, d.round].filter(Boolean).join(" \u00b7 ");

  /* ---------- year-style score bars ---------- */
  function parts(d) {
    const [bat, other] = sides(d);
    const crease = d.live && d.batters.length;
    const rows = crease
      ? d.batters.map((b) => ({ name: b.name, v: b.runs, s: b.balls, on: b.strike }))
      : [{ name: other.name, v: other.score ? other.score.replace("/", "-") : "yet to bat", s: other.overs || "" }];
    const bowl = crease && d.bowler ? { name: d.bowler.name, v: `${d.bowler.wickets}-${d.bowler.runs}`, s: d.bowler.overs } : null;
    const chasing = d.chase && d.chase.need > 0 && !d.result;
    return {
      bat, other, rows, bowl, chasing, st: status(d), ov: bat.overs || "0.0",
      score: bat.score ? bat.score.replace("/", "-") : "0-0",
      sub: d.chase ? `Target ${d.chase.target}` : bat.rr ? `Run rate ${bat.rr}` : "",
      chip: chasing ? `${d.chase.need} off ${d.chase.balls}` : "",
    };
  }
  const row = (r) => r ? `<div class="r${r.on ? " on" : ""}"><span>${esc(r.name)}</span><b>${esc(r.v)}</b><small>${esc(r.s)}</small></div>` : `<div class="r none"></div>`;
  const two = (p) => row(p.rows[0]) + row(p.rows[1]);
  const team = (p, line2) => `<div class="tm"><div class="l1"><b>${esc(p.bat.short)}</b><em>${esc(p.score)}</em><small>${esc(p.ov)}</small></div><div class="l2"><span>v ${esc(p.other.short)}</span><span>${esc(line2)}</span></div></div>`;
  // The earlier seasons share one arrangement (team and score, the two batters, the bowler and this over); the look differs.
  const early = (cls) => (d, p) => `<div class="sb ${cls}">${badge(p.bat)}${team(p, p.chip ? "Need " + p.chip : p.sub)}
    <div class="bt">${two(p)}</div>
    <div class="bw">${p.bowl ? row(p.bowl) : `<div class="r"><span>${esc(p.st)}</span></div>`}<div class="l2"><span class="lbl">This over</span>${balls(d)}</div></div></div>`;
  const BARS = {
    y2008: early("sb08"), y2010: early("sb10"), y2013: early("sb13"), y2015: early("sb15"),
    y2017(d, p) {
      return `<div class="sb sb17">
        <div class="t"><div class="slab">${row(p.rows[0])}</div><div class="mid"><span>${esc(p.bat.short)}</span><b>${esc(p.score)}</b><span class="dim">${esc(p.other.short)}</span></div><div class="slab">${row(p.rows[1])}</div></div>
        <div class="u"><span>${esc(p.sub)}</span><em>${esc(p.chip ? "To win " + p.chip : "Overs " + p.ov)}</em><span>${p.bowl ? `${esc(p.bowl.name)} <b>${esc(p.bowl.v)}</b> <small>${esc(p.bowl.s)}</small>` : esc(p.st)}${balls(d)}</span></div>
      </div>`;
    },
    y2019(d, p) {
      return `<div class="sb sb19">${badge(p.bat)}
        <div class="tm"><div class="l1"><span>${esc(p.other.short)} v</span><b>${esc(p.bat.short)}</b><em>${esc(p.score)}</em></div><div class="l2"><span>${esc(p.chip ? "To win " + p.chip : p.sub || d.title)}</span><em>${esc(p.ov)}</em></div></div>
        <div class="bt">${two(p)}</div>
        <div class="bw">${p.bowl ? row(p.bowl) : `<div class="r none"><span>${esc(p.st)}</span></div>`}<div class="l2">${balls(d)}</div></div>
        ${badge(p.other)}</div>`;
    },
    y2022(d, p) {
      return `<div class="sb sb22"><div class="end">${badge(p.bat)}</div>${team(p, p.sub)}
        <div class="bt">${two(p)}</div>
        <div class="bw">${p.bowl ? row(p.bowl) : `<div class="r"><span>${esc(heading(d))}</span></div>`}<div class="l2">${balls(d)}<span>${esc(p.st)}</span></div></div>
        <div class="end">${badge(p.other)}</div></div>`;
    },
    y2024(d, p) {
      const box = p.chasing ? [["Runs", d.chase.need], ["Balls", d.chase.balls], "To win"] : [["Run rate", p.bat.rr || "\u2013"], ["Overs", d.overs || "\u2013"], ""];
      return `<div class="sb sb24">${badge(p.bat)}${team(p, d.title || p.sub)}
        <div class="bt">${two(p)}</div>
        <div class="bw">${p.bowl ? row(p.bowl) : `<div class="r"><span>${esc(p.st)}</span></div>`}<div class="l2">${balls(d)}</div></div>
        <div class="tw">${box[2] ? `<span>${box[2]}</span>` : ""}<div class="bx a"><small>${box[0][0]}</small><b>${esc(box[0][1])}</b></div><div class="bx b"><small>${box[1][0]}</small><b>${esc(box[1][1])}</b></div></div>
        ${badge(p.other)}</div>`;
    },
    y2025(d, p) {
      return `<div class="sb sb25">${badge(p.bat)}${team(p, p.sub)}
        <div class="bt">${two(p)}</div>
        <div class="ct"><span>${esc(p.st)}</span></div>
        <div class="bw">${p.bowl ? row(p.bowl) : `<div class="r"><span>${esc(p.other.name)}</span></div>`}<div class="l2">${balls(d) || `<span>${esc(heading(d))}</span>`}</div></div>
        ${badge(p.other)}</div>`;
    },
  };

  /* ---------- the score bar ---------- */
  function barHtml(d) {
    const lay = ctl && BARS[ctl.layout];
    if (lay) return lay(d, parts(d));
    const [bat, other] = sides(d);
    const crease = d.live && d.batters.length;
    const mid = crease
      ? `<div class="bar-bat">${d.batters.map((b) => `<div class="${b.strike ? "on" : ""}"><span>${esc(b.name)}</span><b>${b.runs}</b><small>(${b.balls})</small></div>`).join("")}</div>
         <div class="bar-bowl">${d.bowler ? `<div><span>${esc(d.bowler.name)}</span><b>${d.bowler.wickets}-${d.bowler.runs}</b><small>(${esc(d.bowler.overs)})</small></div>` : `<div><span>${esc(other.name)}</span><b>${esc(other.score || "")}</b></div>`}${balls(d)}</div>`
      : `<div class="bar-vs"><span>${esc(other.name)}</span><b>${esc(other.score || "yet to bat")}</b>${other.overs ? `<small>(${esc(other.overs)})</small>` : ""}</div>`;
    return `<div class="bar">
      <div class="bar-team">${badge(bat)}<b>${esc(bat.short)}</b></div>
      <div class="bar-score"><b>${scoreParts(bat)}</b><span>${esc(bat.overs || "0.0")}<i> / ${d.overs} ov</i></span></div>
      ${mid}
      <div class="bar-info"><b>${esc(status(d))}</b><span>${d.chase && d.chase.rrr ? `Required rate ${esc(d.chase.rrr)} \u00b7 ` : ""}${d.powerplay ? "Power play \u00b7 " : ""}${bat.rr ? `Run rate ${esc(bat.rr)}` : esc(d.title)}</span></div>
    </div>`;
  }

  /* ---------- panels ---------- */
  function third(d, head, foot) {
    const side = (t, i) => `<div class="th-team${d.live && d.batting === i ? " on" : ""}">${badge(t)}<div><span>${esc(t.name)}</span><b>${t.score ? scoreParts(t) : "\u2013"}</b><small>${t.overs ? `${esc(t.overs)} overs` : "yet to bat"}</small></div></div>`;
    return `<div class="third">
      <div class="th-head">${esc(head || heading(d) || "Match summary")}</div>
      <div class="th-row">${side(d.teams[0], 0)}<span class="th-vs">VS</span>${side(d.teams[1], 1)}</div>
      <div class="th-foot">${esc(foot || status(d))}</div>
    </div>`;
  }
  // Before the first ball: nothing scored yet, so there is no score to show.
  const waiting = (d) => d.status === "upcoming" || (d.status !== "past" && !d.result && d.teams.every((t) => !parseFloat(t.overs) && !parseInt(t.score, 10)));
  const soonOn = () => !!(ctl && ctl.soon && cur && waiting(cur)); // switched on in the studio, and still before the first ball
  // "Match starts at 3:30 PM \u00b7 stay tuned": both teams, the start time when it is known and still ahead, the ground, and the toss once it is done.
  function soon(d) {
    const at = d.startsAt ? new Date(d.startsAt) : null, ahead = at && !isNaN(at) && at - Date.now() > 0;
    const time = ahead ? at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase() : "";
    const day = ahead && at.toDateString() !== new Date().toDateString() ? at.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "";
    const toss = String(d.toss || "").replace(/^Toss:\s*/i, "");
    const side = (t) => `<div class="soon-s">${badge(t)}<b>${esc(t.name || t.short)}</b></div>`;
    return `<div class="soon"><header>${esc(heading(d) || "Coming up")}</header>
      <div class="soon-t">${side(d.teams[0])}<i>VS</i>${side(d.teams[1])}</div>
      <div class="soon-w"><small>${time ? "Match starts at" : "Match starts"}</small><b>${esc(time || "Soon")}</b><span>${esc([day, d.ground, d.overs ? d.overs + " overs" : ""].filter(Boolean).join(" \u00b7 "))}</span></div>
      <footer>${esc(toss ? toss + " \u00b7 Stay tuned" : "Stay tuned")}</footer></div>`;
  }
  // The innings break: the first innings is complete and the chase has not had a ball yet.
  // Works both before and after the scoring app moves on to the second innings.
  function breakInfo(d) {
    if (!d || d.result || d.status === "past" || !d.overs || d.batting < 0) return null;
    const bat = d.teams[d.batting], other = d.teams[1 - d.batting];
    let first, second;
    if (bat.inning === 2 && ballsOf(bat.overs) === 0 && !bat.runs && (other.runs || ballsOf(other.overs))) { first = other; second = bat; }
    else if (bat.inning === 1 && ballsOf(bat.overs) >= d.overs * 6 && !ballsOf(other.overs) && !other.runs) { first = bat; second = other; }
    else return null;
    const target = first.runs + 1;
    return { first, second, target, rrr: ((target * 6) / (d.overs * 6)).toFixed(2) };
  }
  const breakOn = () => !!(ctl && ctl.auto && cur && breakInfo(cur)); // stays up for the whole break, like the starting-soon screen
  function info(d, label, value, sub) {
    const [bat] = sides(d);
    return `<div class="info"><div class="info-l">${badge(bat)}<span>${esc(label)}</span></div><div class="info-v"><b>${esc(value || "\u2013")}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div></div>`;
  }
  // The full scorecard of one innings, CricHeroes style: every batter, or every bowler.
  function sheet(d, n, kind) {
    const x = d.innings && d.innings[n];
    if (!x) return info(d, `${n ? "2nd" : "1st"} innings`, "Yet to start");
    const head = `<header><span>${esc(x.team)}</span><b>${esc(x.score || "")}</b><small>${x.overs ? `${esc(x.overs)} ov` : ""}</small></header>`;
    if (kind === "bat") {
      const rows = (x.batAll || []).slice(0, 11).map((b) => `<tr class="${b.out ? "" : "in"}"><td><b>${esc(b.name)}</b></td><td class="how">${esc(b.how || "")}</td><td class="num big">${b.runs}</td><td class="num">${b.balls}</td><td class="num">${b.fours}</td><td class="num">${b.sixes}</td><td class="num">${esc(b.sr || "")}</td></tr>`).join("");
      return `<div class="sheet">${head}<table><thead><tr><th>Batting</th><th></th><th class="num">R</th><th class="num">B</th><th class="num">4s</th><th class="num">6s</th><th class="num">SR</th></tr></thead><tbody>${rows}</tbody></table><footer><span>Extras ${esc(x.extras || "0")}</span><span>${esc(heading(d))}</span></footer></div>`;
    }
    const rows = (x.bowlAll || []).slice(0, 11).map((b) => `<tr><td><b>${esc(b.name)}</b></td><td class="num">${esc(b.overs)}</td><td class="num">${b.maidens}</td><td class="num">${b.runs}</td><td class="num big">${b.wickets}</td><td class="num">${esc(b.econ || "")}</td></tr>`).join("");
    return `<div class="sheet">${head}<table><thead><tr><th>Bowling</th><th class="num">O</th><th class="num">M</th><th class="num">R</th><th class="num">W</th><th class="num">Econ</th></tr></thead><tbody>${rows}</tbody></table><footer><span>${esc(status(d))}</span><span>${esc(heading(d))}</span></footer></div>`;
  }
  // A player's card: photo (or initials), name, team, playing style and figures in this match.
  function player(d, kind, name, tag) {
    const isBowl = kind === "bowl";
    const x = isBowl ? (d.bowler && (name == null || d.bowler.name === name) ? d.bowler : null) : d.batters.find((b) => b.name === name) || (name == null && d.batters[0]);
    if (!x) return "";
    const [bat, other] = sides(d), tm = isBowl ? other : bat, i = x.info || {};
    const initials = String(x.name).replace(/\(.*?\)/g, "").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    const style = (isBowl ? [i.style, i.role, i.city] : [i.hand === "LHB" ? "Left-hand bat" : i.hand === "RHB" ? "Right-hand bat" : "", i.role, i.city]).filter(Boolean).join("  \u00b7  ");
    const figs = isBowl
      ? [["Overs", x.overs], ["Runs", x.runs], ["Wkts", x.wickets], ["Econ", x.econ || "\u2013"]]
      : [["Runs", x.runs], ["Balls", x.balls], ["4s", x.fours], ["6s", x.sixes]];
    return `<div class="pc"><div class="pc-ph">${i.photo ? `<img src="${esc(i.photo)}" alt="" onerror="this.remove()" />` : ""}<span>${esc(initials)}</span></div>
      <div class="pc-n"><small>${tag ? `<em>${esc(tag)}</em>` : isBowl ? "Bowler" : "Batter"}  \u00b7  ${esc(tm.name)}</small><b>${esc(x.name)}</b><span>${esc(style)}</span></div>
      <div class="pc-f">${figs.map(([k, v]) => `<div><b>${esc(v)}</b><small>${k}</small></div>`).join("")}</div></div>`;
  }
  const PANELS = {
    player: (d, job) => player(d, job.kind, job.name, job.tag),
    striker: (d) => { const b = d.batters.find((x) => x.strike) || d.batters[0]; return b ? player(d, "bat", b.name) : ""; },
    nonstriker: (d) => { const b = d.batters.find((x) => !x.strike); return b ? player(d, "bat", b.name) : ""; },
    bowler: (d) => player(d, "bowl"),
    bat1: (d) => sheet(d, 0, "bat"), bowl1: (d) => sheet(d, 0, "bowl"),
    bat2: (d) => sheet(d, 1, "bat"), bowl2: (d) => sheet(d, 1, "bowl"),
    third: (d) => third(d),
    // Its bottom line is about the play (the chase, or the run rate), never the toss.
    over: (d, job) => { const [bat] = sides(d); return third(d, `End of over ${job.n}${job.runs != null ? ` \u00b7 ${job.runs} run${job.runs === 1 ? "" : "s"} in the over` : ""}`, d.result || d.chase || d.note ? "" : bat.rr ? `Run rate ${bat.rr}` : heading(d) || " "); },
    innings: (d) => third(d, d.result ? "Match result" : "Innings break"),
    card(d) {
      const inn = d.innings && d.innings.length ? d.innings : d.teams.map((t) => ({ team: t.name, score: t.score, overs: t.overs, bat: [], bowl: [] }));
      const block = (x) => `<section>
        <h3><span>${esc(x.team)}</span><b>${esc(x.score || "\u2013")}</b><small>${x.overs ? `${esc(x.overs)} ov` : ""}</small></h3>
        <div class="cd-cols">
          <ul>${x.bat.map((p) => `<li><span>${esc(p.name)}</span><b>${p.runs}</b><small>(${p.balls})</small></li>`).join("") || "<li><span>Yet to bat</span></li>"}</ul>
          <ul>${x.bowl.map((p) => `<li><span>${esc(p.name)}</span><b>${p.wickets}-${p.runs}</b><small>(${esc(p.overs)})</small></li>`).join("")}</ul>
        </div>
      </section>`;
      return `<div class="card"><header><span>${esc(heading(d) || "Match summary")}</span><small>${esc(d.ground)}</small></header>${inn.slice(0, 2).map(block).join("")}<footer>${esc(status(d))}</footer></div>`;
    },
    soon: (d) => soon(d),
    target(d) {
      const x = breakInfo(d);
      if (!x) return "";
      const who = x.second.name.length > 26 ? x.second.short : x.second.name;
      return third(d, `Innings break \u00b7 Target ${x.target}`, `${who} need ${x.target} run${x.target === 1 ? "" : "s"} in ${d.overs} overs \u00b7 Required rate ${x.rrr}`);
    },
    toss: (d) => info(d, "Toss", String(d.toss || "").replace(/^Toss:\s*/i, "")),
    partnership: (d, job) => info(d, job && job.n ? `${job.n} partnership` : "Partnership", d.extra && d.extra.partnership !== "-" ? d.extra.partnership : "", d.batters.map((b) => `${b.name} ${b.runs}(${b.balls})`).join("  \u00b7  ")),
    lastwicket: (d) => info(d, "Last wicket", d.extra && d.extra.lastWicket),
    projected: (d) => { const [bat] = sides(d); return info(d, "Projected score", d.extra && d.extra.projected ? String(d.extra.projected) : "", bat.rr ? `at the current run rate of ${bat.rr}` : ""); },
    chase: (d) => { const [bat] = sides(d); return d.chase ? info(d, "Target", String(d.chase.target), `${status(d)}${d.chase.rrr ? ` \u00b7 required rate ${d.chase.rrr}` : ""}`) : info(d, "Run rate", bat.rr || ""); },
  };

  /* ---------- FOUR / SIX / OUT ---------- */
  const FX = { four: "4", six: "6", out: "OUT" };
  const RIM = Array.from({ length: 11 }, (_, i) => `<i class="e" style="transform:translateZ(${(i - 5) * 3}px)"></i>`).join(""); // the coin's edge
  let fxTimer;
  // A metal coin flies in showing 4 / 6 / OUT, turns over to the Sportsaal logo, then spins away.
  function playFx(type, sub, ms) {
    clearTimeout(fxTimer);
    byId("fx").innerHTML = `<div class="fxc fx-${type}" style="--fx:${ms}ms"><div class="flare"></div><div class="fx3d"><div class="coin">${RIM}<div class="face front"><div><b class="${FX[type].length > 1 ? "word" : ""}">${FX[type]}</b></div></div><div class="face back"><div><img src="/score/sportsaal-logo.png" alt="" /></div></div></div></div>${sub ? `<div class="fx-t">${esc(sub)}</div>` : ""}</div>`;
    fxTimer = setTimeout(() => { byId("fx").innerHTML = ""; }, ms);
  }

  /* ---------- what is on screen ---------- */
  const SIDE = new Set(["player", "striker", "nonstriker", "bowler"]); // shown above the score bar, which stays on screen
  let sideJob = null, lastSide = "";
  let ctl = null, cur = null, autoJob = null, lastBar = "", lastPanel = "", brandSrc = null, underSrc = null;
  function paint() {
    if (!cur) return;
    const bar = barHtml(cur);
    if (bar !== lastBar) { byId("bar").innerHTML = bar; lastBar = bar; }
    const job = autoJob || (soonOn() ? { panel: "soon" } : breakOn() ? { panel: "target" } : null); // switched on in the studio: stays up until the first ball
    const html = job && PANELS[job.panel] ? PANELS[job.panel](cur, job) : "";
    if (html && html !== lastPanel) byId("panel").innerHTML = html; // when hiding, the old content stays while it fades out
    lastPanel = html;
    const sj = sideJob, side = sj && PANELS[sj.panel] ? PANELS[sj.panel](cur, sj) : "";
    if (side && side !== lastSide) byId("side").innerHTML = side;
    lastSide = side;
    stage.classList.toggle("has-side", !!side);
    stage.classList.toggle("has-panel", !!html);
    stage.classList.toggle("full", !!html && /^(card|bat\d|bowl\d)$/.test(job.panel));
    const u = ctl.under && ctl.under.on && /^https:\/\//.test(ctl.under.url) ? ctl.under.url : "";
    // Trimmed: only the ticker strip shows, with its empty top and bottom edges cut off. Not trimmed: the whole graphic.
    const un = ctl.under || {}, trim = (un.top || 0) + (un.bottom || 0) > 0, shown = (un.band || 56) - (un.top || 0) - (un.bottom || 0);
    byId("under").style.cssText = u && trim ? `top:auto;height:${shown}px` : "";
    byId("under").style.setProperty("--drop", u && trim ? `${un.bottom || 0}px` : "0px");
    stage.style.setProperty("--lift", u ? `${(trim ? shown : un.band || 56)}px` : "44px");
    if (u !== underSrc) { underSrc = u; byId("under").innerHTML = u ? `<iframe src="${esc(u)}" title="" allow="autoplay"></iframe>` : ""; }
    const src = (ctl.logos && ctl.logos.brand) || "";
    if (src !== brandSrc) { brandSrc = src; byId("brand").innerHTML = src ? `<img src="${esc(src)}" alt="" />` : ""; }
  }

  /* ---------- automatic shows, one after another ---------- */
  const queue = [];
  let busy = false;
  let jobTimer1 = null;
  let jobTimer2 = null;
  function interruptAndShow(job) {
    clearTimeout(jobTimer1);
    clearTimeout(jobTimer2);
    sideJob = null;
    autoJob = null;
    busy = false;
    queue.unshift(job);
    next();
  }
  function next() {
    if (busy || !queue.length) return;
    if ((soonOn() || breakOn()) && SIDE.has(queue[0].panel)) return; // the openers' cards wait until the starting-soon screen has gone
    busy = true;
    const job = queue.shift(), ms = Math.max(2, (ctl && ctl.secs) || 3) * 1000;
    const done = () => { busy = false; next(); };
    if (!job.fx && !(cur && PANELS[job.panel] && PANELS[job.panel](cur, job))) return done(); // nothing to show any more (that player has gone): skip it
    if (job.fx) { playFx(job.fx, job.sub, ms); jobTimer1 = setTimeout(done, ms + 200); }
    else if (SIDE.has(job.panel)) { sideJob = job; paint(); jobTimer1 = setTimeout(() => { sideJob = null; paint(); jobTimer2 = setTimeout(done, 450); }, ms); }
    else { autoJob = job; paint(); jobTimer1 = setTimeout(() => { autoJob = null; paint(); jobTimer2 = setTimeout(done, 450); }, ms); }
  }

  // Compare the new score with the last one and line up what should play.
  // A score that goes BACKWARDS (fewer balls, runs or wickets), or that suddenly says the innings changed or the match
  // ended, is usually an out-of-date answer from the score service, not real play. Such a score is held back until it
  // has been seen five times in a row (about 10 seconds); only then is it believed (a real undo, a real innings break).
  let held = 0;
  function believable(d) {
    const p = prev;
    if (!p || p.id !== d.id) { held = 0; return true; }
    const t = d.teams[p.batting], pt = p.teams[p.batting];
    const back = p.batting >= 0 && t && pt && d.batting === p.batting && (ballsOf(t.overs) < ballsOf(pt.overs) || t.runs < pt.runs || t.wkts < pt.wkts);
    if (!p.live && d.live && p.batting < 0) { held = 0; return true; } // the first ball of the match: nothing to doubt, show it at once
    const flip = d.batting !== p.batting || d.live !== p.live;
    if (!back && !flip) { held = 0; return true; }
    if (++held < 5) return false;
    held = 0; d.wentBack = back;
    return true;
  }

  let prev = null, overStartRuns = null;
  const played = new Set(); // every automatic show plays once: "six by X, his 2nd", "wicket 3", "over 5" ...
  const once = (key) => { if (played.has(key)) return false; played.add(key); return true; };
  function detect(d) {
    const p = prev; prev = d;
    if (!p || p.id !== d.id) {
      played.clear(); queue.length = 0; // a different match: drop anything still waiting from the last one
      const t = d.teams[d.batting]; overStartRuns = t && ballsOf(t.overs) % 6 === 0 ? t.runs : null;
      // Joining a match already under way: everyone who has batted or bowled this innings counts as already shown.
      // Joining before the first ball: show the openers and the opening bowler.
      if (d.live && t) {
        const fresh = ballsOf(t.overs) === 0 && !t.runs, inn = (d.innings || []).find((x) => x.team === t.name) || {};
        const shown = (key, job) => { if (once(key) && fresh && ctl.auto) queue.push(job); };
        if (!fresh) for (const b of inn.batAll || []) played.add(`bat:${d.batting}:${b.name}`);
        if (!fresh) for (const b of inn.bowlAll || []) played.add(`bowl:${d.batting}:${b.name}`);
        for (const b of d.batters) shown(`bat:${d.batting}:${b.name}`, { panel: "player", kind: "bat", name: b.name });
        if (d.bowler) shown(`bowl:${d.batting}:${d.bowler.name}`, { panel: "player", kind: "bowl", name: d.bowler.name });
        next();
      }
      return;
    }
    if (d.wentBack) { // the scorer undid something: just follow, show nothing. Only what was undone may play again later.
      const t = d.teams[d.batting] || {}, o = Math.floor(ballsOf(t.overs) / 6);
      for (const k of [...played]) {
        const a = k.split(":"), n = +a[a.length - 1], b = d.batters.find((x) => x.name === a.slice(2, -1).join(":"));
        if ((a[0] === "over" && n > o) || (a[0] === "out" && n > (t.wkts || 0)) || (a[0] === "six" && b && n > b.sixes) || (a[0] === "four" && b && n > b.fours)) played.delete(k);
      }
      overStartRuns = null; return;
    }
    if (!ctl.auto) return;
    const pb = p.batting;
    if (pb < 0 || !p.live) return;
    const t = d.teams[pb], pt = p.teams[pb];
    if (t.wkts > pt.wkts) {
      if (once(`out:${pb}:${t.wkts}`)) {
      const gone = p.batters.find((x) => !d.batters.some((y) => y.name === x.name)) || p.batters.find((x) => x.strike);
      queue.push({ fx: "out", sub: gone ? `${gone.name}  ${gone.runs} (${gone.balls})` : "" });
      }
    } else if (d.batting === pb) {
      for (const b of d.batters) {
        const was = p.batters.find((x) => x.name === b.name);
        if (!was) continue;
        if (b.sixes > was.sixes) { if (once(`six:${pb}:${b.name}:${b.sixes}`)) queue.push({ fx: "six", sub: `${b.name}  ${b.runs} (${b.balls})` }); break; }
        if (b.fours > was.fours) { if (once(`four:${pb}:${b.name}:${b.fours}`)) queue.push({ fx: "four", sub: `${b.name}  ${b.runs} (${b.balls})` }); break; }
      }
    }
    if (d.batting !== pb || (p.live && !d.live)) { // innings over, or the match is
      // Match over: the result, then the summary card. Innings break: the summary card, then the target stays up until the chase starts.
      if (once(`innings:${pb}:${d.live}`)) queue.push(...(d.live && !d.result ? [{ panel: "card" }] : [{ panel: "innings" }, { panel: "card" }]));
      overStartRuns = 0;
    } else {
      const po = Math.floor(ballsOf(pt.overs) / 6), o = Math.floor(ballsOf(t.overs) / 6);
      // The end-of-over summary plays only when the over has really just ended: exactly one over on from the last
      // score, and no more than one ball into the next. A score that jumps (after a stale answer) never plays it mid-over.
      if (o > po) { const justEnded = o === po + 1 && ballsOf(t.overs) % 6 <= 1; if (once(`over:${pb}:${o}`) && justEnded) queue.push({ panel: "over", n: o, runs: overStartRuns != null ? t.runs - overStartRuns : null }); overStartRuns = ballsOf(t.overs) % 6 === 0 ? t.runs : null; }
    }
    // Milestones: every 50 runs for a batter (50, 100, 150 ...) and for the partnership.
    if (d.live && d.batting === pb && t.wkts === pt.wkts) {
      const level = (now, was) => { const n = Math.floor(now / 50), w = Math.floor(was / 50); return n > w && n > 0 ? n * 50 : 0; };
      for (const b of d.batters) {
        const was = p.batters.find((x) => x.name === b.name), n = was ? level(b.runs, was.runs) : 0;
        if (n && once(`mile:${pb}:${b.name}:${n}`)) queue.push({ panel: "player", kind: "bat", name: b.name, tag: n === 50 ? "Fifty" : n === 100 ? "Century" : `${n} runs` });
      }
      const pr = (x) => parseInt(String((x.extra && x.extra.partnership) || "").replace(/^\D+/, ""), 10) || 0;
      const n = level(pr(d), pr(p));
      if (n && once(`pship:${pb}:${t.wkts}:${n}`)) queue.push({ panel: "partnership", n });
    }
    // A batter's or bowler's card shows once per innings: the first time they come in, not when they return.
    if (d.live && d.batting === pb) {
      for (const b of d.batters) if (!p.batters.some((x) => x.name === b.name) && once(`bat:${pb}:${b.name}`)) queue.push({ panel: "player", kind: "bat", name: b.name });
      if (d.bowler && (!p.bowler || p.bowler.name !== d.bowler.name) && once(`bowl:${pb}:${d.bowler.name}`)) queue.push({ panel: "player", kind: "bowl", name: d.bowler.name });
    } else if (d.live && d.batting >= 0) { // the next innings has begun: its openers and opening bowler
      for (const b of d.batters) if (once(`bat:${d.batting}:${b.name}`)) queue.push({ panel: "player", kind: "bat", name: b.name });
      if (d.bowler && once(`bowl:${d.batting}:${d.bowler.name}`)) queue.push({ panel: "player", kind: "bowl", name: d.bowler.name });
    }
    next();
  }

  let fxSeq = null, panelSeq = null;
  async function tick() {
    let r;
    try { r = await (await fetch("/api/score/live?k=" + STREAM, { cache: "no-store" })).json(); } catch (_) { return; } // network blip: keep the last score
    if (r && !r.ok && r.error && !r.match) { cur = null; prev = null; lastBar = ""; byId("bar").innerHTML = `<div class="msg">${esc(r.error)}</div>`; byId("panel").innerHTML = byId("side").innerHTML = byId("fx").innerHTML = ""; stage.classList.remove("has-panel", "has-side"); return; }
    if (!r || !r.ok) return;
    ctl = r.control;
    setTheme(ctl.theme, ctl.layout);
    const raw = r.match && r.match.ok ? r.match : !r.match && demoOk ? DEMO : null;
    if (raw && believable(raw)) { cur = withEdits(raw, ctl); detect(raw); }
    else if (raw && cur) cur = withEdits(prev, ctl); // held back: keep the last good score, but follow studio edits
    else if (!cur && r.match && r.match.error) byId("bar").innerHTML = `<div class="msg">${esc(r.match.error)}</div>`;
    const seq = ctl.fx ? ctl.fx.seq : 0;
    if (fxSeq !== null && seq !== fxSeq && FX[ctl.fx.type]) { interruptAndShow({ fx: ctl.fx.type, sub: "" }); }
    fxSeq = seq;
    // A panel asked for from the studio shows for the set seconds, then the score bar returns.
    const pseq = ctl.panelSeq || 0;
    if (panelSeq !== null && pseq !== panelSeq && ctl.panel) { interruptAndShow({ panel: ctl.panel }); }
    panelSeq = pseq;
    paint();
    next();
  }
  const onMsg = (e) => {
    if (e?.data?.type === 'score-sync' && (!e.data.k || e.data.k === STREAM)) {
      tick();
    }
  };
  window.addEventListener('message', onMsg);
  let bc = null;
  try {
    bc = new BroadcastChannel('sportsaal-score-sync');
    bc.onmessage = (e) => {
      if (e?.data?.type === 'score-sync' && (!e.data.k || e.data.k === STREAM)) tick();
    };
  } catch {}
  tick();
  const pollId = setInterval(() => { if (!disposed) tick(); }, EVERY);
  return () => {
    disposed = true;
    clearInterval(pollId);
    clearTimeout(jobTimer1);
    clearTimeout(jobTimer2);
    window.removeEventListener('resize', fit);
    window.removeEventListener('message', onMsg);
    try { bc?.close(); } catch {}
    stage.innerHTML = '';
  };
}
