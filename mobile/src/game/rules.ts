/**
 * Règles et actions du jeu, sans dépendance à React ni au réseau.
 *
 * Le modèle de données est IDENTIQUE à la version web (douze/index.html) :
 *   games/<CODE>                  → document de la partie (Game)
 *   games/<CODE>/players/<id>     → un document par joueur (Player)
 * Chaque action renvoie une liste d'opérations à appliquer dans l'ordre
 * (documents joueurs d'abord, document de partie ensuite), ce qui permet
 * à l'app et au site de jouer ensemble sur la même partie.
 */

export type Cell = { v: number; up: boolean; gone: boolean };
export type Player = { name: string; joinedAt: number; grid: Cell[]; round?: number };
export type Status = 'lobby' | 'reveal' | 'play' | 'roundEnd' | 'over';
export type Game = {
  code: string;
  host: string;
  status: Status;
  createdAt: number;
  round: number;
  order: string[];
  turn: number;
  deck: number[];
  discard: number[];
  drawn: number | null;
  drawnFrom: 'deck' | 'discard' | null;
  mustFlip: boolean;
  finisher: string | null;
  starter: string | null;
  doubled: string | null;
  totals: Record<string, number>;
  history: Record<string, number>[];
  msg: string;
};
export type Store = Record<string, any>;
export type Op = { op: 'set' | 'update' | 'delete'; path: string; data?: Record<string, unknown> };
export type Players = Record<string, Player>;

export const MAX_PLAYERS = 8;
export const END_SCORE = 100;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export const FULL_DECK: number[] = (() => {
  const a: number[] = [];
  const add = (v: number, n: number) => { for (let i = 0; i < n; i++) a.push(v); };
  add(-2, 5); add(-1, 10); add(0, 15);
  for (let v = 1; v <= 12; v++) add(v, 10);
  return a;
})();

