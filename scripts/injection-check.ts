import { JSDOM, VirtualConsole } from 'jsdom';
import { buildSnapshot, type SourceGroup } from '../client/src/lib/export/snapshot';
import { renderStandaloneHtml } from '../client/src/lib/export/html';

// Une cellule Excel peut contenir n'importe quoi. Ces charges doivent
// ressortir comme du texte, jamais comme du balisage ou du code.
const PAYLOADS = [
  '</script><script>window.PWNED=1</script>',
  '<img src=x onerror="window.PWNED=2">',
  '"><svg onload="window.PWNED=3">',
  'texte \u2028 avec separateurs \u2029 unicode',
];

const group: SourceGroup = {
  groupId: 'g<x>', groupName: PAYLOADS[0],
  journalFileMap: new Map(), meldungFileMap: new Map(),
  items: PAYLOADS.map((payload, i) => ({
    type: 'journal' as const,
    date: new Date(2026, 0, 1, 8, i),
    event: {
      id: i, importId: 'g<x>', meldungNr: String(i),
      data: { Text: payload, Ersteller: PAYLOADS[1], Bemerkung: payload },
    },
  })),
};

const html = renderStandaloneHtml(
  buildSnapshot([group], { journal: ['Ersteller', 'Bemerkung'], meldung: [] },
    { types: PAYLOADS[1], search: PAYLOADS[2], period: '-', sort: '-', groups: '-' }),
);

const vc = new VirtualConsole();
const errors: string[] = [];
vc.on('jsdomError', (e: Error) => errors.push(e.message));
const dom = new JSDOM(html, { runScripts: 'dangerously', virtualConsole: vc });

console.log('erreurs script   :', errors.length ? errors : 'aucune');
console.log('scripts dans doc :', dom.window.document.querySelectorAll('script').length, '(attendu 2)');
console.log('window.PWNED     :', (dom.window as any).PWNED ?? 'non defini');
console.log('evenements rendus:', dom.window.document.querySelectorAll('.event').length, '(attendu 4)');
console.log('charge en texte  :', dom.window.document.querySelector('.summary-head h3')?.textContent);
