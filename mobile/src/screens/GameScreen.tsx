import React, { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import * as R from '../game/rules';
import type { Session, SessionState } from '../net/session';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { C, F } from '../ui/theme';

export const WEB_URL = 'https://benoitleveque.github.io/card-game/';

type Props = { session: Session; state: SessionState; me: string; myName: string; onLeave: () => void; toast: (m: string) => void };

export function GameScreen({ session, state, me, myName, onLeave, toast }: Props) {
  const insets = useSafeAreaInsets();
  const code = state.code!;
  const game = R.readGame(state.store, code);
  const players = R.readPlayers(state.store, code);
  const busy = useRef(false);
  const advancing = useRef(false);

  const ctx: R.Ctx | null = game ? { game, players, me, myName } : null;
  const isHost = state.role === 'host';

  // L'écran ne doit pas s'éteindre pendant une partie : en veille, l'hôte ne peut plus héberger.
  useKeepAwake();

  // Quitter par erreur coupe la partie pour tout le monde si on est l'hôte : on demande confirmation.
  const confirmLeave = () => {
    const live = game && game.status !== 'over';
    if (!live) { onLeave(); return; }
    Alert.alert(
      'Quitter la partie ?',
      isHost
        ? 'Tu héberges cette partie : les autres joueurs seront bloqués jusqu’à ce que tu la reprennes depuis l’accueil.'
        : 'Tu pourras la rejoindre à nouveau avec le code ' + code + '.',
      [{ text: 'Rester', style: 'cancel' }, { text: 'Quitter', style: 'destructive', onPress: onLeave }],
    );
  };
  const leaveRef = useRef(confirmLeave);
  leaveRef.current = confirmLeave;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { leaveRef.current(); return true; });
    return () => sub.remove();
  }, []);

  const run = async (ops: R.Op[]) => {
    if (busy.current || !ops.length) return;
    busy.current = true;
    try { await session.write(ops); Haptics.selectionAsync().catch(() => {}); }
    catch (e) { toast('Action impossible : ' + (e as Error).message); }
    finally { busy.current = false; }
  };

  // L'hôte fait démarrer la manche quand tout le monde a retourné ses 2 cartes.
  useEffect(() => {
    if (!ctx || !isHost || advancing.current) return;
    const ops = R.advanceOps(ctx);
    if (!ops) return;
    advancing.current = true;
    session.write(ops).catch(e => toast((e as Error).message)).finally(() => { advancing.current = false; });
  });

  // Vibration quand ton tour arrive.
  const myTurn = ctx ? R.isMyTurn(ctx) : false;
  useEffect(() => { if (myTurn) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }, [myTurn]);

  const share = () => Share.share({ message: `On joue à Douze ? Code de la partie : ${code}\nSur le site : ${WEB_URL}#${code}\nSur l’appli Douze : « Rejoindre » avec le code ${code}.` }).catch(() => {});

  const banner = !state.connected
    ? 'Connexion perdue, reconnexion…'
    : state.role === 'guest' && !state.hostOnline ? 'L’hôte s’est déconnecté : la partie reprendra quand il reviendra.' : null;

  if (!game || !ctx) {
    return (
      <View style={[s.page, { paddingTop: insets.top + 12 }]}>
        <Header code={code} onShare={share} onLeave={confirmLeave} />
        <Text style={s.note}>Chargement de la partie {code}…</Text>
      </View>
    );
  }

  const live = game.status === 'reveal' || game.status === 'play';
  return (
    <View style={{ flex: 1 }}>
      {live
        ? <Live ctx={ctx} insets={insets} onShare={share} onLeave={confirmLeave} run={run} />
        : <Board ctx={ctx} insets={insets} onShare={share} onLeave={confirmLeave} run={run} toast={toast} />}
      {banner && <View style={[s.banner, { top: insets.top + 6 }]}><Text style={s.bannerText}>{banner}</Text></View>}
    </View>
  );
}

function Header({ code, round, onShare, onLeave }: { code: string; round?: number; onShare: () => void; onLeave: () => void }) {
  const { width } = useWindowDimensions();
  return (
    <View style={s.header}>
      {/* Sur les petits écrans (iPhone SE…), le logo laisse la place aux boutons. */}
      {width >= 380 ? <Text style={s.logo}>Douze</Text> : <View style={{ marginRight: 'auto' }} />}
      {!!round && width >= 400 && <Text style={s.round}>Manche {round}</Text>}
      <View style={s.chip}><Text style={s.chipText}>{code}</Text></View>
      <Button title="Partager" kind="ghost" small onPress={onShare} />
      <Button title="Quitter" kind="ghost" small onPress={onLeave} />
    </View>
  );
}

