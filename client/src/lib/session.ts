import { db } from './db';

/**
 * ------------------------------------------------------------------
 * Session ephemere
 * ------------------------------------------------------------------
 *
 * Sur la plateforme d'origine, chaque acces repartait d'une base vide.
 * Sur GitHub Pages le domaine est fixe, donc IndexedDB PERSISTE d'une
 * visite a l'autre. Ce module retablit le comportement attendu :
 * "j'ouvre, j'importe, je lis, je ferme -> plus rien la prochaine fois".
 *
 * Mecanisme : un marqueur dans sessionStorage, qui est
 *   - conserve lors d'un F5 dans le meme onglet   -> pas de purge
 *   - efface a la fermeture de l'onglet/navigateur -> purge au retour
 *
 * Pour desactiver et revenir a des donnees persistantes :
 * passer EPHEMERAL_SESSION a false.
 */
export const EPHEMERAL_SESSION = true;

/** Purger aussi les presets de resume (false = les presets survivent). */
const PURGE_PRESETS = false;

const SESSION_MARKER = 'timeline-session-active';

/** Cles d'etat de vue, regenerees a chaque session. */
const VIEW_STATE_KEYS = [
  'timeline-filterType',
  'timeline-globalSearchTerm',
  'timeline-dateRange',
  'timeline-startTime',
  'timeline-endTime',
  'timeline-sortOrder',
  'timeline-expandedItems',
  'timeline-expandedGroups',
  'timeline-summaryConfig',
  'timeline-selectedImportGroups',
  'timeline-density',
];

/** Efface toutes les donnees importees + l'etat de vue. */
export async function purgeAllData(): Promise<void> {
  try {
    await db.journal.clear();
    await db.meldung.clear();
  } catch (error) {
    console.error('Purge IndexedDB impossible :', error);
  }

  for (const key of VIEW_STATE_KEYS) {
    localStorage.removeItem(key);
  }

  if (PURGE_PRESETS) {
    localStorage.removeItem('summary-presets');
  }
}

/**
 * A appeler une seule fois au demarrage, avant le rendu.
 * Ne purge que si une nouvelle session de navigation commence.
 */
export async function initSession(): Promise<void> {
  if (!EPHEMERAL_SESSION) return;

  let isNewSession = true;
  try {
    isNewSession = sessionStorage.getItem(SESSION_MARKER) === null;
  } catch {
    // Mode restreint / stockage bloque : on ne purge pas a l'aveugle.
    return;
  }

  if (isNewSession) {
    await purgeAllData();
    console.info('Nouvelle session : donnees precedentes effacees.');
  }

  try {
    sessionStorage.setItem(SESSION_MARKER, String(Date.now()));
  } catch {
    /* ignore */
  }
}
