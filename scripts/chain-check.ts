import { buildVersionChains, parseMeldungId } from '../client/src/lib/meldung-chain';
import type { MeldungEvent } from '../client/src/lib/db';

let failures = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'OK  ' : 'ECHEC'}  ${label}`);
  if (!ok) console.log(`        attendu ${JSON.stringify(expected)}, obtenu ${JSON.stringify(actual)}`);
}

const meldung = (
  id: string,
  aenderung: string,
  extra: Record<string, any> = {},
): MeldungEvent => ({
  id: Number(id.split('.')[1]),
  importId: 'g1',
  meldungNr: extra['Nr.'] ?? 'N/A',
  aenderungsDatum: new Date(aenderung),
  data: { ID: id, Status: 'Freigegeben', ...extra },
});

console.log('--- Cas reel 1 : deux versions partagent la meme minute ---');
// 640391.36 et .37 portent toutes deux 18:36. Le fichier Excel les livrait
// dans l'ordre .37 puis .36 : le tri par date seul inversait la chaine.
const tie = buildVersionChains([
  meldung('640391.35', '2026-07-20T18:23:00', { 'Nr.': '659770', Laenge: '13.0' }),
  meldung('640391.37', '2026-07-20T18:36:00', { 'Nr.': '659770', Laenge: '12' }),
  meldung('640391.36', '2026-07-20T18:36:00', { 'Nr.': '659770', Laenge: '12.0' }),
  meldung('640391.38', '2026-07-20T18:47:00', { 'Nr.': '659770', Laenge: '10.0' }),
]);

const transitions = tie
  .sort((a, b) => parseMeldungId(a)!.version - parseMeldungId(b)!.version)
  .map(e => {
    const from = e.changes?.['ID']?.from;
    return from ? `${from} -> ${e.data['ID']}` : `depart ${e.data['ID']}`;
  });

check('chaque version se compare a la precedente', transitions, [
  'depart 640391.35',
  '640391.35 -> 640391.36',
  '640391.36 -> 640391.37',
  '640391.37 -> 640391.38',
]);

const v36 = tie.find(e => e.data['ID'] === '640391.36')!;
check('.36 voit le bon ecart de longueur', v36.changes?.['Laenge'], { from: '13.0', to: '12.0' });

console.log();
console.log('--- Cas reel 2 : la version .0 n a pas encore de Nr. ---');
// La Meldung est creee avant l'entree de journal : "Nr." reste vide sur .0.
// Regrouper sur ce champ isolait la .0 et perdait l ecart avec la .1.
const noNr = buildVersionChains([
  meldung('640391.0', '2026-07-20T05:58:00', { Laenge: '1.0' }),
  meldung('640391.1', '2026-07-20T05:58:00', { 'Nr.': '659770', Laenge: '1.0' }),
]);

check('les deux versions restent dans la meme chaine', noNr.length, 2);
const v1 = noNr.find(e => e.data['ID'] === '640391.1')!;
check('.1 detecte l arrivee du Nr.', v1.changes?.['Nr.'], { from: undefined, to: '659770' });
const v0 = noNr.find(e => e.data['ID'] === '640391.0')!;
check('.0 reste sans ecart', v0.changes, {});

console.log();
console.log('--- Robustesse ---');
const orphan = buildVersionChains([
  { id: 9, importId: 'g1', meldungNr: '777', aenderungsDatum: new Date(), data: { Status: 'x' } },
]);
check('une ligne sans ID est conservee', orphan.length, 1);

const twoMeldungen = buildVersionChains([
  meldung('111.0', '2026-07-20T08:00:00'),
  meldung('222.0', '2026-07-20T08:00:00'),
  meldung('111.1', '2026-07-20T09:00:00', { Status: 'Aufgehoben' }),
]);
const chained = twoMeldungen.filter(e => Object.keys(e.changes ?? {}).length > 0);
check('deux Meldung distinctes ne se melangent pas', chained.map(e => e.data['ID']), ['111.1']);

console.log();
console.log(failures === 0 ? 'Tous les controles passent.' : `${failures} controle(s) en echec.`);
process.exit(failures === 0 ? 0 : 1);