type Insets = { top: number; bottom: number; left: number; right: number };
type ViewProps = { ctx: R.Ctx; insets: Insets; onShare: () => void; onLeave: () => void; run: (ops: R.Op[]) => Promise<void> };

/* ---------- pendant la manche : tout tient dans l'écran ---------- */
function Live({ ctx, insets, onShare, onLeave, run }: ViewProps) {
  const { game: g, players, me } = ctx;
  const [area, setArea] = useState({ w: 0, h: 0 });
  const playing = g.order.includes(me);
  const my = players[me]?.grid || [];
  const cur = g.order[g.turn];
  const top = g.discard.length ? g.discard[g.discard.length - 1] : null;
  const hint = R.hintFor(ctx);
  const turn = R.isMyTurn(ctx);
  const drawPhase = R.canDrawDeck(ctx);

  // Taille des cartes de ta grille : la plus grande qui tienne en largeur ET en hauteur.
  const GAP = 8;
  const cw = Math.max(30, Math.floor(Math.min((area.w - GAP * 3) / 4, (area.h - GAP * 2) / 3 / 1.4)));
  const pileW = 66;

  return (
    <View style={[s.live, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 8, paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }]}>
      <Header code={g.code} round={g.round} onShare={onShare} onLeave={onLeave} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
        {g.order.filter(id => id !== me).map(id => {
          const gr = players[id]?.grid || [];
          const active = g.status === 'play' && cur === id;
          return (
            <View key={id} style={[s.mini, active && s.miniTurn]}>
              <View style={s.miniHead}>
                <Text style={s.miniName} numberOfLines={1}>{R.nameOf(players, id)}</Text>
                <Text style={s.miniScore}>{g.status === 'reveal' ? `${R.upCount(gr)}/2` : R.visSum(gr)}</Text>
              </View>
              <View style={s.miniGrid}>{gr.map((c, i) => <Card key={i} cell={c} width={19} />)}</View>
            </View>
          );
        })}
      </ScrollView>

      <View style={s.table}>
        <View style={s.pile}>
          <Card cell={{ v: 0, up: false, gone: false }} width={pileW} hot={drawPhase} onPress={drawPhase ? () => run(R.drawDeckOps(ctx)) : undefined} label="Pioche" />
          <Text style={s.pileLabel}>Pioche</Text>
        </View>
        <View style={s.pile}>
          <Card
            cell={top === null ? null : { v: top, up: true, gone: false }}
            width={pileW}
            hot={R.canTakeDiscard(ctx) || R.canThrow(ctx)}
            onPress={R.canTakeDiscard(ctx) ? () => run(R.takeDiscardOps(ctx)) : R.canThrow(ctx) ? () => run(R.throwOps(ctx)) : undefined}
            label="Défausse"
          />
          <Text style={s.pileLabel}>Défausse</Text>
        </View>
        {g.drawn !== null && (
          <>
            <Text style={s.arrow}>→</Text>
            <View style={s.pile}>
              <Card cell={{ v: g.drawn, up: true, gone: false }} width={pileW} />
              <Text style={[s.pileLabel, { color: C.gold, fontFamily: F.black }]} numberOfLines={1}>{cur === me ? 'Ta carte' : R.nameOf(players, cur)}</Text>
            </View>
          </>
        )}
      </View>

      <View style={[s.hint, hint.mine && s.hintMine]}>
        <Text style={[s.hintTitle, hint.mine && { color: '#2a1533' }]}>{hint.title}</Text>
        {!!hint.sub && <Text style={[s.hintSub, hint.mine && { color: '#2a1533' }]}>{hint.sub}</Text>}
        {turn && (drawPhase || R.canThrow(ctx)) && (
          <View style={s.acts}>
            {drawPhase && <Button title="Piocher" kind="dark" small onPress={() => run(R.drawDeckOps(ctx))} />}
            {R.canTakeDiscard(ctx) && <Button title={`Prendre le ${top}`} kind="outlineDark" small onPress={() => run(R.takeDiscardOps(ctx))} />}
            {R.canThrow(ctx) && <Button title={`Jeter le ${g.drawn} et retourner une carte`} kind="outlineDark" small onPress={() => run(R.throwOps(ctx))} />}
          </View>
        )}
      </View>

      {playing ? (
        <View style={[s.mine, turn && s.mineTurn]}>
          <View style={s.mineHead}>
            <Text style={s.mineTitle}>Toi</Text>
            <Text style={s.mineTitle}>score visible {R.visSum(my)}{g.totals?.[me] ? ` · total ${g.totals[me]}` : ''}</Text>
          </View>
          <View style={{ flex: 1 }} onLayout={(e: LayoutChangeEvent) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
            {area.w > 0 && (
              <View style={[s.grid, { width: cw * 4 + GAP * 3, gap: GAP }]}>
                {my.map((c, i) => {
                  const ok = R.canPickCell(ctx, i);
                  return <Card key={i} cell={c} width={cw} hot={ok} onPress={ok ? () => run(R.cellOps(ctx, i)) : undefined} />;
                })}
              </View>
            )}
          </View>
        </View>
      ) : (
        <View style={s.hint}><Text style={s.hintTitle}>Tu regardes cette partie</Text><Text style={s.hintSub}>Elle a commencé sans toi.</Text></View>
      )}
    </View>
  );
}

