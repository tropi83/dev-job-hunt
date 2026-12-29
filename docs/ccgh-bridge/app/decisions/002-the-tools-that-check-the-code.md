---
title: Les outils qui contrôlent le code
date: 2026-12-29
status: accepted
supersedes: null
---

# Les outils qui contrôlent le code

## La question

Quels outils vérifient les types, les erreurs courantes, le format et le comportement, sans ajouter au poste d'exécutable non
signé, que Smart App Control peut bloquer ?

## Ce qui est décidé

Cinq dépendances de développement, aucune à l'exécution. Aucune ne demande de script d'installation, et cette combinaison ne
contient aucun binaire natif.

| Rôle | Outil |
|---|---|
| Types | `typescript` 6.0.3 et `@types/node` 26.6.12 |
| Erreurs courantes | `eslint` 10.17.0 et `typescript-eslint` 8.77.0 |
| Format | `prettier` 3.10.3 |
| Tests | le lanceur de Node 26, rien à installer |

- **Versions exactes** dans `package.json`, sans `^`. Une mise à jour est une PR relue.
- **TypeScript** : `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `erasableSyntaxOnly`, `verbatimModuleSyntax` et
  `noEmit`. Node exécute les fichiers `.ts` en retirant les types ; `tsc` ne fait que vérifier. `erasableSyntaxOnly` refuse ce que Node
  ne sait pas retirer, comme `enum`.
- **ESLint** : les règles `strictTypeChecked`, avec `projectService`. Elles voient ce que les types seuls laissent passer, comme une
  promesse oubliée ou un `any`.

## Sept jours d'attente

Aucune version de moins de sept jours n'entre dans le projet, dépendances indirectes comprises : une version piégée est souvent
retirée dans ce délai. C'est `minimumReleaseAge: 10080`, en minutes, dans `pnpm-workspace.yaml`. pnpm refuse alors une version trop
jeune, à l'installation comme dans un fichier de verrou déjà écrit, donc aussi en CI
([documentation de pnpm 11](https://pnpm.io/11.x/settings/dependency-resolution#minimumreleaseage), lue le 2026-12-29).

Un correctif de sécurité peut passer plus tôt : c'est une exception écrite dans `minimumReleaseAgeExclude`, avec l'accord du
propriétaire, et retirée ensuite.

C'est pourquoi `typescript-eslint` est en 8.77.0, du 2026-12-21, et non en 8.79.0, sortie la veille de cette décision.

## Les mises à jour

- **Dependabot** propose chaque lundi une seule PR pour toutes les versions mineures et correctives. Une version majeure a sa propre PR,
  et n'est reprise qu'avec l'accord du propriétaire. Il attend lui aussi sept jours avant de proposer une version.
- **La PR de Dependabot n'est jamais fusionnée** : elle n'appartient ni à une itération ni à un fix, donc `validate` la refuse. Une fois
  relue, son commit est repris dans un fix, et c'est le fix qui est fusionné.
- **pnpm** se met à jour à la main, dans `packageManager` : la documentation de Dependabot ne dit pas qu'il suit ce champ (lue le
  2026-12-29). La version à garder et sa limite sont dans la décision 001.
- **Les actions GitHub** ne sont pas suivies : les seuls workflows sont ceux de `ccgh init`, qui réécrit ses propres versions. À revoir si le
  projet écrit un workflow à lui.

## À reprendre plus tard

- **Couverture des tests** : aucun seuil, car la mesure du lanceur de Node est
  [encore expérimentale](https://nodejs.org/docs/latest-v26.x/api/test.html#collecting-code-coverage) (lu le 2026-12-29). À reprendre quand
  la documentation de la version de Node du projet la dira stable.
- **TypeScript 7** : à réévaluer quand `typescript-eslint` l'acceptera sans TypeScript 6. Sa dernière version, la 8.79.0, demande
  TypeScript inférieur à 6.1 et plante avec la 7.1.2 seule. Suivi :
  [typescript-eslint, demande 13496](https://github.com/typescript-eslint/typescript-eslint/issues/13496), ouverte au 2026-12-29.

## Ce qui est écarté

- **TypeScript 7 à côté de TypeScript 6** : possible, mais deux versions à suivre pour un même contrôle.
- **Biome** : un seul outil pour le format et les règles, mais son exécutable Windows n'est pas signé.
- **Vitest** : il dépend de Vite, qui embarque un binaire non signé.
