// Checks for the scoring engine. Run with:  node tests/engine.test.js
import assert from "node:assert/strict";
import E from "../../src/pages/Score/utils/scoreEngine.js";

const squad = (x) => Array.from({ length: 11 }, (_, i) => `${x}${i + 1}`);
const mk = (o = {}) => E.createMatch(Object.assign({
  teams: [{ name: "Reds", players: squad("A") }, { name: "Blues", players: squad("B") }],
  overs: 2, players: 11, toss: { winner: 0, decision: "bat" },
}, o));
const start = (m, s = 0, ns = 1, bw = 0) => { E.push(m, { t: "bat", p: s }); E.push(m, { t: "bat", p: ns }); E.push(m, { t: "bowl", p: bw }); };
const ball = (m, r = 0, extra = {}) => E.push(m, Object.assign({ t: "ball", r }, extra));
const inn = (m, n) => { const C = E.compute(m); return C.innings[n == null ? C.innings.length - 1 : n]; };
const bat = (S, p) => S.batters.find((b) => b.p === p);
const bowl = (S, p) => S.bowlers.find((b) => b.p === p);

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; }
  catch (err) { console.error(`FAIL  ${name}\n      ${err.message}`); process.exitCode = 1; }
}

test("toss decides who bats first", () => {
  assert.equal(mk({ toss: { winner: 0, decision: "bat" } }).innings[0].bat, 0);
  assert.equal(mk({ toss: { winner: 0, decision: "bowl" } }).innings[0].bat, 1);
  assert.equal(mk({ toss: { winner: 1, decision: "bat" } }).innings[0].bat, 1);
  assert.equal(mk({ toss: { winner: 1, decision: "bowl" } }).innings[0].bat, 0);
});

test("the scorer is asked for openers and a bowler, in that order", () => {
  const m = mk();
  assert.equal(inn(m).need, "striker");
  E.push(m, { t: "bat", p: 3 });
  assert.equal(inn(m).need, "nonStriker");
  E.push(m, { t: "bat", p: 5 });
  assert.equal(inn(m).need, "bowler");
  E.push(m, { t: "bowl", p: 2 });
  const S = inn(m);
  assert.equal(S.need, null);
  assert.deepEqual([S.striker, S.nonStriker, S.bowler], [3, 5, 2]);
});

test("six dot balls make a maiden, end the over and change ends", () => {
  const m = mk(); start(m);
  for (let i = 0; i < 6; i++) ball(m, 0);
  const S = inn(m);
  assert.equal(S.balls, 6);
  assert.equal(S.oversText, "1.0");
  assert.equal(bowl(S, 0).maidens, 1);
  assert.equal(S.bowler, null);
  assert.equal(S.lastOverBowler, 0);
  assert.equal(S.need, "bowler");
  assert.deepEqual([S.striker, S.nonStriker], [1, 0]);
  assert.equal(bat(S, 0).balls, 6);
});

test("odd runs rotate the strike; fours and sixes are counted", () => {
  const m = mk(); start(m);
  ball(m, 1);
  assert.equal(inn(m).striker, 1);
  ball(m, 2);
  assert.equal(inn(m).striker, 1);
  ball(m, 4); ball(m, 6); ball(m, 3);
  const S = inn(m);
  assert.equal(S.striker, 0);
  assert.equal(S.runs, 16);
  assert.deepEqual([bat(S, 0).runs, bat(S, 0).balls], [1, 1]);
  assert.deepEqual([bat(S, 1).runs, bat(S, 1).balls, bat(S, 1).fours, bat(S, 1).sixes], [15, 4, 1, 1]);
  assert.equal(bowl(S, 0).runs, 16);
});

test("a wide adds a run, is bowled again and is not a ball faced", () => {
  const m = mk(); start(m);
  ball(m, 0, { ex: "wd" });
  let S = inn(m);
  assert.deepEqual([S.runs, S.balls, S.extras.wd, bat(S, 0).balls, bowl(S, 0).runs, bowl(S, 0).balls], [1, 0, 1, 0, 1, 0]);
  ball(m, 1, { ex: "wd" }); // wide and they ran one
  S = inn(m);
  assert.deepEqual([S.runs, S.extras.wd, S.striker, bowl(S, 0).wd], [3, 3, 1, 3]);
  assert.equal(S.over.balls.map((b) => b.txt).join(" "), "wd 2wd");
});

