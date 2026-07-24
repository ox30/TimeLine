import { jsPDF } from 'jspdf';
import type { Snapshot, SnapshotEvent, SnapshotField, SnapshotGroup } from './snapshot';
import { exportFileName } from './snapshot';

/**
 * ------------------------------------------------------------------
 * Export PDF vectoriel
 * ------------------------------------------------------------------
 * Ecrit le PDF avec les primitives texte de jsPDF plutot qu'en
 * rasterisant le DOM. Consequences : texte selectionnable et
 * recherchable, coupures de page nettes, fichier ~50x plus leger,
 * rendu identique quel que soit le navigateur.
 */

const PAGE = { width: 210, height: 297, margin: 14 };
const CONTENT_WIDTH = PAGE.width - 2 * PAGE.margin;

/** Colonne de gauche reservee aux horodatages. */
const TIME_COLUMN = 24;
/** Position du rail vertical. */
const RAIL_X = PAGE.margin + TIME_COLUMN + 4;
const BODY_X = RAIL_X + 5;
const BODY_WIDTH = PAGE.width - PAGE.margin - BODY_X;
/** Largeur de la colonne des noms de champs dans les details. */
const KEY_WIDTH = 38;

const INK: [number, number, number] = [24, 26, 31];
const MUTED: [number, number, number] = [110, 118, 128];
const RULE: [number, number, number] = [214, 219, 224];
const JOURNAL: [number, number, number] = [37, 99, 168];
const MELDUNG: [number, number, number] = [180, 83, 9];
const CHANGED_BG: [number, number, number] = [254, 243, 199];

/**
 * Les polices standard du PDF utilisent l'encodage WinAnsi. Tout caractere
 * hors de ce jeu ressort en garbage : on le remplace avant tracage.
 */
const SUBSTITUTIONS: Record<string, string> = {
  '\u2192': '\u2013', '\u2190': '\u2013', '\u2194': '\u2013',
  '\u21d2': '=>', '\u2713': 'v', '\u2717': 'x', '\u00a0': ' ',
};
const WINANSI_EXTRAS = '\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178';

function sanitize(text: string): string {
  return String(text ?? '')
    .replace(/[\u2192\u2190\u2194\u21d2\u2713\u2717\u00a0]/g, c => SUBSTITUTIONS[c])
    .replace(new RegExp(`[^\\x00-\\xff${WINANSI_EXTRAS}]`, 'g'), '?');
}

/** Hauteur de ligne en mm pour une taille de police en points. */
function lineHeight(size: number): number {
  return size * 0.3528 * 1.25;
}

class PdfWriter {
  doc: jsPDF;
  y: number;
  /** Groupe en cours, rappele en tete des pages de continuation. */
  private continuation: string | null = null;

  constructor(private snapshot: Snapshot) {
    this.doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    this.doc.setProperties({
      title: snapshot.title,
      subject: `Timeline — ${snapshot.totalEvents} evenements`,
      creator: 'Offline Timeline',
    });
    this.y = PAGE.margin;
  }

  private wrap(text: string, width: number, size: number, bold = false): string[] {
    this.doc.setFont('helvetica', bold ? 'bold' : 'normal');
    this.doc.setFontSize(size);
    return this.doc.splitTextToSize(sanitize(text), width);
  }

  private write(
    lines: string[],
    x: number,
    size: number,
    color: [number, number, number],
    bold = false,
  ): void {
    this.doc.setFont('helvetica', bold ? 'bold' : 'normal');
    this.doc.setFontSize(size);
    this.doc.setTextColor(...color);
    const lh = lineHeight(size);
    for (const line of lines) {
      this.y += lh;
      this.doc.text(line, x, this.y);
    }
  }

  /** Ajoute une page si le bloc a venir ne tient pas dans la hauteur restante. */
  private ensureSpace(height: number): boolean {
    if (this.y + height <= PAGE.height - PAGE.margin - 8) return false;
    this.doc.addPage();
    this.y = PAGE.margin;

    // Un groupe peut s'etendre sur dix pages : sans rappel, le lecteur
    // perd le contexte des la deuxieme.
    if (this.continuation) {
      const [label] = this.wrap(`${this.continuation} (suite)`, CONTENT_WIDTH, 8, true);
      this.write([label], PAGE.margin, 8, MUTED, true);
      this.y += 1.5;
      this.rule();
      this.y += 3;
    }
    return true;
  }

