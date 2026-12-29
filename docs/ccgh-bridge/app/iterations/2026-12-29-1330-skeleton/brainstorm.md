---
title: Le squelette
date: 2026-12-29
participants:
  - tropi83
---

# Le squelette

Le produit aidera un développeur en France à trouver des offres qui lui correspondent, à adapter son CV et sa lettre à
chacune, et à suivre ses candidatures, en gardant ses données chez lui. Cette itération n'en livre aucune fonction. Elle
pose ce dont toutes auront besoin : le langage, les contrôles, l'organisation du code, la protection des données
personnelles, et une seule commande, `doctor`, qui dit si l'outil est prêt.

« Essayé » veut dire : lancé le 2026-12-29 dans un dossier jetable, sous Windows avec Node 26.15.1, sauf mention contraire.

## Tout en TypeScript

Le CV sortira en PDF, et son contrôle se faisait jusqu'ici en Python, avec PyMuPDF.

**Choix** : un seul langage, TypeScript. Un essai l'a confirmé avant : dix PDF inventés, un bon et neuf défectueux, lus par
`pdfjs-dist` 6.5.438 sous Node 24.21.0. Le bon passe les 12 contrôles, chaque défaut est refusé.

**Écarté** :

- **Python pour le seul PDF** : le moteur d'export est le même, Playwright. Il aurait fallu un second langage en CI, une
  liaison entre les deux, et PyMuPDF, sous licence AGPL ou commerciale.
- **Tout en Python** : ce n'est pas le langage que le propriétaire veut maintenir.

**Accepté en échange** : deux bizarreries de `pdfjs-dist` à cacher derrière un adaptateur testé. Le nom des polices demande
l'option `fontExtraProperties`, et `getMarkInfo()` rend une `Map` que ses types n'annoncent pas.

## Node 26, pnpm 11, et peu d'outils

Les raisons, les versions et les dates pour rouvrir la question sont dans deux décisions du domaine :
[001, pnpm 11](../../decisions/001-pnpm-11-until-its-support-ends.md) et
[002, les outils de contrôle](../../decisions/002-the-tools-that-check-the-code.md).

**Node 26** est la version LTS active depuis le 2026-10-28, suivie jusqu'au 2029-04-30. Écartés : **Node 24**, déjà en
maintenance, et **Bun**, que la bibliothèque Playwright ne prend pas en charge.

**Un magasin pnpm par copie du dépôt**, dans `.pnpm-store`. Certaines applications Windows voient une copie privée
d'AppData, où pnpm range son magasin d'habitude : deux programmes n'y voient pas les mêmes fichiers. Coût accepté : chaque
worktree a le sien. Il faut l'exclure de chaque outil, car ESLint lit ce dossier même quand git l'ignore (essayé).

## Une ligne de commande, avec seulement `doctor`

**Choix** : une ligne de commande mince. Les arguments sont lus par `parseArgs`, de Node, sans dépendance. `--json` existe en
plus du texte, pour les skills à venir. On la lance par `node src/cli/main.ts` : rien à compiler, rien à installer.

**Écarté** :

- **des skills seuls** : presque rien à tester ;
- **une interface dès le départ** : elle impose un framework avant l'heure.

## Des couches, avec des ports

**Choix** : `src/cli`, `src/messages`, `src/core` et `src/adapters`. `core` ne fait pas d'I/O : il déclare les interfaces, ou
ports, dont il a besoin, et les adaptateurs les implémentent. Un seul fichier, `src/cli/main.ts`, les branche ensemble. Chaque
fonction du produit aura son sous-dossier dans `core`, créé avec son itération. ESLint refuse les mauvais imports, sans
dépendance de plus (essayé).

**Écarté** :

- **un dossier par fonction**, chacun avec son cœur et ses adaptateurs : une seule fonction existe, et les adaptateurs
  communs n'auraient pas de place claire ;
- **plusieurs paquets pnpm** : trop lourd pour une seule commande.

**Accepté en échange** : une fonction sera répartie sur plusieurs dossiers.

## Les erreurs : un code par famille, un nom par cause

**Choix** :

- Une erreur prévue est une valeur que rend `core`, par un nom stable. Les noms forment une liste fermée, et `tsc` refuse un nom
  sans phrase. Une erreur imprévue est une exception, attrapée au seul point de composition.