test("no ball: bat runs go to the batter, byes stay byes, only the penalty and bat runs go against the bowler", () => {
  const m = mk(); start(m);
  ball(m, 4, { ex: "nb" });
  let S = inn(m);
  assert.deepEqual([S.runs, S.balls, S.extras.nb, bat(S, 0).runs, bat(S, 0).balls, bat(S, 0).fours, bowl(S, 0).runs, bowl(S, 0).nb], [5, 0, 1, 4, 1, 1, 5, 1]);
  ball(m, 2, { ex: "nb", from: "b" });
  S = inn(m);
  assert.deepEqual([S.runs, S.extras.nb, S.extras.b, bat(S, 0).runs, bat(S, 0).balls, bowl(S, 0).runs], [8, 2, 2, 4, 2, 6]);
  assert.equal(S.over.balls.map((b) => b.txt).join(" "), "nb+4 nb+2b");
});

test("byes and leg byes are legal balls that cost the bowler nothing (still a maiden)", () => {
  const m = mk(); start(m);
  ball(m, 2, { ex: "b" }); ball(m, 1, { ex: "lb" });
  for (let i = 0; i < 4; i++) ball(m, 0);
  const S = inn(m);
  assert.deepEqual([S.runs, S.extras.b, S.extras.lb, S.extrasTotal], [3, 2, 1, 3]);
  assert.deepEqual([bowl(S, 0).runs, bowl(S, 0).maidens, bowl(S, 0).balls], [0, 1, 6]);
  assert.equal(bat(S, 0).runs + bat(S, 1).runs, 0);
});

test("bowled: the striker goes, the bowler gets the wicket, the new batter takes strike", () => {
  const m = mk(); start(m);
  ball(m, 4); ball(m, 0, { w: { k: "bowled" } });
  let S = inn(m);
  assert.deepEqual([S.wkts, S.striker, S.nonStriker, S.need], [1, null, 1, "striker"]);
  assert.equal(bowl(S, 0).wkts, 1);
  assert.deepEqual(S.fow[0], { n: 1, score: 4, p: 0, at: "0.2" });
  assert.equal(E.howOut(m, S, bat(S, 0)), "b B1");
  E.push(m, { t: "bat", p: 2 });
  S = inn(m);
  assert.deepEqual([S.striker, S.nonStriker, S.need], [2, 1, null]);
  assert.equal(S.partnership.runs, 0);
});

test("run out of the non-striker after a completed run", () => {
  const m = mk(); start(m);
  ball(m, 1, { w: { k: "runout", who: 1, f: 4 } });
  const S = inn(m);
  assert.deepEqual([S.runs, S.wkts, bat(S, 0).runs, bowl(S, 0).wkts], [1, 1, 1, 0]);
  assert.equal(bat(S, 1).out.k, "runout");
  assert.equal(E.howOut(m, S, bat(S, 1)), "run out (B5)");
  // They crossed, so the survivor (A1) is at the non-striker's end and the new batter faces.
  assert.deepEqual([S.striker, S.nonStriker, S.need], [null, 0, "striker"]);
});

test("wicket off the last ball of the over: the new batter starts at the non-striker's end", () => {
  const m = mk(); start(m);
  for (let i = 0; i < 5; i++) ball(m, 0);
  ball(m, 0, { w: { k: "lbw" } });
  let S = inn(m);
  assert.deepEqual([S.striker, S.nonStriker, S.need], [1, null, "nonStriker"]);
  assert.equal(bowl(S, 0).maidens, 1); // a wicket maiden
  E.push(m, { t: "bat", p: 2 });
  S = inn(m);
  assert.deepEqual([S.striker, S.nonStriker, S.need], [1, 2, "bowler"]);
});

