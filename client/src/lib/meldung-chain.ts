import type { MeldungEvent } from '@/lib/db';

/**
 * ------------------------------------------------------------------
 * Chaine de versions d'une Meldung
 * ------------------------------------------------------------------
 *
 * Une Meldung est exportee en plusieurs lignes, une par version. Le champ
 * ID porte la forme <meldung>.<version> : 640391.0, 640391.1, ... 640391.49.
 * C'est cet ID qui definit l'ordre, et lui seul :
 *
 *  - Anderungsdatum ne suffit pas. Deux versions successives peuvent
 *    partager la meme minute, et le tri se resout alors selon l'ordre du
 *    fichier Excel, qui n'a aucune raison d'etre chronologique.
 *
 *  - "Nr." ne convient pas comme cle de regroupement. Ce champ lie la
 *    Meldung a l'entree de journal correspondante, et reste vide tant que
 *    le journal n'existe pas -- ce qui est le cas courant, la Meldung
 *    etant generalement creee en premier.
 */

export type MeldungEventWithChanges = MeldungEvent & {
  changes?: Record<string, { from: any; to: any }>;
};

interface ParsedId {
  base: string;
  version: number;
}

export function parseMeldungId(event: MeldungEvent): ParsedId | null {
  const id = String(event.data['ID'] ?? '').trim();
  const dot = id.lastIndexOf('.');
  if (dot === -1) return null;
  const version = Number(id.slice(dot + 1));
  if (!Number.isFinite(version)) return null;
  return { base: id.slice(0, dot), version };
}

/** Cle de chaine : l'ID si exploitable, sinon repli sur Nr. pour ne rien perdre. */
export function chainKey(event: MeldungEvent): string {
  const parsed = parseMeldungId(event);
  const base = parsed ? parsed.base : event.meldungNr.split('.')[0];
  return `${event.importId}__${base}`;
}

function compareVersions(a: MeldungEvent, b: MeldungEvent): number {
  const versionA = parseMeldungId(a)?.version;
  const versionB = parseMeldungId(b)?.version;
  if (versionA !== undefined && versionB !== undefined && versionA !== versionB) {
    return versionA - versionB;
  }
  return new Date(a.aenderungsDatum).getTime() - new Date(b.aenderungsDatum).getTime();
}

function diff(current: MeldungEvent, previous: MeldungEvent) {
  const changes: Record<string, { from: any; to: any }> = {};
  const keys = new Set([...Object.keys(current.data), ...Object.keys(previous.data)]);
  for (const key of keys) {
    const to = current.data[key];
    const from = previous.data[key];
    if (String(to ?? '') !== String(from ?? '')) {
      changes[key] = { from, to };
    }
  }
  return changes;
}

/**
 * Regroupe les Meldung par identifiant de base, les ordonne par version,
 * et attache a chacune l'ecart avec la version qui la precede.
 */
export function buildVersionChains(events: MeldungEvent[]): MeldungEventWithChanges[] {
  const chains = new Map<string, MeldungEvent[]>();
  for (const event of events) {
    const key = chainKey(event);
    const chain = chains.get(key);
    if (chain) chain.push(event);
    else chains.set(key, [event]);
  }

  const result: MeldungEventWithChanges[] = [];
  for (const chain of chains.values()) {
    const ordered = [...chain].sort(compareVersions);
    ordered.forEach((event, index) => {
      const previous = index > 0 ? ordered[index - 1] : null;
      // La version initiale n'a rien a quoi se comparer.
      const isInitial = parseMeldungId(event)?.version === 0;
      result.push({
        ...event,
        changes: previous && !isInitial ? diff(event, previous) : {},
      });
    });
  }
  return result;
}
