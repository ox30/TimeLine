import { format } from 'date-fns';

/**
 * ------------------------------------------------------------------
 * Modele d'export
 * ------------------------------------------------------------------
 * Instantane serialisable de la timeline telle qu'elle est affichee
 * (filtres appliques, champs de resume choisis). Les deux exporteurs
 * -- PDF vectoriel et HTML autonome -- consomment cette meme structure,
 * ce qui garantit que les deux sorties disent exactement la meme chose.
 */

type RawEvent = {
  id?: number;
  importId: string;
  meldungNr: string;
  data: Record<string, any>;
  changes?: Record<string, { from: any; to: any }>;
};

export interface SourceItem {
  type: 'journal' | 'meldung';
  date: Date;
  event: RawEvent;
}

export interface SourceGroup {
  groupId: string;
  groupName: string;
  items: SourceItem[];
  journalFileMap: Map<string, number>;
  meldungFileMap: Map<string, number>;
}

export interface SnapshotField {
  key: string;
  value: string;
  /** Valeur precedente, si le champ a change par rapport a la version anterieure. */
  from?: string;
}

export interface SnapshotEvent {
  key: string;
  type: 'journal' | 'meldung';
  /** ISO 8601, pour retrouver un objet Date cote lecteur HTML. */
  iso: string;
  /** Deja formate en jj.MM.aaaa HH:mm, pour le PDF. */
  timestamp: string;
  title: string;
  personLabel?: string;
  personName?: string;
  /** Indice du fichier source, si le groupe en compte plusieurs. */
  fileIndex?: number;
  /** Temps ecoule depuis l'evenement precedent du meme groupe. */
  delta?: string;
  summary: SnapshotField[];
  details: SnapshotField[];
}

export interface SnapshotGroup {
  groupId: string;
  groupName: string;
  journalCount: number;
  meldungCount: number;
  duration: string;
  firstTimestamp: string;
  lastTimestamp: string;
  /** Legende des fichiers sources : indice -> nom de fichier. */
  journalFiles: { index: number; name: string }[];
  meldungFiles: { index: number; name: string }[];
  events: SnapshotEvent[];
}

export interface SnapshotFilters {
  types: string;
  search: string;
  period: string;
  sort: string;
  groups: string;
}

export interface Snapshot {
  title: string;
  generatedAt: string;
  filters: SnapshotFilters;
  totalEvents: number;
  totalJournal: number;
  totalMeldung: number;
  groups: SnapshotGroup[];
}

/** Champs techniques ajoutes a l'import : redondants dans un rapport. */
const INTERNAL_FIELDS = new Set(['groupName', 'fileName']);

function formatValue(value: any): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return format(value, 'dd.MM.yyyy HH:mm:ss');
  return String(value);
}

function hasContent(value: any): boolean {
  return value !== null && value !== undefined && String(value).trim() !== '';
}

export function formatDuration(start: Date, end: Date): string {
  const diffMs = end.getTime() - start.getTime();
  if (diffMs < 0) return 'N/A';

  const totalMinutes = Math.floor(diffMs / 60000);
  const totalHours = Math.floor(totalMinutes / 60);
  const totalDays = Math.floor(totalHours / 24);

  if (totalMinutes < 60) return `${totalMinutes}m`;
  if (totalHours < 24) {
    return `${String(totalHours).padStart(2, '0')}h:${String(totalMinutes % 60).padStart(2, '0')}m`;
  }
  if (totalDays < 365) {
    return `${String(totalDays).padStart(2, '0')}d:${String(totalHours % 24).padStart(2, '0')}h:${String(totalMinutes % 60).padStart(2, '0')}m`;
  }
  const years = Math.floor(totalDays / 365);
  return `${years}y:${String(totalDays % 365).padStart(3, '0')}d:${String(totalHours % 24).padStart(2, '0')}h:${String(totalMinutes % 60).padStart(2, '0')}m`;
}

