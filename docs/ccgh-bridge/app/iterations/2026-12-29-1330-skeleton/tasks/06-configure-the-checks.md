---
title: Brancher les contrôles
order: 6
issue: 7
github:
  state: closed
  pr: 13
  merged_at: 2026-12-29T20:16:59Z
  synced_at: 2026-12-29T20:39:58.257Z
---

# Brancher les contrôles

Jusqu'ici, la CI ne vérifie que la documentation de ccgh : un test cassé n'y fait rien. Cette tâche écrit dans `check`, dans
`ccgh.json`, la commande que le hook de ccgh lance avant chaque commit qui contient du code, et que la CI lance sur chaque pull
request. Elle passe en dernier, car `check` doit exister et être vert.

**Files**

- Modify: `ccgh.json` : la liste `check`
- Modify: `.github/workflows/ccgh-validate.yml` : réécrit par `ccgh init`, jamais à la main

**Interfaces**

- Consumes: `pnpm run check`, `packageManager` et `.node-version`, que `ccgh init` lit pour écrire les étapes d'installation.
- Produces: `check` dans `ccgh.json`, lancé tel quel à la racine par le hook et par `ccgh-validate`.

**Critères**

- [ ] Une pull request dont un test est cassé est rouge.
- [ ] Dans le journal de la CI, `setup-node` enregistre le cache de `.pnpm-store`, puis le retrouve au passage suivant.
- [ ] Les tests passent sous Linux avec Node 26, dans la CI.

Une seule commande est retenue, `pnpm run check`. La liste des contrôles vit dans `package.json`, à un seul endroit, et ses
parties tournent en parallèle. Compter environ 12 secondes par commit qui contient du code.

- [ ] **La lancer une fois depuis la racine** : `pnpm run check` rend 0.

- [ ] **Écrire la commande** dans `ccgh.json` :

```json
{
  "action": "Hova25/ccgh-bridge@v1",
  "base": "main",
  "language": {
    "refuse": []
  },
  "check": ["pnpm run check"]
}
```

- [ ] **Réécrire le workflow**, qui installe alors les dépendances et lance la commande :

```bash
ccgh init
```

`git diff` ne montre que `ccgh.json` et `ccgh-validate.yml`. Le second gagne quatre étapes : `pnpm/action-setup`,
`actions/setup-node`, `pnpm install --frozen-lockfile` et `pnpm run check`. Si `ccgh init` change autre chose, ou si une de ces étapes
casse en CI, s'arrêter et le signaler, sans corriger le workflow à la main.

- [ ] **Commit** des deux fichiers ensemble

```
git add ccgh.json .github/workflows/ccgh-validate.yml
```

```
git commit -m "Run the project's checks before a commit and on every pull request"
```

- [ ] **Prouver que la CI protège** : avec l'accord du propriétaire, pousser sur la branche de cette tâche un commit qui casse un
  test, voir `ccgh-validate` rouge, puis l'annuler par `git revert` et le voir vert.

Le hook de ccgh refuse ce commit cassé, comme prévu. Le propriétaire le fait donc lui-même, dans son terminal.
