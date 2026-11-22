/**
 * Connexion à une partie, même protocole que la version web :
 * relais MQTT public, l'hôte garde l'état et le publie (message retenu),
 * les autres envoient des opérations et reçoivent un accusé.
 *
 *   douze-jeu/v1/<CODE>/state        état complet (retenu), publié par l'hôte
 *   douze-jeu/v1/<CODE>/host         "on" / "off" (retenu, testament MQTT)
 *   douze-jeu/v1/<CODE>/op           opérations envoyées à l'hôte
 *   douze-jeu/v1/<CODE>/ack/<joueur> accusés de l'hôte
 */
import { applyOp, type Op, type Store } from '../game/rules';

export const BROKER = 'wss://broker.emqx.io:8084/mqtt';
const topic = (code: string) => 'douze-jeu/v1/' + code;

/** Le strict nécessaire d'un client mqtt.js, pour pouvoir le remplacer dans les tests. */
export interface MqttLike {
  on(ev: 'connect' | 'offline' | 'close', fn: () => void): unknown;
  on(ev: 'error', fn: (e: Error) => void): unknown;
  on(ev: 'message', fn: (topic: string, payload: { toString(): string }) => void): unknown;
  subscribe(t: string | string[], o?: { qos: 0 | 1 }): unknown;
  publish(t: string, payload: string, o?: { qos?: 0 | 1; retain?: boolean }): unknown;
  end(force?: boolean): unknown;
  /** Présents sur mqtt.js ; optionnels pour les tests. */
  connected?: boolean;
  reconnect?(): unknown;
}
export type Connect = (url: string, opts: Record<string, unknown>) => MqttLike;

export interface KeyValue {
  get(k: string): Promise<string | null>;
  set(k: string, v: string): Promise<void>;
}

export type SessionState = {
  code: string | null;
  role: 'host' | 'guest' | null;
  store: Store;
  hostOnline: boolean;
  connected: boolean;
  error: string | null;
};

const HOST_KEY = 'douze-host';

export class Session {
  private mq: MqttLike | null = null;
  private wait = new Map<number, { res: () => void; rej: (e: Error) => void }>();
  private seq = 0;
  private listeners = new Set<(s: SessionState) => void>();
  state: SessionState = { code: null, role: null, store: {}, hostOnline: true, connected: false, error: null };

  private connect: Connect;
  private kv: KeyValue;
  me: string;
  constructor(connect: Connect, kv: KeyValue, me: string) { this.connect = connect; this.kv = kv; this.me = me; }

  subscribe(fn: (s: SessionState) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit(patch: Partial<SessionState> = {}) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(f => f(this.state));
  }

  private open(will?: { topic: string; payload: string; retain: boolean; qos: 1 }): Promise<MqttLike> {
    return new Promise((res, rej) => {
      let done = false;
      const c = this.connect(BROKER, {
        clientId: 'douze_' + this.me + '_' + Math.random().toString(36).slice(2, 6),
        // keepalive court : une connexion coupée pendant la mise en veille est détectée en ~20 s.
        clean: true, reconnectPeriod: 2000, connectTimeout: 10000, keepalive: 15, ...(will ? { will } : {}),
      });
      const fail = (m: string) => { if (done) return; done = true; try { c.end(true); } catch { /* rien */ } rej(new Error(m)); };
      c.on('connect', () => { if (!done) { done = true; res(c); } else if (this.mq === c) this.emit({ connected: true, error: null }); });
      c.on('offline', () => { if (done && this.mq === c) this.emit({ connected: false }); });
      c.on('error', (e: Error) => fail('Serveur de jeu injoignable (' + (e?.message || 'erreur') + ')'));
      const to = setTimeout(() => fail('Serveur de jeu injoignable : vérifie ta connexion internet.'), 12000);
      c.on('connect', () => clearTimeout(to));
    });
  }

  /** L'appli revient au premier plan : relance tout de suite la connexion si elle est tombée. */
  wake() {
    const c = this.mq;
    if (c && c.connected === false && c.reconnect) { try { c.reconnect(); } catch { /* mqtt.js réessaiera seul */ } }
  }

  close() {
    const c = this.mq;
    if (c) {
      try {
        if (this.state.role === 'host' && this.state.code) c.publish(topic(this.state.code) + '/host', 'off', { retain: true, qos: 1 });
        c.end(false);
      } catch { /* rien */ }
    }
    this.mq = null;
    this.wait.forEach(w => w.rej(new Error('partie quittée')));
    this.wait.clear();
    this.emit({ code: null, role: null, store: {}, connected: false, hostOnline: true });
  }

