---
title: Le squelette
status: shipped
depends_on: []
impacts: []
validated_by: tropi83
validated_at: 2026-12-29T16:46:50.744Z
launched_by: tropi83
launched_at: 2026-12-29T17:24:01.174Z
launched_tasks:
  - tasks/01-lay-the-typescript-foundation.md
  - tasks/02-guard-every-commit.md
  - tasks/03-find-the-data-directory.md
  - tasks/04-refuse-personal-words.md
  - tasks/05-document-the-project.md
  - tasks/06-configure-the-checks.md
---

# Le squelette

## Le problème

Le dépôt ne contient que la documentation de ccgh. Aucun code, aucun test, aucun contrôle : la CI vérifie que les changements
appartiennent à une itération ou à un fix, pas qu'ils marchent. Le dépôt est public et le produit traitera des CV et des
candidatures, mais rien n'empêche aujourd'hui d'y commiter une donnée personnelle.

## Les buts

- `node src/cli/main.ts doctor` dit en français si l'outil est prêt et où vivent les données, ou en JSON avec `--json`.
- `pnpm run check` lance tous les contrôles : types, règles, format, garde et tests. La CI le lance sur chaque pull request.
- Une donnée personnelle ou un secret que la garde sait reconnaître est refusé avant le commit, puis en CI.
- L'organisation du code est tenue par ESLint, pas seulement décrite.
- Un développeur qui arrive sait installer, lancer, vérifier et où ajouter son code.

## Hors du périmètre

- **Toute fonction du produit** : offres, candidatures, CV, PDF. Chacune aura son itération.
- **Créer le dossier de données ou y écrire** : aucune commande n'en a besoin. Le code et le réglage des droits viendront avec la
  première qui écrit.
- **Publier un paquet ou un exécutable** : l'outil se lance depuis une copie du dépôt.
- **Une autre langue que le français** : les textes sont réunis dans un fichier, ce qui suffit pour l'instant.
- **Un seuil de couverture, un skill Claude propre au projet, la licence** : voir le brainstorm.

## Le contrat

### Les dossiers

| Dossier        | Rôle                                                                      |
| -------------- | ------------------------------------------------------------------------- |
| `src/core`     | la logique, sans I/O, et les ports dont elle a besoin                     |
| `src/adapters` | l'implémentation réelle des ports                                         |
| `src/messages` | les textes pour l'utilisateur                                             |
| `src/cli`      | arguments, texte ou JSON, code de sortie ; `main.ts` seul branche le tout |
| `tools/guard`  | la garde, qui ne fait pas partie du produit                               |
| `.githooks`    | `pre-commit` et `commit-msg`, enregistrés exécutables (`100755`)          |

### La commande

```
node src/cli/main.ts doctor [--json]
node src/cli/main.ts --help
```

| Code | Sens                             |
| ---- | -------------------------------- |
| `0`  | tout va bien                     |
| `1`  | erreur inattendue                |
| `2`  | commande ou option mal écrite    |
| `20` | la commande a trouvé un problème |

Les noms d'erreur : `unexpected` (code 1), `command-unknown` et `arguments-invalid` (code 2), `data-dir-relative`,
`data-dir-in-git-repo`, `data-dir-not-a-folder` et `data-dir-not-writable` (code 20).

Avec `--json`, la sortie standard ne contient qu'une ligne de JSON :

```json
{ "schema": 1, "ok": true, "errors": [], "dataDir": { "path": "/exemple", "source": "variable", "exists": true } }
```

`docs/CLI.md` documente les codes et les noms. Un test compare cette page au code dans les deux sens, et `tsc` refuse un nom sans
phrase ou sans scénario de test.

### Le dossier de données

`DEV_JOB_HUNT_DATA_DIR` si elle n'est pas vide. Sinon `%APPDATA%\dev-job-hunt` sous Windows, `$XDG_DATA_HOME/dev-job-hunt` ou
`~/.local/share/dev-job-hunt` sous Linux, et `~/Library/Application Support/dev-job-hunt` sous macOS.

### La garde

| Commande                                     | Ce qu'elle lit                                                     | Lancée par          |
| -------------------------------------------- | ------------------------------------------------------------------ | ------------------- |
| `node tools/guard/main.ts staged`            | le contenu préparé, le nom de la branche                           | hook `pre-commit`   |
| `node tools/guard/main.ts message <fichier>` | le message de commit                                               | hook `commit-msg`   |
| `node tools/guard/main.ts repository`        | les fichiers suivis, les messages depuis `origin/main`, la branche | `check`, donc la CI |

Elle rend 0 si tout est propre et 1 sinon. Les mots propres à chacun sont dans `guard-words.txt`, dans le dossier de données.

### Les dépendances

Six, toutes de développement et en version exacte : les cinq de la décision 002, et `secretlint` 15.1.0. Aucune à l'exécution.
`allowBuilds` reste vide. pnpm refuse toute version de moins de sept jours, même indirecte et même en CI.

## Ce qui peut mal tourner

| Situation                                         | Ce qui se passe                                                                     |
| ------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Une erreur que le code n'a pas prévue             | code 1, son type et son code système ; ni message, ni chemin                        |
| Le dossier de données n'existe pas                | ce n'est pas un problème : `doctor` le dit, et ne le crée pas                       |
| Son lien mène dans un dépôt git                   | `data-dir-in-git-repo`, et rien n'y est écrit                                       |
| Windows dit le dossier inscriptible à tort        | l'essai d'écriture échoue : `data-dir-not-writable`                                 |
| Une autre version de Node                         | `pnpm install` refuse                                                               |
| `pnpm install` n'a pas été lancé                  | dans une première copie, aucun hook : la CI reste. Dans un worktree, le hook refuse |
| Quelqu'un commite avec `--no-verify`              | la CI relance la même garde                                                         |
| Un nom de fichier contient une donnée personnelle | il est refusé, et son nom n'est pas affiché                                         |
| La liste de mots manque                           | la garde le dit, puis cherche les motifs généraux. En CI, elle se tait              |

## Les risques

- **La garde ne voit pas tout.** Un nom propre hors de la liste, une adresse postale ou un texte dans une image passent. La
  relecture reste nécessaire.
- **La CI voit une fuite trop tard** : la branche est déjà publique. Et si un commit ajoute une donnée que le suivant retire, elle
  ne lit que l'état final. La vraie barrière est le hook local. Pour les secrets seulement, la « push protection » de GitHub, active
  sur ce dépôt au 2026-12-29, refuse aussi le push.
- **La garde refusera parfois à tort**, par exemple un numéro qui ressemble à un téléphone. On change alors l'exemple, ou la règle
  avec son test.
- **`check` tourne avant chaque commit qui contient du code** : environ 12 secondes sur le poste d'essai, ses parties en parallèle.
- **Jusqu'à la tâche 6, la CI ne lance pas `check`.** Un vert n'y prouve rien sur le code : `check` est lancé à la main, et son
  résultat montré avant chaque merge.
- **Vérifié où** : Windows avec Node 26.15.1, et les tests sous Debian avec Node 24.22.3. Pas sous macOS, ni sur GitHub.

## Questions ouvertes

Aucune ne bloque le lancement.