test("dismissal wording", () => {
  const m = mk({ overs: 5 }); start(m);
  ball(m, 0, { w: { k: "caught", f: 3 } }); E.push(m, { t: "bat", p: 2 });
  ball(m, 0, { w: { k: "caught", f: 0 } }); E.push(m, { t: "bat", p: 3 });
  ball(m, 0, { w: { k: "caught" } }); E.push(m, { t: "bat", p: 4 });
  ball(m, 0, { ex: "wd", w: { k: "stumped", f: 6 } }); E.push(m, { t: "bat", p: 5 });
  ball(m, 0, { w: { k: "hitwicket" } }); E.push(m, { t: "bat", p: 6 });
  const S = inn(m);
  const how = (p) => E.howOut(m, S, bat(S, p));
  assert.equal(how(0), "c B4 b B1");
  assert.equal(how(2), "c & b B1");
  assert.equal(how(3), "caught b B1");
  assert.equal(how(4), "st B7 b B1");
  assert.equal(how(5), "hit wicket b B1");
  assert.equal(how(6), "not out");
  // The stumping came off a wide: one run, no ball counted, wicket to the bowler.
  assert.deepEqual([S.runs, S.balls, S.extras.wd, bowl(S, 0).wkts, S.wkts], [1, 4, 1, 5, 5]);
});

test("innings ends when the side is all out", () => {
  const m = mk({ players: 3, overs: 5 }); start(m);
  ball(m, 0, { w: { k: "bowled" } });
  assert.equal(inn(m).closed, null);
  E.push(m, { t: "bat", p: 2 });
  ball(m, 0, { w: { k: "bowled" } });
  const S = inn(m);
  assert.deepEqual([S.closed, S.wkts, S.need], ["allout", 2, null]);
});

test("innings ends when the overs are bowled", () => {
  const m = mk({ overs: 1 }); start(m);
  for (let i = 0; i < 6; i++) ball(m, 1);
  const S = inn(m);
  assert.deepEqual([S.closed, S.runs, S.oversText, S.need], ["overs", 6, "1.0", null]);
  assert.equal(E.compute(m).stage, "break");
  assert.equal(E.compute(m).target, 7);
});

function firstInningsOf(runsPerBall, o = {}) {
  const m = mk(Object.assign({ overs: 1 }, o)); start(m);
  for (let i = 0; i < 6; i++) ball(m, runsPerBall);
  assert.equal(E.startSecondInnings(m), true);
  start(m);
  return m;
}

test("chasing side wins by wickets as soon as the target is passed", () => {
  const m = firstInningsOf(2); // Reds 12, target 13
  ball(m, 6); ball(m, 6);
  assert.equal(E.compute(m).stage, "second");
  assert.equal(inn(m).required, 1);
  ball(m, 4);
  const C = E.compute(m);
  assert.equal(C.stage, "done");
  assert.equal(C.innings[1].closed, "chased");
  assert.equal(C.result.text, "Blues won by 10 wickets");
  assert.equal(C.result.note, "3 balls left");
  assert.equal(C.result.winner, 1);
});

test("side batting first wins by runs; equal scores are a tie", () => {
  let m = firstInningsOf(2); // target 13
  for (let i = 0; i < 6; i++) ball(m, 1);
  let C = E.compute(m);
  assert.equal(C.result.text, "Reds won by 6 runs");
  assert.equal(C.result.winner, 0);

  m = firstInningsOf(2);
  for (let i = 0; i < 6; i++) ball(m, 2);
  C = E.compute(m);
  assert.equal(C.result.text, "Match tied");
  assert.equal(C.result.winner, null);

  m = firstInningsOf(1); // Reds 6, target 7; Blues need 1 and lose a wicket scoring it
  ball(m, 0, { w: { k: "bowled" } }); E.push(m, { t: "bat", p: 2 });
  ball(m, 6); ball(m, 1);
  assert.equal(E.compute(m).result.text, "Blues won by 9 wickets");
});

test("the second innings cannot start before the first is over", () => {
  const m = mk(); start(m); ball(m, 1);
  assert.equal(E.startSecondInnings(m), false);
  assert.equal(m.innings.length, 1);
});