  private broadcast() {
    const { code, role, store } = this.state;
    if (this.mq && code && role === 'host') this.mq.publish(topic(code) + '/state', JSON.stringify(store), { retain: true, qos: 1 });
  }
  private async persist() {
    const { code, role, store } = this.state;
    if (code && role === 'host') await this.kv.set(HOST_KEY, JSON.stringify({ code, store })).catch(() => {});
  }

  /** Héberger une partie (nouvelle ou reprise). */
  async host(code: string, store: Store = {}) {
    this.close();
    const base = topic(code);
    const c = await this.open({ topic: base + '/host', payload: 'off', retain: true, qos: 1 });
    this.mq = c;
    this.emit({ code, role: 'host', store, connected: true, hostOnline: true, error: null });
    const announce = () => { c.publish(base + '/host', 'on', { retain: true, qos: 1 }); this.broadcast(); };
    c.on('connect', announce);
    c.on('message', (t, buf) => {
      if (t !== base + '/op') return;
      let m: { id: number; from: string; op: Op['op']; path: string; data?: Record<string, unknown> };
      try { m = JSON.parse(buf.toString()); } catch { return; }
      let err: string | null = null;
      const store = { ...this.state.store };
      try { applyOp(store, { op: m.op, path: m.path, data: m.data }); } catch (e) { err = (e as Error).message; }
      c.publish(base + '/ack/' + m.from, JSON.stringify({ id: m.id, err }), { qos: 1 });
      if (!err) { this.emit({ store }); this.persist(); this.broadcast(); }
    });
    c.subscribe(base + '/op', { qos: 1 });
    announce();
    await this.persist();
  }

  /** Rejoindre la partie d'un autre ; résout quand l'état a été reçu. */
  async join(code: string) {
    if (this.state.code === code && this.mq) return;
    this.close();
    const base = topic(code);
    const c = await this.open();
    this.mq = c;
    this.emit({ code, role: 'guest', store: {}, connected: true, error: null });
    await new Promise<void>((res, rej) => {
      let first = true;
      const to = setTimeout(() => { if (first) { first = false; this.close(); rej(new Error('Aucune partie avec ce code.')); } }, 8000);
      c.on('message', (t, buf) => {
        const s = buf.toString();
        if (t === base + '/state') {
          let store: Store; try { store = JSON.parse(s) || {}; } catch { return; }
          this.emit({ store });
          if (first) { first = false; clearTimeout(to); res(); }
        } else if (t === base + '/host') this.emit({ hostOnline: s === 'on' });
        else if (t === base + '/ack/' + this.me) {
          let m: { id: number; err: string | null }; try { m = JSON.parse(s); } catch { return; }
          const w = this.wait.get(m.id);
          if (w) { this.wait.delete(m.id); m.err ? w.rej(new Error(m.err)) : w.res(); }
        }
      });
      c.subscribe([base + '/state', base + '/host', base + '/ack/' + this.me], { qos: 1 });
    });
  }

  /** Écrit des opérations dans l'ordre. L'hôte applique directement, un invité attend chaque accusé. */
  async write(ops: Op[]) {
    if (!ops.length) return;
    const { code, role } = this.state;
    if (!code) throw new Error('pas de partie en cours');
    if (role === 'host') {
      const store = { ...this.state.store };
      ops.forEach(o => applyOp(store, o));
      this.emit({ store });
      await this.persist();
      this.broadcast();
      return;
    }
    for (const o of ops) {
      const c = this.mq;
      if (!c) throw new Error('pas connecté à la partie');
      const id = ++this.seq;
      await new Promise<void>((res, rej) => {
        const to = setTimeout(() => { if (this.wait.delete(id)) rej(new Error('l’hôte ne répond pas (a-t-il quitté ?)')); }, 8000);
        this.wait.set(id, { res: () => { clearTimeout(to); res(); }, rej: e => { clearTimeout(to); rej(e); } });
        c.publish(topic(code) + '/op', JSON.stringify({ id, from: this.me, ...o }), { qos: 1 });
      });
      // L'hôte a accepté : on applique tout de suite en local, sans attendre le prochain état diffusé,
      // pour que l'action suivante (ex. deuxième carte retournée) parte d'un état à jour.
      const store = { ...this.state.store };
      try { applyOp(store, o); this.emit({ store }); } catch { /* l'état de l'hôte corrigera */ }
    }
  }

  async savedHost(): Promise<{ code: string; store: Store } | null> {
    try {
      const h = JSON.parse((await this.kv.get(HOST_KEY)) || 'null');
      return h?.code && h.store?.['games/' + h.code] ? h : null;
    } catch { return null; }
  }
}