/* ---------- salon, fin de manche, fin de partie ---------- */
function Board({ ctx, insets, onShare, onLeave, run, toast }: ViewProps & { toast: (m: string) => void }) {
  const { game: g, players, me } = ctx;
  const isHost = g.host === me;
  const start = (reset: boolean) => {
    const r = R.startRoundOps(ctx, reset);
    if (r.error) toast(r.error); else run(r.ops);
  };
  let title = '', sub = '', action: React.ReactNode = null, body: React.ReactNode = null;

  if (g.status === 'lobby') {
    const ids = R.sortedPlayerIds(players);
    title = isHost ? 'Invite tes amis' : 'En attente du lancement';
    sub = isHost
      ? `Touche « Partager » pour envoyer le code ${g.code}. Ils peuvent jouer sur l’appli ou sur le site. Garde l’appli ouverte : c’est toi qui héberges la partie.`
      : `${R.nameOf(players, g.host)} lance la partie quand tout le monde est là.`;
    if (isHost) action = <Button title={ids.length < 2 ? 'En attente de joueurs…' : `Lancer la partie (${ids.length} joueurs)`} disabled={ids.length < 2} onPress={() => start(false)} />;
    body = (
      <View style={s.chips}>
        {ids.map(id => <View key={id} style={s.player}><Text style={s.playerText}>{R.nameOf(players, id)}{id === g.host ? ' · hôte' : ''}{id === me ? ' (toi)' : ''}</Text></View>)}
      </View>
    );
  } else {
    const ranks = [...g.order].sort((a, b) => (g.totals[a] || 0) - (g.totals[b] || 0));
    if (g.status === 'over') {
      title = `${R.nameOf(players, ranks[0])} gagne avec ${g.totals[ranks[0]] || 0} points !`;
      sub = `Partie terminée en ${g.round} manche${g.round > 1 ? 's' : ''}.`;
      if (isHost) action = <Button title="Revanche" onPress={() => start(true)} />;
    } else {
      title = `Fin de la manche ${g.round}`;
      sub = (g.doubled ? `${R.nameOf(players, g.doubled)} a fini sans avoir le plus petit score : ses points sont doublés. ` : '')
        + (isHost ? 'Lance la suivante quand vous êtes prêts.' : `${R.nameOf(players, g.host)} lance la manche suivante.`);
      if (isHost) action = <Button title="Manche suivante" onPress={() => start(false)} />;
    }
    const last = g.history.at(-1) || {};
    body = (
      <>
        <Scores ctx={ctx} />
        <View style={s.results}>
          {g.order.map(id => (
            <View key={id} style={s.result}>
              <View style={s.miniHead}>
                <Text style={s.miniName} numberOfLines={1}>{R.nameOf(players, id)}{id === me ? ' (toi)' : ''}</Text>
                <Text style={s.miniScore}>{last[id] ?? ''}</Text>
              </View>
              <View style={[s.miniGrid, { width: 4 * 28 + 3 * 3 }]}>{(players[id]?.grid || []).map((c, i) => <Card key={i} cell={c} width={28} />)}</View>
            </View>
          ))}
        </View>
      </>
    );
  }

  return (
    <ScrollView contentContainerStyle={[s.page, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 32 }]}>
      <Header code={g.code} onShare={onShare} onLeave={onLeave} />
      <View style={s.status}>
        <Text style={s.statusTitle}>{title}</Text>
        {!!sub && <Text style={s.statusSub}>{sub}</Text>}
        {action && <View style={{ marginTop: 12 }}>{action}</View>}
      </View>
      {body}
    </ScrollView>
  );
}