function buildEvent(
  item: SourceItem,
  previous: SourceItem | undefined,
  summaryFields: string[],
  fileMap: Map<string, number>,
): SnapshotEvent {
  const isJournal = item.type === 'journal';
  const data = item.event.data;
  const changes = item.event.changes;

  const title = isJournal
    ? `Journal: ${data['Text'] || 'N/A'}`
    : `Meldung: ${data['ID'] || 'N/A'}`;

  const personLabel = isJournal ? 'Ersteller' : 'Bearbeiter';
  const personName = formatValue(data[personLabel]);

  // Resume : uniquement les champs configures, dans l'ordre configure.
  const summary: SnapshotField[] = summaryFields
    .filter(field => hasContent(data[field]))
    .map(field => ({ key: field, value: formatValue(data[field]) }));

  // Details : tous les champs porteurs de valeur, plus ceux qui ont change.
  const keys = changes
    ? new Set([...Object.keys(data), ...Object.keys(changes)])
    : new Set(Object.keys(data));

  const details: SnapshotField[] = Array.from(keys)
    .filter(key => !INTERNAL_FIELDS.has(key))
    .filter(key => hasContent(data[key]) || (changes && key in changes))
    .map(key => {
      const field: SnapshotField = { key, value: formatValue(data[key]) };
      if (changes && key in changes) {
        field.from = formatValue(changes[key].from);
      }
      return field;
    });

  const fileName = data.fileName;
  const fileIndex = fileName ? fileMap.get(fileName) : undefined;

  return {
    key: `${item.type}-${item.event.id}`,
    type: item.type,
    iso: item.date.toISOString(),
    timestamp: format(item.date, 'dd.MM.yyyy HH:mm'),
    title,
    personLabel: personName ? personLabel : undefined,
    personName: personName || undefined,
    fileIndex,
    delta: previous ? formatDuration(previous.date, item.date) : undefined,
    summary,
    details,
  };
}

export function buildSnapshot(
  groups: SourceGroup[],
  summaryConfig: { journal: string[]; meldung: string[] },
  filters: SnapshotFilters,
  title = 'Timeline',
): Snapshot {
  const snapshotGroups: SnapshotGroup[] = groups.map(group => {
    const events = group.items.map((item, index) =>
      buildEvent(
        item,
        index > 0 ? group.items[index - 1] : undefined,
        item.type === 'journal' ? summaryConfig.journal : summaryConfig.meldung,
        item.type === 'journal' ? group.journalFileMap : group.meldungFileMap,
      ),
    );

    const journalCount = group.items.filter(i => i.type === 'journal').length;
    const meldungCount = group.items.length - journalCount;

    const dates = group.items.map(i => i.date.getTime());
    const first = new Date(Math.min(...dates));
    const last = new Date(Math.max(...dates));

    const toLegend = (map: Map<string, number>) =>
      Array.from(map.entries())
        .map(([name, index]) => ({ index, name }))
        .sort((a, b) => a.index - b.index);

    return {
      groupId: group.groupId,
      groupName: group.groupName,
      journalCount,
      meldungCount,
      duration: group.items.length > 1 ? formatDuration(first, last) : 'N/A',
      firstTimestamp: group.items.length ? format(first, 'dd.MM.yyyy HH:mm') : '',
      lastTimestamp: group.items.length ? format(last, 'dd.MM.yyyy HH:mm') : '',
      journalFiles: toLegend(group.journalFileMap),
      meldungFiles: toLegend(group.meldungFileMap),
      events,
    };
  });

  const totalJournal = snapshotGroups.reduce((sum, g) => sum + g.journalCount, 0);
  const totalMeldung = snapshotGroups.reduce((sum, g) => sum + g.meldungCount, 0);

  return {
    title,
    generatedAt: format(new Date(), 'dd.MM.yyyy HH:mm'),
    filters,
    totalEvents: totalJournal + totalMeldung,
    totalJournal,
    totalMeldung,
    groups: snapshotGroups,
  };
}

/** Nom de fichier horodate, sans caracteres problematiques. */
export function exportFileName(extension: string): string {
  const stamp = format(new Date(), 'yyyy-MM-dd-HHmm');
  return `timeline-${stamp}.${extension}`;
}
