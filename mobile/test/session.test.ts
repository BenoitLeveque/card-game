import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/game/rules';
import { Session, type Connect, type KeyValue, type MqttLike } from '../src/net/session';

/** Relais MQTT en mémoire : messages retenus, testament, abonnements exacts. */
function fakeBroker() {
  const retained = new Map<string, string>();
  const clients = new Set<FakeClient>();
  class FakeClient implements MqttLike {
    subs = new Set<string>();
    handlers: Record<string, ((...a: any[]) => void)[]> = {};
    connected = false;
    constructor(public will?: { topic: string; payload: string; retain: boolean }) {
      clients.add(this);
      setTimeout(() => { this.connected = true; this.emit('connect'); }, 1);
    }
    on(ev: string, fn: (...a: any[]) => void) { (this.handlers[ev] ||= []).push(fn); return this; }
    emit(ev: string, ...a: unknown[]) { (this.handlers[ev] || []).forEach(f => f(...a)); }
    subscribe(t: string | string[]) {
      for (const x of [t].flat()) { this.subs.add(x); const r = retained.get(x); if (r !== undefined) setTimeout(() => this.emit('message', x, Buffer.from(r)), 1); }
    }
    publish(t: string, payload: string, o?: { retain?: boolean }) {
      if (o?.retain) retained.set(t, payload);
      setTimeout(() => clients.forEach(c => c.connected && c.subs.has(t) && c.emit('message', t, Buffer.from(payload))), 1);
    }
    end() { this.connected = false; clients.delete(this); }
    /** coupure brutale : le relais publie le testament */
    drop() { this.end(); if (this.will) this.publish(this.will.topic, this.will.payload, { retain: this.will.retain }); }
  }
  const connect: Connect = (_url, opts) => new FakeClient(opts.will as FakeClient['will']);
  return { connect, clients };
}
const memKv = (): KeyValue => { const m = new Map<string, string>(); return { get: async k => m.get(k) ?? null, set: async (k, v) => { m.set(k, v); } }; };
const until = async (cond: () => boolean, ms = 2000) => {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error('délai dépassé'); await new Promise(r => setTimeout(r, 2)); }
};

test('un invité rejoint, joue, et l’état est partagé', async () => {
  const b = fakeBroker();
  const host = new Session(b.connect, memKv(), 'h');
  const guest = new Session(b.connect, memKv(), 'g');
  await host.host('ABCD');
  await host.write(R.createGameOps('ABCD', 'h', 'Hôte'));
  await guest.join('ABCD');
  const j = R.joinOps(guest.state.store, 'ABCD', 'g', 'Invité');
  await guest.write(j.ops);
  assert.equal(Object.keys(R.readPlayers(host.state.store, 'ABCD')).length, 2);

  const ctx = (s: Session): R.Ctx => ({ game: R.readGame(s.state.store, 'ABCD')!, players: R.readPlayers(s.state.store, 'ABCD'), me: s.me, myName: s.me });
  await host.write(R.startRoundOps(ctx(host), false).ops);
  await until(() => R.readGame(guest.state.store, 'ABCD')?.status === 'reveal');
  // l'invité retourne 2 cartes (deux écritures successives, chacune acquittée)
  await guest.write(R.cellOps(ctx(guest), 0));
  await guest.write(R.cellOps(ctx(guest), 1));
  assert.equal(R.upCount(R.readPlayers(host.state.store, 'ABCD').g.grid), 2);
  host.close(); guest.close();
});

test('rejoindre un code inexistant échoue proprement', async () => {
  const b = fakeBroker();
  const guest = new Session(b.connect, memKv(), 'g');
  await assert.rejects(guest.join('ZZZZ'), /Aucune partie/);
  assert.equal(guest.state.code, null);
});

test('l’invité voit l’hôte se déconnecter puis revenir, et la partie reprend', async () => {
  const b = fakeBroker();
  const kv = memKv();
  const host = new Session(b.connect, kv, 'h');
  const guest = new Session(b.connect, memKv(), 'g');
  await host.host('ABCD');
  await host.write(R.createGameOps('ABCD', 'h', 'Hôte'));
  await guest.join('ABCD');
  await until(() => guest.state.hostOnline);
  [...b.clients].find(c => c.will?.topic.endsWith('/host'))!.drop();
  await until(() => !guest.state.hostOnline);
  await assert.rejects(guest.write(R.joinOps(guest.state.store, 'ABCD', 'g', 'G').ops), /ne répond pas/);

  const again = new Session(b.connect, kv, 'h');
  const saved = await again.savedHost();
  assert.equal(saved?.code, 'ABCD');
  await again.host(saved!.code, saved!.store);
  await until(() => guest.state.hostOnline);
  await guest.write(R.joinOps(guest.state.store, 'ABCD', 'g', 'G').ops);
  assert.ok(R.readPlayers(again.state.store, 'ABCD').g);
  again.close(); guest.close();
});