  private rule(): void {
    this.doc.setDrawColor(...RULE);
    this.doc.setLineWidth(0.2);
    this.doc.line(PAGE.margin, this.y, PAGE.width - PAGE.margin, this.y);
  }

  // ---------------------------------------------------------------- en-tete

  private drawDocumentHeader(): void {
    const s = this.snapshot;

    this.write([s.title], PAGE.margin, 20, INK, true);
    this.y += 1;

    this.write(
      [`${s.totalEvents} evenements — ${s.totalJournal} Journal, ${s.totalMeldung} Meldung — ${s.groups.length} groupe(s)`],
      PAGE.margin,
      9,
      MUTED,
    );
    this.write([`Genere le ${s.generatedAt}`], PAGE.margin, 9, MUTED);

    this.y += 3;
    this.rule();
    this.y += 2;

    // Filtres actifs : indispensable pour qu'un lecteur sache ce qu'il ne voit pas.
    this.write(['FILTRES APPLIQUES'], PAGE.margin, 7.5, MUTED, true);
    this.y += 0.5;

    const rows: [string, string][] = [
      ['Types', s.filters.types],
      ['Recherche', s.filters.search],
      ['Periode', s.filters.period],
      ['Tri', s.filters.sort],
      ['Groupes', s.filters.groups],
    ];

    for (const [label, value] of rows) {
      const before = this.y;
      this.write([label], PAGE.margin, 8, MUTED);
      this.y = before;
      const lines = this.wrap(value, CONTENT_WIDTH - 28, 8);
      this.write(lines, PAGE.margin + 28, 8, INK);
    }

    this.y += 3;
    this.rule();
    this.y += 4;
  }

  // ---------------------------------------------------------------- groupes

  private drawGroupHeader(group: SnapshotGroup): void {
    this.continuation = null;
    const titleLines = this.wrap(group.groupName, CONTENT_WIDTH, 13, true);
    this.ensureSpace(lineHeight(13) * titleLines.length + 18);

    this.doc.setFillColor(246, 247, 248);
    this.doc.rect(PAGE.margin, this.y, CONTENT_WIDTH, 0.8, 'F');
    this.y += 3;

    this.write(titleLines, PAGE.margin, 13, INK, true);
    this.y += 0.5;

    const meta = [
      `Journal ${group.journalCount}`,
      `Meldung ${group.meldungCount}`,
      `Duree ${group.duration}`,
      `${group.firstTimestamp} \u2013 ${group.lastTimestamp}`,
    ].join('   ·   ');
    this.write([meta], PAGE.margin, 8, MUTED);

    const legend: string[] = [];
    for (const file of group.journalFiles) legend.push(`J${file.index} = ${file.name}`);
    for (const file of group.meldungFiles) legend.push(`M${file.index} = ${file.name}`);
    if (legend.length > 0) {
      const lines = this.wrap(`Fichiers : ${legend.join('   ')}`, CONTENT_WIDTH, 7, false);
      this.write(lines, PAGE.margin, 7, MUTED);
    }

    this.y += 3;
    this.continuation = group.groupName;
  }

  // ------------------------------------------------------------ evenements

  /** Hauteur du bloc, calculee avant tracage pour decider de la coupure. */
  private measureEvent(event: SnapshotEvent): number {
    let height = 0;
    height += lineHeight(9.5) * this.wrap(event.title, BODY_WIDTH, 9.5, true).length;

    if (event.personName) height += lineHeight(8);

    for (const field of event.summary) {
      this.doc.setFont('helvetica', 'bold');
      this.doc.setFontSize(8);
      const keyWidth = this.doc.getTextWidth(sanitize(`${field.key}: `));
      height += lineHeight(8) * this.wrap(field.value, BODY_WIDTH - keyWidth, 8).length;
    }

    if (event.details.length > 0) {
      height += 3;
      for (const field of event.details) {
        height += this.measureDetailRow(field);
      }
      height += 2;
    }

    return height + 5;
  }