function Scores({ ctx }: { ctx: R.Ctx }) {
  const { game: g, players } = ctx;
  if (!g.history.length) return null;
  const col = { flex: 1, minWidth: 48 };
  return (
    <ScrollView horizontal style={{ marginTop: 18 }} contentContainerStyle={{ minWidth: '100%' }}>
      <View style={{ flex: 1 }}>
        <Text style={[s.statusTitle, { fontSize: 18, marginBottom: 6 }]}>Scores</Text>
        <View style={s.tr}>
          <Text style={[s.th, { width: 70 }]}>Manche</Text>
          {g.order.map(id => <Text key={id} style={[s.th, col, s.num]} numberOfLines={1}>{R.nameOf(players, id)}</Text>)}
        </View>
        {g.history.map((row, k) => (
          <View key={k} style={s.tr}>
            <Text style={[s.td, { width: 70 }]}>{k + 1}</Text>
            {g.order.map(id => <Text key={id} style={[s.td, col, s.num, g.doubled === id && k === g.history.length - 1 && { color: C.gold }]}>{row[id] ?? ''}</Text>)}
          </View>
        ))}
        <View style={[s.tr, { borderBottomWidth: 0 }]}>
          <Text style={[s.tdTotal, { width: 70 }]}>Total</Text>
          {g.order.map(id => <Text key={id} style={[s.tdTotal, col, s.num]}>{g.totals[id] || 0}</Text>)}
        </View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { paddingHorizontal: 16, maxWidth: 680, width: '100%', alignSelf: 'center' },
  note: { fontFamily: F.body, color: C.mute, fontSize: 15, marginTop: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { fontFamily: F.title, fontSize: 22, color: C.ink, marginRight: 'auto' },
  round: { fontFamily: F.body, fontSize: 13, color: C.mute },
  chip: { borderWidth: 1.5, borderColor: C.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: C.felt2 },
  chipText: { fontFamily: F.titleMid, fontSize: 15, color: C.ink, letterSpacing: 2 },
  banner: { position: 'absolute', left: 16, right: 16, backgroundColor: '#5a1f1f', borderRadius: 12, padding: 10 },
  bannerText: { fontFamily: F.bold, color: C.ink, fontSize: 14, textAlign: 'center' },

  live: { flex: 1, gap: 8, maxWidth: 640, width: '100%', alignSelf: 'center' },
  mini: { width: 104, backgroundColor: 'rgba(29,14,36,.6)', borderRadius: 10, padding: 6, borderWidth: 1.5, borderColor: C.line },
  miniTurn: { borderColor: C.gold },
  miniHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 4, marginBottom: 4 },
  miniName: { fontFamily: F.black, fontSize: 12, color: C.ink, flexShrink: 1 },
  miniScore: { fontFamily: F.black, fontSize: 12, color: C.ink },
  miniGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  table: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 14 },
  pile: { alignItems: 'center', gap: 4, maxWidth: 80 },
  pileLabel: { fontFamily: F.body, fontSize: 12, color: C.mute },
  arrow: { fontFamily: F.title, fontSize: 22, color: C.gold, alignSelf: 'center' },
  hint: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: C.felt, borderWidth: 1.5, borderColor: C.line },
  hintMine: { backgroundColor: C.gold, borderColor: C.gold },
  hintTitle: { fontFamily: F.title, fontSize: 19, color: C.ink, lineHeight: 23 },
  hintSub: { fontFamily: F.body, fontSize: 13, color: C.mute, marginTop: 2 },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  mine: { flex: 1, minHeight: 0, backgroundColor: 'rgba(29,14,36,.55)', borderRadius: 18, borderWidth: 1.5, borderColor: C.line, padding: 10 },
  mineTurn: { borderColor: C.gold },
  mineHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  mineTitle: { fontFamily: F.black, fontSize: 14, color: C.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'center', marginVertical: 'auto' },

  status: { backgroundColor: C.felt, borderRadius: 16, padding: 16, borderWidth: 1.5, borderColor: C.line, marginTop: 14 },
  statusTitle: { fontFamily: F.title, fontSize: 24, color: C.ink, lineHeight: 28 },
  statusSub: { fontFamily: F.body, fontSize: 14, color: C.mute, marginTop: 6, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  player: { backgroundColor: C.felt2, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  playerText: { fontFamily: F.bold, color: C.ink, fontSize: 15 },
  results: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 18 },
  result: { backgroundColor: 'rgba(29,14,36,.55)', borderRadius: 12, padding: 8, borderWidth: 1.5, borderColor: C.line },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: 7 },
  th: { fontFamily: F.bold, fontSize: 13, color: C.mute },
  td: { fontFamily: F.body, fontSize: 15, color: C.ink },
  tdTotal: { fontFamily: F.title, fontSize: 17, color: C.ink },
  num: { textAlign: 'right' },
});
