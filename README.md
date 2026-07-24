# Offline Timeline

Fusion de plusieurs exports Excel **Journal** et **Meldung** en une timeline chronologique unique, avec filtres, recherche, résumés configurables et export PDF.

**Tout le traitement est local.** Aucun serveur, aucun appel réseau, aucune donnée transmise. Les fichiers Excel sont lus par le navigateur et stockés dans IndexedDB, sur le poste de l'utilisateur uniquement.

---

## Démarrage local

```bash
npm install
npm run dev      # http://localhost:3000
```

Autres commandes :

```bash
npm run build    # génère dist/
npm run preview  # sert dist/ pour vérification avant déploiement
```

---

## Déploiement sur GitHub Pages

Le workflow `.github/workflows/deploy.yml` est déjà en place : chaque push sur `main` reconstruit et publie le site.

1. Créer un dépôt sur GitHub et y pousser ce dossier :

   ```bash
   git init
   git add .
   git commit -m "Offline Timeline"
   git branch -M main
   git remote add origin https://github.com/<utilisateur>/<depot>.git
   git push -u origin main
   ```

2. Sur GitHub : **Settings → Pages → Build and deployment → Source = GitHub Actions**.

3. Le premier déploiement démarre automatiquement. L'URL apparaît ensuite dans l'onglet **Actions** ou dans **Settings → Pages**, sous la forme `https://<utilisateur>.github.io/<depot>/`.

Aucune configuration de chemin n'est nécessaire : `base: './'` dans `vite.config.js` et le routage par hash (`#/`) rendent l'app fonctionnelle aussi bien à la racine d'un domaine que dans un sous-répertoire. Le même dossier `dist/` peut d'ailleurs être servi par n'importe quel hébergeur statique (nginx, Caddy, un conteneur sur un Raspberry Pi, une clé USB via un serveur local).

> GitHub Pages sur un dépôt privé demande un plan payant. Un dépôt public convient ici : le code ne contient aucune donnée métier.

---

## Session éphémère

Sur la plateforme d'origine, chaque accès repartait d'une base vide. Sur un domaine fixe comme GitHub Pages, IndexedDB persiste normalement d'une visite à l'autre — ce qui ne correspond pas au comportement voulu.

`client/src/lib/session.ts` rétablit donc le fonctionnement attendu, via un marqueur dans `sessionStorage` :

| Action de l'utilisateur | Résultat |
|---|---|
| F5 / rechargement dans le même onglet | données conservées |
| Fermeture de l'onglet puis réouverture | **purge** |
| Fermeture du navigateur puis réouverture | **purge** |
| Ouverture d'un nouvel onglet | **purge** |

La purge efface les tables `journal` et `meldung` ainsi que l'état de vue (filtres, tri, éléments dépliés). Les **presets de résumé** et le choix de thème sont conservés : ce sont des préférences, pas des données. Le bouton *Clear Data* de l'interface reste disponible pour une purge manuelle immédiate.

Deux réglages en haut du fichier :

```ts
export const EPHEMERAL_SESSION = true;  // false = données persistantes
const PURGE_PRESETS = false;            // true = purger aussi les presets
```

⚠️ Conséquence de la dernière ligne du tableau : travailler dans **deux onglets simultanés** n'est pas possible, le second efface les données du premier. Si ce cas se présente, passer `EPHEMERAL_SESSION` à `false` et compter sur le bouton *Clear Data*.

---

## Format des fichiers Excel

Seule la **première feuille** de chaque classeur est lue. La ligne d'en-tête donne les noms de colonnes.

**Fichiers Journal** — colonne `Erstelldatum` obligatoire, `Meldung` sert de clé de rapprochement.

**Fichiers Meldung** — colonne `Änderungsdatum` obligatoire, `Nr.` sert de clé de rapprochement.

Toutes les autres colonnes sont conservées et deviennent sélectionnables comme champs de résumé. Les dates sont acceptées au format sérial Excel natif ou en texte `JJ.MM.AAAA HH:MM`. Une ligne sans date exploitable est ignorée silencieusement.

L'import se fait par **groupes** nommés : plusieurs fichiers de chaque type par groupe, et l'assistant signale les numéros de Meldung présents au journal mais absents des fichiers Meldung.

---

## Structure

```
client/
  index.html
  public/              icônes, manifeste PWA
  src/
    App.tsx            routeur (hash)
    main.tsx           point d'entrée, déclenche la purge de session
    lib/
      db.ts            schéma Dexie / IndexedDB
      session.ts       logique de session éphémère
    components/
      import-view.tsx      assistant d'import et parsing Excel
      timeline-view.tsx    timeline, filtres, export PDF
      summary-config-dialog.tsx  champs de résumé et presets
      data-management.tsx  export/import JSON de la base
      ui/                  composants shadcn/ui
    pages/
      timeline-page.tsx
.github/workflows/deploy.yml
vite.config.js
```

Le backend Express du projet d'origine a été supprimé : il ne servait qu'à distribuer les fichiers statiques et n'exposait aucune route.

---

## Points d'attention

- **`xlsx` 0.18.5** est la dernière version publiée sur le registre npm ; SheetJS distribue désormais ses mises à jour depuis `cdn.sheetjs.com`. Deux CVE (prototype pollution, ReDoS) ne sont corrigées qu'au-delà. En usage local sur des fichiers de confiance le risque est faible, mais la migration est recommandée :

  ```bash
  npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
  ```

  À vérifier ensuite : le runner GitHub Actions doit pouvoir joindre ce domaine.

- **Le bundle fait ~1.7 Mo** (533 Ko gzip), dominé par `xlsx`, `jspdf` et `html2canvas`. Acceptable pour un outil interne ; un `import()` dynamique de l'export PDF le réduirait nettement si besoin.

- **L'export PDF** passe par `html2canvas`, qui rasterise le DOM : le texte du PDF n'est pas sélectionnable et le rendu dépend un peu du navigateur.

- **L'interface est en anglais** (libellés du projet d'origine), tandis que les colonnes Excel attendues sont en allemand.