test("undo takes back one entry at a time, even across the innings break", () => {
  const m = mk({ overs: 1 }); start(m);
  for (let i = 0; i < 6; i++) ball(m, 1);
  E.startSecondInnings(m);
  E.push(m, { t: "bat", p: 0 });
  assert.equal(E.undo(m).ev.t, "bat");
  assert.equal(E.undo(m).ev.t, "innings");
  assert.equal(m.innings.length, 1);
  assert.equal(E.compute(m).stage, "break");
  const u = E.undo(m);
  assert.deepEqual([u.ev.t, u.ev.r, u.n], ["ball", 1, 0]);
  const S = inn(m);
  assert.deepEqual([S.closed, S.runs, S.oversText], [null, 5, "0.5"]);
  const empty = mk();
  assert.equal(E.undo(empty), null);
});

test("retired hurt is not a wicket and the batter can come back with the same score", () => {
  const m = mk({ overs: 5 }); start(m);
  ball(m, 4); ball(m, 2);
  E.push(m, { t: "retire", p: 0, hurt: true });
  let S = inn(m);
  assert.deepEqual([S.wkts, S.striker, S.need, bat(S, 0).retired], [0, null, "striker", true]);
  assert.equal(E.howOut(m, S, bat(S, 0)), "retired hurt");
  E.push(m, { t: "bat", p: 2 });
  ball(m, 0, { w: { k: "bowled" } });
  E.push(m, { t: "bat", p: 0 }); // back in
  ball(m, 6);
  S = inn(m);
  assert.deepEqual([bat(S, 0).runs, bat(S, 0).balls, bat(S, 0).retired, S.wkts], [12, 3, false, 1]);
  assert.equal(S.batters.length, 3);
});

test("retired out counts as a wicket but not for the bowler", () => {
  const m = mk({ overs: 5 }); start(m);
  E.push(m, { t: "retire", p: 1, hurt: false });
  const S = inn(m);
  assert.deepEqual([S.wkts, S.nonStriker, S.need], [1, null, "nonStriker"]);
  assert.equal(E.howOut(m, S, bat(S, 1)), "retired out");
  E.push(m, { t: "bat", p: 2 });
  ball(m, 0);
  assert.equal(bowl(inn(m), 0).wkts, 0);
});

test("a bowler picked by mistake and changed before bowling leaves no figures behind", () => {
  const m = mk(); start(m, 0, 1, 7);
  assert.equal(inn(m).bowlers.length, 0);
  E.push(m, { t: "bowl", p: 3 });
  ball(m, 1);
  const S = inn(m);
  assert.deepEqual(S.bowlers.map((b) => b.p), [3]);
});

test("swap strike, and a change of bowler in the middle of an over", () => {
  const m = mk(); start(m);
  E.push(m, { t: "swap" });
  assert.equal(inn(m).striker, 1);
  ball(m, 0); ball(m, 0); ball(m, 0);
  E.push(m, { t: "bowl", p: 5 });
  ball(m, 0); ball(m, 0); ball(m, 0);
  const S = inn(m);
  assert.deepEqual([bowl(S, 0).balls, bowl(S, 5).balls, bowl(S, 0).maidens, bowl(S, 5).maidens], [3, 3, 0, 0]);
  assert.equal(S.lastOverBowler, 5);
  assert.deepEqual(S.overs[0].bowlers, [0, 5]);
});

test("players are added once, whatever the capitals", () => {
  const m = mk();
  assert.equal(E.addPlayer(m, 0, "  a3 "), 2);
  assert.equal(E.addPlayer(m, 0, "New Guy"), 11);
  assert.equal(E.addPlayer(m, 0, "new  guy"), 11);
  assert.equal(E.addPlayer(m, 0, "   "), -1);
  assert.equal(m.teams[0].players.length, 12);
});

test("text summary names the teams, the scores and the result", () => {
  const m = firstInningsOf(2);
  ball(m, 6); ball(m, 6); ball(m, 4);
  const txt = E.summaryText(m);
  assert.match(txt, /Reds vs Blues/);
  assert.match(txt, /\*Reds\* 12\/0 \(1\.0 ov\)/);
  assert.match(txt, /\*Blues\* 16\/0 \(0\.3 ov\)/);
  assert.match(txt, /Blues won by 10 wickets \(3 balls left\)/);
  assert.equal(E.statusLine(m), "Blues won by 10 wickets");
});

