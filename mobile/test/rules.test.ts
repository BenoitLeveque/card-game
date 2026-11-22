import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/game/rules';

const cell = (v: number, up = true) => ({ v, up, gone: false });

test('le paquet compte 150 cartes', () => {
  assert.equal(R.FULL_DECK.length, 150);
  assert.equal(R.FULL_DECK.filter(v => v === -2).length, 5);
});

test('une colonne de 3 cartes identiques visibles est éliminée', () => {
  const grid = Array.from({ length: 12 }, (_, i) => cell(i % 4 === 1 ? 7 : i, true));
  const discard: number[] = [];
  assert.equal(R.stripCols(grid, discard), true);
  assert.deepEqual(discard, [7, 7, 7]);
  assert.ok(grid[1].gone && grid[5].gone && grid[9].gone);
  assert.equal(grid[0].gone, false);
});

test('une colonne avec une carte cachée n’est pas éliminée', () => {
  const grid = Array.from({ length: 12 }, () => cell(3, true));
  grid[4] = cell(3, false);
  R.stripCols(grid, null);
  assert.equal(grid[0].gone, false);
  assert.equal(grid[1].gone, true);
});

test('celui qui finit sans le plus petit score est doublé', () => {
  const g = (n: number) => Array.from({ length: 12 }, (_, i) => cell(i === 0 ? n : 0));
  assert.deepEqual(R.roundScores(['a', 'b'], { a: g(5), b: g(5) }, 'a'), { scores: { a: 10, b: 5 }, doubled: 'a' });
  assert.deepEqual(R.roundScores(['a', 'b'], { a: g(4), b: g(5) }, 'a'), { scores: { a: 4, b: 5 }, doubled: null });
  // score nul ou négatif : jamais doublé
  assert.equal(R.roundScores(['a', 'b'], { a: g(-1), b: g(-3) }, 'a').doubled, null);
});

test('rejoindre : partie absente, table complète, spectateur', () => {
  const store: R.Store = {};
  assert.ok(R.joinOps(store, 'ABCD', 'x', 'X').error);
  R.createGameOps('ABCD', 'h', 'Hôte', 1).forEach(o => R.applyOp(store, o));
  for (let i = 0; i < R.MAX_PLAYERS - 1; i++) R.joinOps(store, 'ABCD', 'p' + i, 'P', 2 + i).ops.forEach(o => R.applyOp(store, o));
  assert.match(R.joinOps(store, 'ABCD', 'z', 'Z').error!, /complète/);
  R.applyOp(store, { op: 'update', path: R.gamePath('ABCD'), data: { status: 'play' } });
  assert.equal(R.joinOps(store, 'ABCD', 'z', 'Z').spectator, true);
});

/** Joue une partie entière en choisissant des coups valides au hasard ; vérifie les invariants. */
function seeded(seed: number): R.Rng {
  return () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000);
}
export function playWholeGame(nPlayers: number, seed: number) {
  const rnd = seeded(seed);
  const code = 'TEST';
  const ids = Array.from({ length: nPlayers }, (_, i) => 'p' + i);
  const store: R.Store = {};
  const apply = (ops: R.Op[]) => ops.forEach(o => R.applyOp(store, o));
  apply(R.createGameOps(code, ids[0], 'P0', 0));
  ids.slice(1).forEach((id, i) => apply(R.joinOps(store, code, id, 'P' + (i + 1), i + 1).ops));
  const ctxOf = (me: string): R.Ctx => ({ game: R.readGame(store, code)!, players: R.readPlayers(store, code), me, myName: me });
  const r = R.startRoundOps(ctxOf(ids[0]), false, rnd);
  assert.equal(r.error, undefined);
  apply(r.ops);

  let steps = 0;
  while (R.readGame(store, code)!.status !== 'over') {
    assert.ok(++steps < 20000, 'la partie doit se terminer');
    const g = R.readGame(store, code)!;
    // Toutes les cartes sont toujours là : 150 = paquet + défausse + main + grilles.
    const inGrids = ids.reduce((n, id) => n + R.readPlayers(store, code)[id].grid.length, 0);
    const gone = ids.reduce((n, id) => n + R.readPlayers(store, code)[id].grid.filter(c => c.gone).length, 0);
    assert.equal(g.deck.length + g.discard.length + (g.drawn === null ? 0 : 1) + inGrids - gone, 150, 'cartes perdues ou dupliquées');

    if (g.status === 'roundEnd') { apply(R.startRoundOps(ctxOf(ids[0]), false, rnd).ops); continue; }
    if (g.status === 'reveal') {
      const adv = R.advanceOps(ctxOf(ids[0]));
      if (adv) { apply(adv); continue; }
      for (const id of ids) {
        const c = ctxOf(id);
        const i = [...Array(12).keys()].find(k => R.canPickCell(c, k));
        if (i !== undefined) { apply(R.cellOps(c, i)); break; }
      }
      continue;
    }
    const me = g.order[g.turn];
    const c = ctxOf(me);
    assert.equal(R.isMyTurn(c), true);
    // personne d'autre ne peut jouer
    for (const id of ids) if (id !== me) assert.equal(R.canDrawDeck(ctxOf(id)), false);
    if (R.canDrawDeck(c)) { apply(rnd() < 0.5 && R.canTakeDiscard(c) ? R.takeDiscardOps(c) : R.drawDeckOps(c, rnd)); continue; }
    if (R.canThrow(c) && rnd() < 0.3) { apply(R.throwOps(c)); continue; }
    const cells = [...Array(12).keys()].filter(k => R.canPickCell(c, k));
    assert.ok(cells.length > 0, 'le joueur doit pouvoir jouer');
    apply(R.cellOps(c, cells[Math.floor(rnd() * cells.length)]));
  }
  const g = R.readGame(store, code)!;
  assert.ok(g.order.some(id => g.totals[id] >= R.END_SCORE));
  assert.equal(g.history.length, g.round);
  return g;
}

test('des parties complètes de 2 à 8 joueurs se terminent sans incohérence', () => {
  for (let n = 2; n <= 8; n++) for (let seed = 1; seed <= 5; seed++) playWholeGame(n, seed * 97 + n);
});
