export const C = {
  bg: '#2a1533',
  felt: '#3a1e47',
  felt2: '#4a2a58',
  deep: '#1d0e24',
  ink: '#fbf2ff',
  mute: '#cdb6d8',
  line: '#5d3a6e',
  acc: '#ff6b4a',
  accLight: '#ff8c70',
  cream: '#fff3ec',
  gold: '#ffd35c',
};

export const F = {
  title: 'Fredoka_700Bold',
  titleMid: 'Fredoka_500Medium',
  body: 'Nunito_400Regular',
  bold: 'Nunito_700Bold',
  black: 'Nunito_800ExtraBold',
};

/** Couleur d'une carte selon sa valeur, et couleur du chiffre. */
export function cardColors(v: number): { bg: string; fg: string } {
  if (v < 0) return { bg: '#3d46c9', fg: '#fff' };
  if (v === 0) return { bg: '#47b9ea', fg: '#fff' };
  if (v <= 4) return { bg: '#45b25a', fg: '#fff' };
  if (v <= 8) return { bg: '#f2c531', fg: '#4a3300' };
  return { bg: '#e5403a', fg: '#fff' };
}