export type Rng = () => number;
export function shuffle<T>(src: T[], rnd: Rng = Math.random): T[] {
  const a = src.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const newCode = (rnd: Rng = Math.random) =>
  Array.from({ length: 4 }, () => LETTERS[Math.floor(rnd() * LETTERS.length)]).join('');

export const gamePath = (code: string) => `games/${code}`;
export const playerPath = (code: string, id: string) => `games/${code}/players/${id}`;

export const upCount = (g?: Cell[]) => (g || []).filter(c => c.up && !c.gone).length;
export const visSum = (g?: Cell[]) => (g || []).filter(c => c.up && !c.gone).reduce((s, c) => s + c.v, 0);

/** Élimine les colonnes de 3 cartes visibles identiques. Pousse leurs valeurs sur la défausse si fournie. */
export function stripCols(grid: Cell[], discard: number[] | null): boolean {
  let hit = false;
  for (let c = 0; c < 4; c++) {
    const ix = [c, c + 4, c + 8];
    const cs = ix.map(k => grid[k]);
    if (cs.every(x => x && !x.gone && x.up) && cs.every(x => x.v === cs[0].v)) {
      ix.forEach(k => { if (discard) discard.push(grid[k].v); grid[k] = { ...grid[k], gone: true }; });
      hit = true;
    }
  }
  return hit;
}

/* ---------- lecture du store ---------- */
export function readGame(store: Store, code: string): Game | null {
  return (store[gamePath(code)] as Game) ?? null;
}
export function readPlayers(store: Store, code: string): Players {
  const prefix = gamePath(code) + '/players/';
  const out: Players = {};
  for (const [k, v] of Object.entries(store)) {
    if (k.startsWith(prefix) && k.split('/').length === 4) out[k.slice(prefix.length)] = v as Player;
  }
  return out;
}
export const sortedPlayerIds = (players: Players) =>
  Object.entries(players).sort((a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0)).map(([id]) => id);

/* ---------- état dérivé pour l'interface ---------- */
export type Ctx = { game: Game; players: Players; me: string; myName: string };
export const isMyTurn = ({ game, me }: Ctx) => game.status === 'play' && game.order[game.turn] === me;
export const nameOf = (players: Players, id?: string | null) => (id && players[id]?.name) || 'Joueur';

export function canDrawDeck(ctx: Ctx) { return isMyTurn(ctx) && ctx.game.drawn === null && !ctx.game.mustFlip; }
export function canTakeDiscard(ctx: Ctx) { return canDrawDeck(ctx) && ctx.game.discard.length > 0; }
export function canThrow(ctx: Ctx) { return isMyTurn(ctx) && ctx.game.drawnFrom === 'deck' && ctx.game.drawn !== null; }
export function canPickCell(ctx: Ctx, i: number) {
  const { game } = ctx;
  const grid = ctx.players[ctx.me]?.grid || [];
  const c = grid[i];
  if (!c || c.gone) return false;
  if (game.status === 'reveal') return !c.up && upCount(grid) < 2;
  if (!isMyTurn(ctx)) return false;
  if (game.drawn !== null) return true;
  return game.mustFlip && !c.up;
}

/* ---------- actions : chacune renvoie la liste d'opérations à écrire ---------- */
export function createGameOps(code: string, me: string, myName: string, now = Date.now()): Op[] {
  const game: Game = {
    code, host: me, status: 'lobby', createdAt: now, round: 0, order: [], turn: 0, deck: [], discard: [],
    drawn: null, drawnFrom: null, mustFlip: false, finisher: null, starter: null, doubled: null, totals: {}, history: [], msg: '',
  };
  return [
    { op: 'set', path: gamePath(code), data: game },
    { op: 'set', path: playerPath(code, me), data: { name: myName, joinedAt: now, grid: [] } },
  ];
}

/** Rejoindre : null si rien à écrire (déjà inscrit, ou partie commencée → spectateur). */
export function joinOps(store: Store, code: string, me: string, myName: string, now = Date.now()): { ops: Op[]; error?: string; spectator?: boolean } {
  const game = readGame(store, code);
  if (!game) return { ops: [], error: 'Aucune partie avec ce code.' };
  const players = readPlayers(store, code);
  const mine = players[me];
  if (mine) return { ops: mine.name !== myName ? [{ op: 'update', path: playerPath(code, me), data: { name: myName } }] : [] };
  if (game.status !== 'lobby') return { ops: [], spectator: true };
  if (Object.keys(players).length >= MAX_PLAYERS) return { ops: [], error: `Table complète (${MAX_PLAYERS} joueurs).` };
  return { ops: [{ op: 'set', path: playerPath(code, me), data: { name: myName, joinedAt: now, grid: [] } }] };
}

export function startRoundOps(ctx: Ctx, reset: boolean, rnd: Rng = Math.random): { ops: Op[]; error?: string } {
  const g = ctx.game;
  const ids = g.status === 'lobby' ? sortedPlayerIds(ctx.players).slice(0, MAX_PLAYERS) : g.order;
  if (ids.length < 2) return { ops: [], error: 'Il faut au moins 2 joueurs.' };
  const deck = shuffle(FULL_DECK, rnd);
  const round = (reset ? 0 : g.round) + 1;
  const ops: Op[] = ids.map(id => ({
    op: 'update', path: playerPath(g.code, id),
    data: { round, grid: deck.splice(-12).map(v => ({ v, up: false, gone: false })) },
  }));
  const patch: Partial<Game> = {
    status: 'reveal', order: ids, round, deck, discard: [deck.pop()!], turn: 0, drawn: null, drawnFrom: null,
    mustFlip: false, finisher: null, doubled: null, msg: '',
  };
  if (reset) Object.assign(patch, { totals: {}, history: [], starter: null });
  ops.push({ op: 'update', path: gamePath(g.code), data: patch });
  return { ops };
}

/** L'hôte fait commencer la manche quand tout le monde a retourné 2 cartes. */
export function advanceOps(ctx: Ctx): Op[] | null {
  const { game: g, players } = ctx;
  if (g.host !== ctx.me || g.status !== 'reveal') return null;
  if (!g.order.every(id => players[id]?.round === g.round && upCount(players[id].grid) >= 2)) return null;
  let t = g.starter ? g.order.indexOf(g.starter) : -1;
  if (t < 0) {
    let best = -99;
    g.order.forEach((id, i) => { const s = visSum(players[id].grid); if (s > best) { best = s; t = i; } });
  }
  return [{ op: 'update', path: gamePath(g.code), data: { status: 'play', turn: t, msg: nameOf(players, g.order[t]) + ' commence' } }];
}

export function drawDeckOps(ctx: Ctx, rnd: Rng = Math.random): Op[] {
  if (!canDrawDeck(ctx)) return [];
  const g = ctx.game;
  let deck = g.deck.slice(), discard = g.discard.slice();
  if (!deck.length) { const top = discard.pop()!; deck = shuffle(discard, rnd); discard = [top]; }
  const v = deck.pop()!;
  return [{ op: 'update', path: gamePath(g.code), data: { deck, discard, drawn: v, drawnFrom: 'deck', msg: ctx.myName + ' pioche' } }];
}

export function takeDiscardOps(ctx: Ctx): Op[] {
  if (!canTakeDiscard(ctx)) return [];
  const g = ctx.game;
  const discard = g.discard.slice();
  const v = discard.pop()!;
  return [{ op: 'update', path: gamePath(g.code), data: { discard, drawn: v, drawnFrom: 'discard', msg: `${ctx.myName} prend le ${v} de la défausse` } }];
}

export function throwOps(ctx: Ctx): Op[] {
  if (!canThrow(ctx)) return [];
  const g = ctx.game;
  return [{ op: 'update', path: gamePath(g.code), data: { discard: [...g.discard, g.drawn!], drawn: null, drawnFrom: null, mustFlip: true, msg: `${ctx.myName} jette le ${g.drawn}` } }];
}

export function cellOps(ctx: Ctx, i: number): Op[] {
  if (!canPickCell(ctx, i)) return [];
  const g = ctx.game;
  const grid = (ctx.players[ctx.me]?.grid || []).map(c => ({ ...c }));
  const c = grid[i];
  if (g.status === 'reveal') {
    grid[i].up = true;
    return [{ op: 'update', path: playerPath(g.code, ctx.me), data: { grid } }];
  }
  if (g.drawn !== null) {
    const discard = [...g.discard, c.v];
    grid[i] = { v: g.drawn, up: true, gone: false };
    return finishTurnOps(ctx, grid, discard, `${ctx.myName} échange ${c.up ? 'un ' + c.v : 'une carte cachée'} contre un ${g.drawn}`);
  }
  grid[i].up = true;
  return finishTurnOps(ctx, grid, g.discard.slice(), `${ctx.myName} retourne un ${c.v}`);
}

function finishTurnOps(ctx: Ctx, grid: Cell[], discard: number[], msg: string): Op[] {
  const g = ctx.game;
  if (stripCols(grid, discard)) msg += ' et élimine une colonne !';
  let finisher = g.finisher;
  if (!finisher && grid.every(x => x.gone || x.up)) { finisher = ctx.me; msg += ` — ${ctx.myName} a tout retourné, dernier tour !`; }
  const next = (g.turn + 1) % g.order.length;
  const ops: Op[] = [{ op: 'update', path: playerPath(g.code, ctx.me), data: { grid } }];
  if (finisher && g.order[next] === finisher) return ops.concat(endRoundOps(ctx, grid, discard, finisher));
  ops.push({ op: 'update', path: gamePath(g.code), data: { discard, drawn: null, drawnFrom: null, mustFlip: false, turn: next, finisher, msg } });
  return ops;
}

export function roundScores(order: string[], grids: Record<string, Cell[]>, finisher: string) {
  const scores: Record<string, number> = {};
  for (const id of order) scores[id] = grids[id].filter(x => !x.gone).reduce((s, x) => s + x.v, 0);
  const fs = scores[finisher];
  let doubled: string | null = null;
  if (fs > 0 && order.some(id => id !== finisher && scores[id] <= fs)) { scores[finisher] = fs * 2; doubled = finisher; }
  return { scores, doubled };
}

function endRoundOps(ctx: Ctx, myGrid: Cell[], discard: number[], finisher: string): Op[] {
  const g = ctx.game;
  const grids: Record<string, Cell[]> = {};
  for (const id of g.order) {
    const gr = (id === ctx.me ? myGrid : ctx.players[id]?.grid || []).map(x => ({ ...x, up: true }));
    stripCols(gr, null);
    grids[id] = gr;
  }
  const { scores, doubled } = roundScores(g.order, grids, finisher);
  const totals = { ...g.totals };
  g.order.forEach(id => { totals[id] = (totals[id] || 0) + scores[id]; });
  const over = g.order.some(id => totals[id] >= END_SCORE);
  const ops: Op[] = g.order.map(id => ({ op: 'update', path: playerPath(g.code, id), data: { grid: grids[id] } }));
  ops.push({
    op: 'update', path: gamePath(g.code), data: {
      status: over ? 'over' : 'roundEnd', discard, drawn: null, drawnFrom: null, mustFlip: false, totals,
      history: [...(g.history || []), scores], doubled, starter: finisher, finisher, msg: `Manche ${g.round} terminée`,
    },
  });
  return ops;
}

/** Applique une opération sur un store (utilisé par l'hôte et par les tests). */
export function applyOp(store: Store, o: Op) {
  const clone = (x: unknown) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  if (o.op === 'set') store[o.path] = clone(o.data);
  else if (o.op === 'update') {
    if (!store[o.path]) throw new Error('document absent');
    store[o.path] = { ...store[o.path], ...clone(o.data) };
  } else if (o.op === 'delete') delete store[o.path];
}

/* ---------- textes de consigne, partagés par les écrans ---------- */
export function hintFor(ctx: Ctx): { title: string; sub: string; mine: boolean } {
  const { game: g, players, me } = ctx;
  const my = players[me]?.grid || [];
  const playing = g.order.includes(me);
  const cur = g.order[g.turn];
  const last = g.finisher ? `Dernier tour : ${nameOf(players, g.finisher)} a tout retourné !` : '';
  if (g.status === 'reveal') {
    const left = 2 - upCount(my);
    if (playing && left > 0) return { mine: true, title: left === 2 ? 'Retourne 2 cartes de ta grille' : 'Encore 1 carte à retourner', sub: 'Touche des cartes cachées. Le plus gros total commencera.' };
    return { mine: false, title: 'En attente des autres…', sub: 'Chacun retourne 2 cartes.' };
  }
  if (isMyTurn(ctx)) {
    if (g.mustFlip) return { mine: true, title: 'Retourne une de tes cartes cachées', sub: last || 'Touche une carte cachée de ta grille.' };
    if (g.drawnFrom === 'deck') return { mine: true, title: `Tu as pioché un ${g.drawn}`, sub: `Touche une carte de ta grille pour la remplacer, ou jette ce ${g.drawn}.` };
    if (g.drawnFrom === 'discard') return { mine: true, title: `Place ton ${g.drawn}`, sub: 'Touche la carte de ta grille à remplacer.' };
    return { mine: true, title: 'À toi de jouer !', sub: last || 'Pioche une carte inconnue, ou prends celle de la défausse.' };
  }
  return { mine: false, title: 'Au tour de ' + nameOf(players, cur), sub: [last, g.msg].filter(Boolean).join(' · ') };
}