// Plays many random matches and checks that the books always balance.
test("random matches: every total adds up", () => {
  let seed = 12345;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  for (let game = 0; game < 300; game++) {
    const players = 2 + Math.floor(rnd() * 10), overs = 1 + Math.floor(rnd() * 8);
    const m = mk({ players, overs, toss: { winner: rnd() < 0.5 ? 0 : 1, decision: rnd() < 0.5 ? "bat" : "bowl" } });
    for (let n = 0; n < 2; n++) {
      if (n === 1) assert.equal(E.startSecondInnings(m), true);
      for (let step = 0; step < 5000; step++) {
        const S = inn(m, n);
        if (S.closed) break;
        if (S.need === "striker" || S.need === "nonStriker") {
          const free = squad("A").map((_, p) => p).filter((p) => p !== S.striker && p !== S.nonStriker && !(bat(S, p) && bat(S, p).out));
          E.push(m, { t: "bat", p: pick(free) });
        } else if (S.need === "bowler") {
          E.push(m, { t: "bowl", p: pick([0, 1, 2, 3, 4].filter((p) => p !== S.lastOverBowler)) });
        } else {
          const x = rnd();
          if (x < 0.02) { E.push(m, { t: "swap" }); continue; }
          if (x < 0.03) { E.push(m, { t: "retire", p: rnd() < 0.5 ? S.striker : S.nonStriker, hurt: rnd() < 0.5 }); continue; }
          const ex = pick(["", "", "", "", "", "", "wd", "nb", "b", "lb"]);
          const ev = { t: "ball", r: pick([0, 0, 0, 1, 1, 1, 2, 3, 4, 4, 6]) };
          if (ex) ev.ex = ex;
          if (ex === "nb" && rnd() < 0.3) ev.from = pick(["b", "lb"]);
          if (rnd() < 0.12) {
            const k = pick(E.ALLOWED[ex]);
            ev.w = { k };
            if (k === "runout") { ev.w.who = rnd() < 0.5 ? S.striker : S.nonStriker; ev.r = pick([0, 1, 2]); } else ev.r = 0;
            if (rnd() < 0.5) ev.w.f = Math.floor(rnd() * 11);
          }
          E.push(m, ev);
        }
      }
      const S = inn(m, n);
      const tag = `game ${game} innings ${n}`;
      assert.ok(S.closed, `${tag}: innings should finish`);
      const batRuns = S.batters.reduce((a, b) => a + b.runs, 0);
      assert.equal(batRuns + S.extrasTotal, S.runs, `${tag}: batters + extras = total`);
      assert.equal(S.bowlers.reduce((a, b) => a + b.runs, 0) + S.extras.b + S.extras.lb, S.runs, `${tag}: bowlers + byes = total`);
      assert.equal(S.bowlers.reduce((a, b) => a + b.balls, 0), S.balls, `${tag}: bowlers' balls = balls bowled`);
      assert.equal(S.overs.reduce((a, o) => a + o.runs, 0), S.runs, `${tag}: overs add up`);
      assert.equal(S.overs.reduce((a, o) => a + o.legal, 0), S.balls, `${tag}: legal balls add up`);
      assert.equal(S.batters.filter((b) => b.out).length, S.wkts, `${tag}: batters out = wickets`);
      assert.equal(S.fow.length, S.wkts, `${tag}: fall of wickets list`);
      assert.ok(S.wkts <= players - 1 && S.balls <= overs * 6, `${tag}: within limits`);
      assert.ok(S.bowlers.reduce((a, b) => a + b.wkts, 0) <= S.wkts, `${tag}: bowlers' wickets`);
      assert.ok(S.overs.every((o) => o.legal <= 6), `${tag}: no over longer than six balls`);
      if (S.striker != null) assert.notEqual(S.striker, S.nonStriker, `${tag}: two different batters`);
    }
    const C = E.compute(m);
    assert.equal(C.stage, "done");
    const [a, b] = C.innings;
    if (b.runs > a.runs) assert.equal(C.result.winner, b.bat);
    else if (b.runs < a.runs) assert.equal(C.result.winner, a.bat);
    else assert.equal(C.result.winner, null);
    assert.ok(E.summaryText(m).includes(C.result.text));
  }
});

console.log(process.exitCode ? "Some checks failed." : `All ${passed} checks passed.`);

