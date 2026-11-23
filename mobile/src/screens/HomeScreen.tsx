import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { C, F } from '../ui/theme';
import { isWeb } from '../platform';

type Props = {
  initialCode?: string | null;
  name: string;
  onName: (n: string) => void;
  busy: boolean;
  resumeCode: string | null;
  onCreate: () => void;
  onJoin: (code: string) => void;
  onResume: () => void;
};

const RULES = [
  'Chaque joueur a 12 cartes face cachée (3 lignes × 4 colonnes) et en retourne 2 pour commencer. Le plus gros total commence.',
  'À ton tour : pioche une carte ou prends celle de la défausse, puis échange-la avec une carte de ta grille. Une carte piochée peut aussi être jetée : tu retournes alors une carte cachée.',
  'Trois cartes identiques visibles dans une colonne : la colonne disparaît.',
  'Dès qu’un joueur a toutes ses cartes visibles, chacun des autres joue un dernier tour.',
  'Si celui qui a fini n’a pas strictement le plus petit score (et un score positif), ses points sont doublés.',
  'La partie s’arrête quand quelqu’un atteint 100 points : le plus petit total gagne.',
];

export function HomeScreen({ initialCode, name, onName, busy, resumeCode, onCreate, onJoin, onResume }: Props) {
  const [code, setCode] = useState(initialCode ?? '');
  const [rules, setRules] = useState(false);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const fanW = Math.min(110, width * 0.22);
  const ready = name.trim().length > 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.page, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
        <View style={[s.fan, { height: fanW * 1.9 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {[-2, 0, 4, 7, 12].map((v, i) => (
            <View key={v} style={{ position: 'absolute', bottom: 8, left: '50%', marginLeft: -fanW / 2, transform: [{ translateY: fanW * 0.5 }, { rotate: `${(i - 2) * 14}deg` }, { translateY: -fanW * 0.5 }] }}>
              <Card cell={{ v, up: true, gone: false }} width={fanW} />
            </View>
          ))}
        </View>
        <Text style={s.h1}>Douze</Text>
        <Text style={s.lead}>Le jeu de cartes où l’on vise le plus petit score. Crée une table, partage le lien, et jouez chacun sur votre téléphone.</Text>

        <View style={s.panel}>
          <Text style={s.label}>Ton pseudo</Text>
          <TextInput value={name} onChangeText={t => onName(t.slice(0, 20))} placeholder="Ex. Benoît" placeholderTextColor={C.mute} style={s.input} autoCorrect={false} returnKeyType="done" />
          <Button title="Créer une partie" onPress={onCreate} disabled={busy || !ready} style={{ marginTop: 12 }} />
          <View style={s.row}>
            <TextInput
              value={code}
              onChangeText={t => setCode(t.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))}
              placeholder="CODE"
              placeholderTextColor={C.mute}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={4}
              style={[s.input, s.code]}
              onSubmitEditing={() => code.length === 4 && ready && onJoin(code)}
              returnKeyType="go"
            />
            <Button title="Rejoindre" kind="ghost" onPress={() => onJoin(code)} disabled={busy || code.length !== 4 || !ready} />
          </View>
          {resumeCode && (
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={[s.note, { flex: 1 }]}>Tu hébergeais la partie {resumeCode}.</Text>
              <Button title={`Reprendre ${resumeCode}`} kind="ghost" small onPress={onResume} disabled={busy} />
            </View>
          )}
          <Text style={[s.note, { marginTop: 12 }]}>Celui qui crée la partie l’héberge : il doit garder {isWeb ? 'cette page ouverte' : 'l’appli ouverte'} au premier plan jusqu’à la fin.</Text>
        </View>

        <Pressable onPress={() => setRules(r => !r)} accessibilityRole="button" style={s.rulesHead}>
          <Text style={s.rulesTitle}>{rules ? '▾' : '▸'} Les règles en bref</Text>
        </Pressable>
        {rules && RULES.map((r, i) => <Text key={i} style={s.rule}>• {r}</Text>)}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { paddingHorizontal: 20, maxWidth: 560, width: '100%', alignSelf: 'center' },
  fan: { width: '100%', marginBottom: 4 },
  h1: { fontFamily: F.title, fontSize: 64, color: C.ink, lineHeight: 68 },
  lead: { fontFamily: F.body, fontSize: 16, lineHeight: 23, color: C.mute, marginTop: 6, marginBottom: 18 },
  panel: { backgroundColor: 'rgba(29,14,36,.7)', borderWidth: 1.5, borderColor: C.line, borderRadius: 16, padding: 16 },
  label: { fontFamily: F.bold, fontSize: 14, color: C.mute, marginBottom: 6 },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.deep, color: C.ink, paddingHorizontal: 14, fontSize: 17, fontFamily: F.bold },
  code: { flex: 1, letterSpacing: 4, fontFamily: F.title },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 12 },
  note: { fontFamily: F.body, fontSize: 14, color: C.mute, lineHeight: 20 },
  rulesHead: { minHeight: 44, justifyContent: 'center', marginTop: 16 },
  rulesTitle: { fontFamily: F.black, fontSize: 16, color: C.ink },
  rule: { fontFamily: F.body, fontSize: 15, lineHeight: 22, color: C.mute, marginBottom: 6 },
});
