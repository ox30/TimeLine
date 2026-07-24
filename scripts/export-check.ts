import { buildSnapshot, type SourceGroup } from '../client/src/lib/export/snapshot';
import { createPdf } from '../client/src/lib/export/pdf';
import { renderStandaloneHtml } from '../client/src/lib/export/html';
import { writeFileSync } from 'fs';

// Jeu d'essai proche des exports reels : colonnes allemandes, umlauts,
// valeurs longues, versions successives d'une meme Meldung.
const d = (s: string) => new Date(s);

const meldungBase = {
  Strasse: 'A2',
  Richtung: 'Basel — Luzern',
  Abschnitt: 'Verzweigung Wiggertal — Anschluss Sursee',
  Ereignis: 'Unfall mit Sachschaden, Überholspur blockiert',
  Bearbeiter: 'M. Küng',
  Massnahme: 'Wechseltextanzeige gesetzt, Spursignalisation aktiviert',
};

const group: SourceGroup = {
  groupId: 'g1',
  groupName: 'A2 Sursee — Unfall 14.03',
  journalFileMap: new Map([['journal_a2.xlsx', 1], ['journal_nacht.xlsx', 2]]),
  meldungFileMap: new Map([['meldung_export.xlsx', 1]]),
  items: [
    {
      type: 'meldung',
      date: d('2026-03-14T06:12:00'),
      event: {
        id: 1, importId: 'g1', meldungNr: '4471',
        data: { ...meldungBase, ID: '4471.0', 'Nr.': '4471', Status: 'offen', fileName: 'meldung_export.xlsx', groupName: 'A2 Sursee' },
        changes: {},
      },
    },
    {
      type: 'journal',
      date: d('2026-03-14T06:18:00'),
      event: {
        id: 2, importId: 'g1', meldungNr: '4471',
        data: {
          Text: 'Patrouille aufgeboten, Rückstau bereits 2 km ab Anschluss Sursee in Richtung Luzern gemeldet',
          Ersteller: 'F. Berger', 'Nr.': '881', Meldung: '4471',
          fileName: 'journal_a2.xlsx', groupName: 'A2 Sursee',
        },
      },
    },
    {
      type: 'meldung',
      date: d('2026-03-14T07:45:00'),
      event: {
        id: 3, importId: 'g1', meldungNr: '4471.1',
        data: { ...meldungBase, ID: '4471.1', 'Nr.': '4471', Status: 'in Bearbeitung', Ereignis: 'Unfall mit Sachschaden, Fahrbahn geräumt', fileName: 'meldung_export.xlsx', groupName: 'A2 Sursee' },
        changes: {
          Status: { from: 'offen', to: 'in Bearbeitung' },
          Ereignis: { from: 'Unfall mit Sachschaden, Überholspur blockiert', to: 'Unfall mit Sachschaden, Fahrbahn geräumt' },
        },
      },
    },
    {
      type: 'journal',
      date: d('2026-03-15T14:03:00'),
      event: {
        id: 4, importId: 'g1', meldungNr: '4471',
        data: { Text: 'Signalisation aufgehoben, Verkehr normalisiert', Ersteller: 'M. Küng', 'Nr.': '882', Meldung: '4471', fileName: 'journal_nacht.xlsx', groupName: 'A2 Sursee' },
      },
    },
  ],
};

// Deuxieme groupe + volume, pour verifier la pagination du PDF.
const bulk: SourceGroup = {
  groupId: 'g2',
  groupName: 'A2 Luzern Sud — Baustellenphase 12',
  journalFileMap: new Map(),
  meldungFileMap: new Map(),
  items: Array.from({ length: 40 }, (_, i) => ({
    type: (i % 3 === 0 ? 'journal' : 'meldung') as 'journal' | 'meldung',
    date: new Date(d('2026-04-02T05:00:00').getTime() + i * 37 * 60000),
    event: {
      id: 100 + i, importId: 'g2', meldungNr: String(5000 + i),
      data: i % 3 === 0
        ? { Text: `Kontrollfahrt ${i + 1}: Signalisation überprüft, keine Beanstandung`, Ersteller: 'A. Schmid', 'Nr.': String(900 + i) }
        : { ...meldungBase, ID: `${5000 + i}.0`, 'Nr.': String(5000 + i), Status: 'offen' },
    },
  })),
};

const snapshot = buildSnapshot(
  [group, bulk],
  { journal: ['Ersteller', 'Nr.'], meldung: ['Status', 'Strasse', 'Massnahme'] },
  {
    types: 'Journal + Meldung',
    search: '—',
    period: 'Toutes les dates',
    sort: 'Chronologique',
    groups: 'Tous les groupes',
  },
  'A2 — Timeline operationnelle',
);

console.log('Snapshot :', snapshot.totalEvents, 'evenements,', snapshot.groups.length, 'groupes');
console.log('Delta calcule sur evt 2 :', snapshot.groups[0].events[1].delta);
console.log('Champ modifie detecte  :', JSON.stringify(snapshot.groups[0].events[2].details.find(f => f.key === 'Status')));
console.log('Champs internes exclus :', snapshot.groups[0].events[0].details.every(f => f.key !== 'fileName' && f.key !== 'groupName'));

const pdf = createPdf(snapshot);
writeFileSync('/tmp/out/timeline.pdf', Buffer.from(pdf.output('arraybuffer')));
console.log('PDF pages :', pdf.getNumberOfPages());

const html = renderStandaloneHtml(snapshot);
writeFileSync('/tmp/out/timeline.html', html);
console.log('HTML octets :', html.length);
