import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Cell } from '../game/rules';
import { C, F, cardColors } from './theme';

type Props = {
  /** null = emplacement vide ; undefined avec back = dos de carte */
  cell: Cell | null;
  width: number;
  hot?: boolean;
  onPress?: () => void;
  label?: string;
};

/** Halo doré qui pulse sur les cartes jouables. Une seule animation partagée par toute l'app. */
const pulse = new Animated.Value(0);
let pulsing = false;
function usePulse() {
  useEffect(() => {
    if (pulsing) return;
    pulsing = true;
    Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
    ])).start();
  }, []);
  return pulse;
}

export function Card({ cell, width, hot, onPress, label }: Props) {
  const p = usePulse();
  const h = Math.round(width * 1.4);
  const r = Math.max(3, width * 0.12);
  const small = width < 34;
  const border = small ? 1 : Math.max(2, width * 0.04);
  let body: React.ReactNode;

  if (!cell) {
    body = <View style={[s.fill, { borderRadius: r, backgroundColor: 'rgba(0,0,0,.25)', borderWidth: 1.5, borderColor: C.line }]} />;
  } else if (cell.gone) {
    body = <View style={[s.fill, { borderRadius: r, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line }]} />;
  } else if (!cell.up) {
    body = (
      <View style={[s.fill, s.center, { borderRadius: r, backgroundColor: C.acc, borderWidth: border, borderColor: '#ffe2d6', overflow: 'hidden' }]}>
        {!small && <Stripes width={width} height={h} />}
        {!small && <View style={{ width: width * 0.42, height: width * 0.42, borderRadius: width, backgroundColor: C.cream, borderWidth: Math.max(2, width * 0.05), borderColor: C.acc }} />}
      </View>
    );
  } else {
    const { bg, fg } = cardColors(cell.v);
    body = (
      <View style={[s.fill, s.center, { borderRadius: r, backgroundColor: bg, borderWidth: border, borderColor: 'rgba(255,255,255,.85)' }]}>
        <Text allowFontScaling={false} style={{ fontFamily: F.title, fontSize: width * 0.44, color: fg, includeFontPadding: false }}>{cell.v}</Text>
      </View>
    );
  }

  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label ?? (cell && cell.up && !cell.gone ? `Carte ${cell.v}` : 'Carte cachée')}
      style={({ pressed }) => [{ width, height: h, transform: [{ translateY: pressed && onPress ? -3 : 0 }] }]}
    >
      <View style={[s.shadow, { borderRadius: r, width, height: h }]}>{body}</View>
      {hot && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { margin: -4, borderRadius: r + 4, borderWidth: 3, borderColor: C.gold, opacity: p.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }]} />
      )}
    </Pressable>
  );
}

function Stripes({ width, height }: { width: number; height: number }) {
  const n = Math.ceil((width + height) / 14);
  return (
    <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: '45deg' }, { scale: 1.6 }] }]}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: i * 14 - height / 2, top: -height, width: 7, height: height * 3, backgroundColor: C.accLight }} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  shadow: { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 0, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
});
