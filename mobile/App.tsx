import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, StyleSheet, Text, View, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
// Import graisse par graisse : n'embarque que les 5 polices utilisées (et pas les 26 de la famille).
import { Fredoka_500Medium } from '@expo-google-fonts/fredoka/500Medium';
import { Fredoka_700Bold } from '@expo-google-fonts/fredoka/700Bold';
import { Nunito_400Regular } from '@expo-google-fonts/nunito/400Regular';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import AsyncStorage from '@react-native-async-storage/async-storage';
import mqtt from 'mqtt';
import * as R from './src/game/rules';
import { Session, type Connect, type KeyValue, type MqttLike } from './src/net/session';
import { HomeScreen } from './src/screens/HomeScreen';
import { GameScreen } from './src/screens/GameScreen';
import { C, F } from './src/ui/theme';
import { codeFromUrl, setUrlCode } from './src/platform';

SplashScreen.preventAutoHideAsync().catch(() => {});

const kv: KeyValue = {
  get: k => AsyncStorage.getItem(k),
  set: (k, v) => AsyncStorage.setItem(k, v),
};
const connect: Connect = (url, opts) => mqtt.connect(url, opts as mqtt.IClientOptions) as unknown as MqttLike;

async function loadIdentity() {
  let id = await AsyncStorage.getItem('douze-id');
  if (!id) {
    id = 'a' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    await AsyncStorage.setItem('douze-id', id);
  }
  const name = (await AsyncStorage.getItem('douze-name')) || '';
  return { id, name };
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ Fredoka_500Medium, Fredoka_700Bold, Nunito_400Regular, Nunito_700Bold, Nunito_800ExtraBold });
  const [session, setSession] = useState<Session | null>(null);
  const [name, setName] = useState('');

  useEffect(() => {
    loadIdentity()
      .catch(() => ({ id: 'a' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36), name: '' }))
      .then(({ id, name }) => { setName(name); setSession(new Session(connect, kv, id)); });
  }, []);

  // Au retour au premier plan, relancer la connexion si iOS/Android l'a coupée pendant la veille.
  useEffect(() => {
    if (!session) return;
    const sub = AppState.addEventListener('change', st => { if (st === 'active') session.wake(); });
    return () => sub.remove();
  }, [session]);

  // Une police manquante ne doit pas bloquer l'appli : on continue avec la police système.
  const ready = (fontsLoaded || !!fontError) && !!session;
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);

  if (!ready) return <View style={s.root} />;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Main session={session!} name={name} setName={setName} />
    </SafeAreaProvider>
  );
}

function Main({ session, name, setName }: { session: Session; name: string; setName: (n: string) => void }) {
  const state = useSyncExternalStore(useCallback((fn: () => void) => session.subscribe(fn), [session]), () => session.state);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [resume, setResume] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((m: string) => {
    setMsg(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(''), 3500);
  }, []);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => { if (!state.code) session.savedHost().then(h => setResume(h?.code ?? null)); }, [state.code, session]);

  const onName = (n: string) => { setName(n); AsyncStorage.setItem('douze-name', n.trim()).catch(() => {}); };
  const myName = name.trim();

  const busyRef = useRef(false); // évite un double appui avant le prochain rendu
  const guard = async (fn: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try { await fn(); } catch (e) { toast((e as Error).message); }
    finally { busyRef.current = false; setBusy(false); }
  };

  const create = () => guard(async () => {
    const code = R.newCode();
    await session.host(code, {});
    await session.write(R.createGameOps(code, session.me, myName));
  });
  const join = (code: string) => guard(async () => {
    await session.join(code);
    const r = R.joinOps(session.state.store, code, session.me, myName);
    if (r.error) { session.close(); throw new Error(r.error); }
    if (r.spectator) toast('Partie déjà commencée : tu la regardes en spectateur.');
    await session.write(r.ops);
  });
  const resumeHost = () => guard(async () => {
    const h = await session.savedHost();
    if (!h) throw new Error('Plus de partie à reprendre.');
    await session.host(h.code, h.store);
  });
  // Lien de partie (web) : …/card-game/#ABCD ouvre directement la partie, comme l'ancien site.
  const [linkCode] = useState(codeFromUrl);
  useEffect(() => {
    if (!linkCode) return;
    session.savedHost().then(h => {
      if (h?.code === linkCode) resumeHost();
      else if (myName) join(linkCode);
      else toast('Choisis un pseudo puis touche « Rejoindre »');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // L'adresse suit la partie en cours : on peut recharger la page ou copier le lien.
  useEffect(() => { setUrlCode(state.code); }, [state.code]);

  // Quitter : un invité se déconnecte ; l'hôte arrête d'héberger (la partie reste reprenable).
  const leave = () => session.close();

  return (
    <View style={s.root}>
      {state.code
        ? <GameScreen session={session} state={state} me={session.me} myName={myName} onLeave={leave} toast={toast} />
        : <HomeScreen initialCode={linkCode} name={name} onName={onName} busy={busy} resumeCode={resume} onCreate={create} onJoin={join} onResume={resumeHost} />}
      {!!msg && <View style={s.toast} pointerEvents="none"><Text style={s.toastText}>{msg}</Text></View>}
      {busy && <View style={s.busy} pointerEvents="none"><ActivityIndicator color={C.gold} /></View>}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  toast: { position: 'absolute', left: 20, right: 20, bottom: 40, backgroundColor: C.deep, borderColor: C.acc, borderWidth: 1.5, borderRadius: 12, padding: 12 },
  toastText: { color: C.ink, fontFamily: F.bold, fontSize: 15, textAlign: 'center' },
  busy: { position: 'absolute', top: 60, alignSelf: 'center' },
});