  private measureDetailRow(field: SnapshotField): number {
    const valueWidth = BODY_WIDTH - KEY_WIDTH - 2;
    const keyLines = this.wrap(field.key, KEY_WIDTH - 2, 7).length;
    let valueLines = this.wrap(field.value || '—', valueWidth, 7.5).length;
    if (field.from !== undefined) {
      valueLines += this.wrap(field.from || '—', valueWidth, 7.5).length;
    }
    return Math.max(keyLines * lineHeight(7), valueLines * lineHeight(7.5)) + 1.4;
  }

  private drawEvent(event: SnapshotEvent, isLast: boolean): void {
    const height = this.measureEvent(event);
    const broke = this.ensureSpace(height);
    const top = this.y;

    const accent = event.type === 'journal' ? JOURNAL : MELDUNG;

    // Colonne horodatage.
    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(8);
    this.doc.setTextColor(...INK);
    this.doc.text(sanitize(event.timestamp.split(' ')[1]), PAGE.margin, top + 3.4);

    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(6.5);
    this.doc.setTextColor(...MUTED);
    this.doc.text(sanitize(event.timestamp.split(' ')[0]), PAGE.margin, top + 6.6);

    if (event.delta && !broke) {
      this.doc.setFontSize(6);
      this.doc.text(`+${event.delta}`, PAGE.margin, top + 9.8);
    }

    // Rail vertical + pastille de type.
    if (!isLast) {
      this.doc.setDrawColor(...RULE);
      this.doc.setLineWidth(0.3);
      this.doc.line(RAIL_X, top + 4, RAIL_X, top + height);
    }
    this.doc.setFillColor(...accent);
    this.doc.circle(RAIL_X, top + 2.6, 1.5, 'F');

    // Corps.
    this.y = top;
    const titleLines = this.wrap(event.title, BODY_WIDTH, 9.5, true);
    this.write(titleLines, BODY_X, 9.5, INK, true);

    if (event.personName) {
      this.write([`${event.personLabel}: ${event.personName}`], BODY_X, 8, MUTED);
    }

    for (const field of event.summary) {
      const keyText = `${field.key}: `;
      this.doc.setFont('helvetica', 'bold');
      this.doc.setFontSize(8);
      const keyWidth = this.doc.getTextWidth(sanitize(keyText));

      const lines = this.wrap(field.value, BODY_WIDTH - keyWidth, 8);
      const before = this.y;

      // Nom du champ une seule fois, puis valeur en indentation suspendue.
      this.doc.setFont('helvetica', 'bold');
      this.doc.setFontSize(8);
      this.doc.setTextColor(...MUTED);
      this.doc.text(sanitize(keyText), BODY_X, before + lineHeight(8));

      this.write(lines, BODY_X + keyWidth, 8, INK);
    }

    if (event.details.length > 0) {
      this.y += 3;
      for (const field of event.details) {
        this.drawDetailRow(field);
      }
      this.y += 2;
    }

    // Marqueur du fichier source, aligne a droite.
    if (event.fileIndex) {
      const badge = `${event.type === 'journal' ? 'J' : 'M'}${event.fileIndex}`;
      this.doc.setFont('helvetica', 'bold');
      this.doc.setFontSize(6);
      this.doc.setTextColor(...accent);
      this.doc.text(badge, PAGE.width - PAGE.margin, top + 3.4, { align: 'right' });
    }

    this.y = Math.max(this.y, top + height);
  }

