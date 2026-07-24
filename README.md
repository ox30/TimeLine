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

## Versions d'une Meldung

Une Meldung est exportée en plusieurs lignes, une par version, et le champ `ID` porte la forme `<meldung>.<version>` — `640391.0`, `640391.1`, … `640391.49`. C'est cet identifiant, et lui seul, qui ordonne la chaîne des versions et permet de calculer ce qui a changé d'une version à la suivante.

Deux pièges que le code évite explicitement, tous deux constatés sur des données réelles :

**`Änderungsdatum` ne suffit pas à ordonner.** Deux versions successives peuvent partager la même minute. Le tri se résout alors selon l'ordre du fichier Excel, qui n'a aucune raison d'être chronologique — et la chaîne se retrouve inversée, chaque version se comparant à la mauvaise voisine.

**`Nr.` ne convient pas comme clé de regroupement.** Ce champ relie la Meldung à l'entrée de journal correspondante et reste vide tant que le journal n'existe pas. Or la Meldung est le plus souvent créée en premier, si bien que la version `.0` n'a pas de `Nr.` : la regrouper sur ce champ l'isolait du reste de la chaîne et faisait disparaître le premier écart.

La logique est isolée dans `client/src/lib/meldung-chain.ts` et couverte par `npm run check:chain`, qui rejoue ces deux situations.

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
      meldung-chain.ts chaîne des versions de Meldung et calcul des écarts
      export/
        snapshot.ts    modèle commun aux deux exports
        pdf.ts         PDF vectoriel
        html.ts        fichier HTML autonome
    components/
      import-view.tsx      assistant d'import et parsing Excel
      timeline-view.tsx    timeline, filtres, export PDF
      summary-config-dialog.tsx  champs de résumé et presets
      data-management.tsx  export/import JSON de la base
      ui/                  composants shadcn/ui
    pages/
      timeline-page.tsx
scripts/               vérifications hors navigateur
.github/workflows/deploy.yml
vite.config.js
```

Le backend Express du projet d'origine a été supprimé : il ne servait qu'à distribuer les fichiers statiques et n'exposait aucune route.

---

## Exports

Trois formats, tous générés depuis la timeline **telle qu'elle est filtrée à l'écran**. Les critères actifs (types, recherche, période, tri, groupes) sont inscrits en tête des exports PDF et HTML : un lecteur sait toujours sur quel périmètre porte le document.

### PDF vectoriel

Le PDF est écrit avec les primitives texte de jsPDF, plus par capture d'image du DOM. Concrètement : texte sélectionnable et recherchable, coupures de page nettes, en-tête de groupe rappelé sur les pages de continuation, numérotation `page / total`, et un fichier environ cent fois plus léger qu'avant.

Le bouton ouvre un menu à trois niveaux de détail :

| Choix | Contenu | Usage |
|---|---|---|
| Tous les détails | tous les champs de chaque événement | dossier complet, archivage |
| Détails dépliés uniquement | seuls les événements ouverts à l'écran | rapport ciblé sur quelques moments |
| Aucun détail | titre, horodatage et champs de résumé | vue d'ensemble, présentation |

Le compteur affiché en face du deuxième choix indique combien d'événements sont actuellement dépliés.

### HTML autonome

Un fichier `.html` unique contenant à la fois les données et le lecteur qui les affiche. Aucune ressource externe : ni police, ni CDN, ni appel réseau. Il reste consultable hors ligne, indéfiniment, indépendamment du site qui l'a généré — donc bien après la purge de session.

Le fichier conserve la recherche, le filtre par type, le dépliage des détails et le suivi des modifications entre versions d'une Meldung. Un bouton *Imprimer* déclenche une mise en page dédiée si un PDF est nécessaire au dernier moment.

### CSV

Inchangé : une ligne par événement, toutes les colonnes rencontrées, pour reprise dans Excel.

---

## Insérer une timeline dans une présentation

L'export HTML est fait pour ça. Trois approches, par ordre de robustesse :

**1. Fichier joint à la présentation.** Placer le `.html` dans le même dossier que le `.pptx`, puis *Insertion → Lien → Ce document*. PowerPoint enregistre un chemin relatif : tant que les deux fichiers voyagent ensemble, le lien tient. C'est la méthode la plus simple, mais elle casse si la présentation est envoyée seule par courriel.

**2. Partage réseau.** Déposer le `.html` sur un lecteur commun et lier le chemin UNC (`\\serveur\partage\timeline.html`). Le lien fonctionne pour toute personne ayant accès au partage, sans copie de fichier. Selon la configuration, Office peut afficher un avertissement de sécurité à l'ouverture d'un fichier local : un clic supplémentaire, pas un blocage.

**3. URL publique.** Committer le `.html` dans un dossier du dépôt (`partages/`, par exemple) lui donne une adresse `https://` stable, utilisable depuis n'importe quel poste sans partage réseau.

> ⚠️ La troisième méthode publie les données sur Internet. Elle ne convient qu'à du contenu non sensible. Pour des données d'exploitation, s'en tenir aux méthodes 1 ou 2.

Dans tous les cas, le fichier exporté est figé : il ne dépend ni de la base du navigateur, ni du site, ni d'une connexion.

---

## Vérifications

```bash
npm run typecheck        # types
npm run check:chain      # ordre des versions de Meldung et détection des écarts
npm run check:exports    # génère un PDF et un HTML de test dans /tmp/out
npm run check:html       # exécute le HTML exporté dans un DOM et vérifie le comportement
npm run check:injection  # vérifie que le contenu des cellules Excel ne peut pas devenir du balisage
```

Ce dernier point mérite une note : une cellule Excel peut contenir n'importe quoi, y compris du HTML. Toutes les valeurs sont échappées à l'affichage et le JSON embarqué est neutralisé, de sorte qu'une cellule piégée ressort comme du texte.

---

## Points d'attention

- **`xlsx` 0.18.5** est la dernière version publiée sur le registre npm ; SheetJS distribue désormais ses mises à jour depuis `cdn.sheetjs.com`. Deux CVE (prototype pollution, ReDoS) ne sont corrigées qu'au-delà. En usage local sur des fichiers de confiance le risque est faible, mais la migration est recommandée :

  ```bash
  npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
  ```

  À vérifier ensuite : le runner GitHub Actions doit pouvoir joindre ce domaine.

- **Le bundle fait ~1.5 Mo** (493 Ko gzip), dominé par `xlsx` et `jspdf`. Acceptable pour un outil interne ; un `import()` dynamique des exports le réduirait nettement si besoin.

- **Le PDF utilise les polices standard** (Helvetica), dont l'encodage ne couvre pas tous les caractères Unicode. Les cas courants — umlauts, accents, tirets longs — passent sans problème ; les symboles exotiques sont remplacés par `?`. L'export HTML, lui, est en UTF-8 intégral.

- **Un export HTML pèse environ 1 Ko par événement.** Une timeline de 5 000 événements produit un fichier de quelques mégaoctets, ce qui reste confortable à ouvrir. Au-delà, filtrer avant d'exporter.

- **L'interface est en anglais** (libellés du projet d'origine), tandis que les colonnes Excel attendues sont en allemand.
