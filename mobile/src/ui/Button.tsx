import React from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { C, F } from './theme';

type Kind = 'primary' | 'ghost' | 'dark' | 'outlineDark';

export function Button({ title, onPress, kind = 'primary', small, disabled, style }: {
  title: string; onPress: () => void; kind?: Kind; small?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const k = kinds[kind];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      hitSlop={small ? 6 : 0}
      style={({ pressed }) => [s.base, small && s.small, k.box, disabled && { opacity: 0.45 }, pressed && { opacity: 0.75 }, style]}
    >
      <Text style={[s.text, small && { fontSize: 14 }, { color: k.color }]} numberOfLines={1}>{title}</Text>
    </Pressable>
  );
}

const kinds: Record<Kind, { box: ViewStyle; color: string }> = {
  primary: { box: { backgroundColor: C.acc }, color: '#2a0d05' },
  ghost: { box: { borderWidth: 1.5, borderColor: C.line }, color: C.ink },
  dark: { box: { backgroundColor: '#2a1533' }, color: '#fff' },
  outlineDark: { box: { borderWidth: 2, borderColor: '#2a1533' }, color: '#2a1533' },
};

const s = StyleSheet.create({
  base: { minHeight: 46, paddingHorizontal: 18, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  small: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10 },
  text: { fontFamily: F.black, fontSize: 16 },
});
