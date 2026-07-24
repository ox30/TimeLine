import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'fs';

const html = readFileSync('/tmp/out/timeline.html', 'utf-8');

const errors: string[] = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e: Error) => errors.push(e.message));

const dom = new JSDOM(html, { runScripts: 'dangerously', virtualConsole: vc });
const { document } = dom.window;

const q = (sel: string) => document.querySelectorAll(sel).length;
const text = (sel: string) => document.querySelector(sel)?.textContent?.trim() ?? '';

console.log('erreurs script      :', errors.length ? errors : 'aucune');
console.log('groupes rendus      :', q('.group'));
console.log('evenements rendus   :', q('.event'));
console.log('compteur            :', text('#count'));
console.log('lignes modifiees    :', q('tr.changed'));
console.log('ratures anciennes   :', q('.details del'));
console.log('ressources externes :', q('link[href], script[src], img[src]'));

// Recherche
const search = document.querySelector('#search') as HTMLInputElement;
search.value = 'Kontrollfahrt';
search.dispatchEvent(new dom.window.Event('input'));
console.log('apres recherche     :', q('.event'), '|', text('#count'), '| marques:', q('mark'));

search.value = '';
search.dispatchEvent(new dom.window.Event('input'));

// Filtre de type
const select = document.querySelector('#type') as HTMLSelectElement;
select.value = 'meldung';
select.dispatchEvent(new dom.window.Event('change'));
console.log('Meldung seulement   :', q('.event'), '| journal restants:', q('.event.journal'));

select.value = 'all';
select.dispatchEvent(new dom.window.Event('change'));

// Depliage
(document.querySelector('#expand') as HTMLElement).click();
console.log('details visibles    :', q('.details:not([hidden])'));
(document.querySelector('#collapse') as HTMLElement).click();
console.log('apres repliage      :', q('.details:not([hidden])'));

// Injection : un champ Excel contenant du HTML ne doit pas devenir du balisage
const injected = html.includes('<script>alert') || html.includes('<img onerror');
console.log('balisage injecte    :', injected ? 'OUI (probleme)' : 'non');
