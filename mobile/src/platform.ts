/**
 * Ce qui diffère entre le navigateur et l'appli native : confirmation, partage,
 * lien de partie (#CODE dans l'adresse, comme l'ancien site) et écran allumé.
 */
import { useEffect } from 'react';
import { Alert, AppState, Platform, Share } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

export const isWeb = Platform.OS === 'web';
export const WEB_URL = 'https://benoitleveque.github.io/card-game/';

/** Demande confirmation. Alert.alert ne fait rien sur le web : on y utilise window.confirm. */
export function confirm(title: string, message: string, okLabel: string, onOk: () => void) {
  if (isWeb) {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [{ text: 'Annuler', style: 'cancel' }, { text: okLabel, style: 'destructive', onPress: onOk }]);
}

/** Adresse de la partie : celle de la page sur le web, celle du site sinon. */
export function gameUrl(code: string) {
  const base = isWeb ? window.location.origin + window.location.pathname : WEB_URL;
  return base + '#' + code;
}

/**
 * Partage l'invitation. Sur téléphone : feuille de partage du système.
 * Sur ordinateur (pas de navigator.share) : lien copié dans le presse-papiers.
 */
export async function shareInvite(code: string, toast: (m: string) => void) {
  const url = gameUrl(code);
  const message = `On joue à Douze ? Rejoins ma partie : ${url}\n(code ${code})`;
  if (!isWeb) { await Share.share({ message }).catch(() => {}); return; }
  const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string; url?: string }) => Promise<void> };
  if (nav.share) {
    try { await nav.share({ title: 'Douze', text: `On joue à Douze ? Code de la partie : ${code}`, url }); return; }
    catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast('Lien copié : ' + url); }
  catch { toast('Envoie ce lien : ' + url); }
}

/** Code de partie présent dans l'adresse (#ABCD), sur le web uniquement. */
export function codeFromUrl(): string | null {
  if (!isWeb) return null;
  const h = window.location.hash.slice(1).toUpperCase();
  return /^[A-Z]{4}$/.test(h) ? h : null;
}

/** Met le code de la partie en cours dans l'adresse (ou l'enlève), pour pouvoir recharger ou copier le lien. */
export function setUrlCode(code: string | null) {
  if (!isWeb) return;
  try { window.history.replaceState(null, '', window.location.pathname + window.location.search + (code ? '#' + code : '')); } catch { /* rien */ }
}

/**
 * Garde l'écran allumé tant que le composant est affiché. Sur le web, le navigateur
 * relâche ce verrou quand l'onglet est masqué : on le reprend au retour.
 */
export function useStayAwake() {
  useEffect(() => {
    const tag = 'douze-partie';
    const on = () => { activateKeepAwakeAsync(tag).catch(() => {}); };
    on();
    const sub = AppState.addEventListener('change', st => { if (st === 'active') on(); });
    return () => {
      sub.remove();
      deactivateKeepAwake(tag).catch(() => {});
    };
  }, []);
}