- Quatre codes de sortie : 0 tout va bien, 1 imprévu, 2 commande mal écrite, 20 problème trouvé. Node rend 1 quand il plante et
  se réserve presque tous les codes de 3 à 14 ([documentation](https://nodejs.org/docs/latest-v26.x/api/process.html#exit-codes),
  lue le 2026-12-29).
- Une erreur imprévue montre son type et son code système, jamais son message, qui contient souvent un chemin, donc un nom.
  `DEV_JOB_HUNT_DEBUG=1` montre tout sur la sortie d'erreur, jamais dans le JSON ni en CI.
- Le JSON porte un numéro de schéma et une liste d'erreurs. Une liste, même pour une seule erreur : `doctor` pourra en trouver
  plusieurs sans changer le contrat.

**Écarté** :

- **un code par cause** : la liste grandit avec chaque fonction ;
- **0 ou 1 seulement** : un plantage ressemblerait à « pas prêt ».

## Les données vivent hors du dépôt

Le dépôt est public : tout ce qui y est poussé se lit par tous.

**Choix** : le dossier applicatif du système, ou celui de `DEV_JOB_HUNT_DATA_DIR`. Une variable vide ne compte pas, un chemin
relatif est refusé, et un dossier situé dans un dépôt git aussi, une fois ses liens résolus. `doctor` montre le dossier et d'où il
vient, sans jamais le créer.

Trois constats faits sous Windows ont fixé les détails :

- `fs.access` dit « inscriptible » d'un dossier où l'écriture est interdite. `doctor` crée donc pour de vrai un petit fichier au
  nom unique, puis l'efface, et seulement si le dossier existe.
- Le mode `0700` n'y a aucun effet. La première commande qui écrira créera le dossier et réglera ses droits, avec `icacls` sous
  Windows, appelé sans shell. Le squelette n'écrit rien : ce code arrivera avec elle.
- `realpath` échoue sur un dossier qui n'existe pas encore. On résout donc son plus proche parent.

**Écarté** : **un dossier du dépôt ignoré par git**. Une ligne effacée dans `.gitignore` suffirait à tout publier.

## Une garde avant chaque commit, et en CI

**Choix** : secretlint pour les secrets, et une garde maison pour les emails, les téléphones, les chemins d'un poste et les
documents comme les PDF. Elle lit les fichiers, les messages de commit et le nom de la branche. Elle donne le fichier et la ligne,
jamais la valeur. Chacun peut lui ajouter ses mots, dans un fichier de son dossier de données.

Elle tourne dans un hook git et dans `check`, donc aussi en CI : un hook se saute avec `--no-verify`, la CI non. Mais la CI ne
passe qu'une fois la branche publiée : la vraie barrière est le hook. Les hooks sont dans `.githooks`, activés par `pnpm install`.

**Écarté** :

- **husky** : une dépendance pour ce que git fait en une ligne ;
- **compter sur GitHub** : sa protection cherche des secrets, pas des données personnelles.

**Accepté en échange** : une garde à maintenir, et des refus parfois à tort.

## La feuille de route

1. **Le squelette**, cette itération.
2. **Le moteur de CV** : format des données, validé et versionné, rendu, export PDF, contrôles pour les logiciels de tri. Le CV réel
   vit dans le dossier de données ; le dépôt n'a qu'un CV inventé. Les skills en ont besoin, l'éditeur peut attendre.
3. **Les skills** : recherche, tri, CV adapté, lettre, suivi.
4. **L'API France Travail.**
5. **Le tableau de bord**, avec l'éditeur de CV.

Écarté : l'éditeur complet avant les skills, qui les retarde et impose une technologie d'interface maintenant.

## Reporté exprès

- **Les droits du design du CV et de ses deux polices** : à vérifier avant d'ouvrir l'itération du moteur. La licence de chaque
  élément, sa source et sa date iront dans une décision. Rien de non vérifié n'entre dans le dépôt, et un élément qu'on ne peut
  pas redistribuer est remplacé par un équivalent libre.
- **La licence du projet** : un fix à part.
- **L'export par Playwright et le contrôle du PDF sous Linux** : critères de la première tâche qui touche au PDF.
- **La création du dossier de données et ses droits** : avec la première commande qui écrit.
- **La couverture des tests et TypeScript 7** : décision 002.
- **Des skills Claude propres au projet** : aucun travail ne se répète encore.