  private drawDetailRow(field: SnapshotField): void {
    const rowHeight = this.measureDetailRow(field);
    if (this.ensureSpace(rowHeight)) {
      // Rien a reporter : la ligne redemarre proprement en haut de page.
    }
    const top = this.y;
    const valueWidth = BODY_WIDTH - KEY_WIDTH - 2;

    if (field.from !== undefined) {
      this.doc.setFillColor(...CHANGED_BG);
      this.doc.rect(BODY_X - 1.5, top + 0.6, BODY_WIDTH + 3, rowHeight - 0.6, 'F');
    }

    const keyLines = this.wrap(field.key, KEY_WIDTH - 2, 7);
    this.write(keyLines, BODY_X, 7, MUTED);
    const afterKey = this.y;

    this.y = top;
    if (field.from !== undefined) {
      const fromLines = this.wrap(field.from || '—', valueWidth, 7.5);
      const startY = this.y;
      this.write(fromLines, BODY_X + KEY_WIDTH, 7.5, MUTED);
      // Barre de rature sur l'ancienne valeur.
      this.doc.setDrawColor(...MUTED);
      this.doc.setLineWidth(0.15);
      fromLines.forEach((line, index) => {
        const lineY = startY + lineHeight(7.5) * (index + 1) - 0.9;
        this.doc.line(
          BODY_X + KEY_WIDTH,
          lineY,
          BODY_X + KEY_WIDTH + this.doc.getTextWidth(line),
          lineY,
        );
      });
    }

    const valueLines = this.wrap(field.value || '—', valueWidth, 7.5);
    this.write(valueLines, BODY_X + KEY_WIDTH, 7.5, INK);

    this.y = Math.max(this.y, afterKey, top + rowHeight);
  }

  // ---------------------------------------------------------------- footer

  private drawFooters(): void {
    const total = this.doc.getNumberOfPages();
    for (let page = 1; page <= total; page++) {
      this.doc.setPage(page);
      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(7);
      this.doc.setTextColor(...MUTED);
      this.doc.setDrawColor(...RULE);
      this.doc.setLineWidth(0.2);

      const y = PAGE.height - PAGE.margin + 2;
      this.doc.line(PAGE.margin, y - 3, PAGE.width - PAGE.margin, y - 3);
      this.doc.text(sanitize(`${this.snapshot.title} \u2014 ${this.snapshot.generatedAt}`), PAGE.margin, y);
      this.doc.text(`${page} / ${total}`, PAGE.width - PAGE.margin, y, { align: 'right' });
    }
  }

  build(): jsPDF {
    this.drawDocumentHeader();

    this.snapshot.groups.forEach((group, groupIndex) => {
      if (groupIndex > 0) this.y += 4;
      this.drawGroupHeader(group);
      group.events.forEach((event, index) => {
        this.drawEvent(event, index === group.events.length - 1);
      });
    });

    this.continuation = null;
    this.drawFooters();
    return this.doc;
  }
}

/**
 * Quels details imprimer :
 *  - all      : tous les champs de chaque evenement
 *  - expanded : uniquement les evenements deplies a l'ecran
 *  - none     : aucun, seuls titre et champs de resume
 */
export type DetailMode = 'all' | 'expanded' | 'none';

export interface PdfOptions {
  detailMode?: DetailMode;
  /** Cles des evenements deplies, requises pour le mode 'expanded'. */
  expandedKeys?: Set<string>;
}

/** Applique le mode retenu en amont, pour que mesure et tracage restent coherents. */
function applyDetailMode(snapshot: Snapshot, options: PdfOptions): Snapshot {
  const mode = options.detailMode ?? 'all';
  if (mode === 'all') return snapshot;

  const keep = (key: string) =>
    mode === 'expanded' && (options.expandedKeys?.has(key) ?? false);

  return {
    ...snapshot,
    groups: snapshot.groups.map(group => ({
      ...group,
      events: group.events.map(event =>
        keep(event.key) ? event : { ...event, details: [] },
      ),
    })),
  };
}

/** Fonction pure : construit le document, sans effet de bord. Testable hors navigateur. */
export function createPdf(snapshot: Snapshot, options: PdfOptions = {}): jsPDF {
  return new PdfWriter(applyDetailMode(snapshot, options)).build();
}

export function exportPdf(snapshot: Snapshot, options: PdfOptions = {}): void {
  createPdf(snapshot, options).save(exportFileName('pdf'));
}
