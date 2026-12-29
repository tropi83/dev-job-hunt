---
title: Documenter le projet
order: 5
issue: 6
github:
  state: closed
  pr: 12
  merged_at: 2026-12-29T19:54:11Z
  synced_at: 2026-12-29T20:39:58.259Z
---

# Documenter le projet

Un développeur qui arrive, ou une session de Claude, doit savoir installer, lancer, vérifier, et où ajouter son code. Cette tâche
passe après le code, pour décrire ce qui existe et non des intentions. Chaque information vit à un seul endroit : les autres
pages y renvoient.

**Files**

- Create: `docs/ARCHITECTURE.md`
- Modify: `README.md`, `CLAUDE.md` (au-dessus du bloc de ccgh)

**Interfaces**

- Consumes: `docs/CLI.md`, les scripts de `package.json`, les couches de `eslint.config.js`, la garde et `guard-words.txt`.
- Produces: rien que du code consomme.

**Critères**

- [ ] Chaque commande citée a été lancée depuis une copie neuve du dépôt, et fait ce que la page en dit.
- [ ] Aucun lien interne ne mène nulle part.
- [ ] `README.md` et `CLAUDE.md` disent que la vraie barrière contre une fuite est le hook local, et que la CI arrive trop tard.
- [ ] La « push protection » de GitHub est toujours active sur le dépôt, puisque ces pages la citent.
- [ ] Le bloc de `CLAUDE.md` que ccgh génère n'a pas changé.

Il n'y a pas de dossier `docs/adr` : les décisions du projet vivent déjà dans `docs/ccgh-bridge/app/decisions`, que ccgh contrôle.
Il n'y a pas non plus de skill propre au projet, tant qu'aucun travail ne se répète.

- [ ] **Relever ce qui manque** : dans une copie neuve, suivre le `README.md` actuel. Il ne dit ni comment installer, ni quoi lancer.

- [ ] **Écrire** `README.md` :

````md
# dev-job-hunt

Aide un développeur en France à trouver des offres qui lui correspondent, à adapter son CV et sa lettre à chacune, et
à suivre ses candidatures, en gardant ses données chez lui.

**État** : le squelette. Une seule commande, `doctor`, dit si l'outil est prêt. La suite, dans l'ordre : le moteur de
CV, les skills, l'API France Travail, le tableau de bord.

## Installer

Il faut git, [Node 26](https://nodejs.org) et pnpm 11 :

```
npm install -g pnpm@11.29.1
pnpm install
```

`pnpm install` active aussi les hooks git du projet : lancez-le avant votre premier commit.

## Lancer

```
node src/cli/main.ts doctor
```

Les options, les codes de sortie, les erreurs et le dossier de vos données : [docs/CLI.md](docs/CLI.md).

## Vérifier

```
pnpm run check
```

Cette commande lance tous les contrôles : types, règles, format, garde et tests. `pnpm run check:test` ne lance que les
tests, et `pnpm run format` remet le format en ordre.

## Vos données restent chez vous

Le dépôt est public. Avant chaque commit, une garde refuse les secrets, les adresses email, les numéros de téléphone,
les chemins d'un poste et les documents comme les PDF. Elle donne le fichier et la ligne, jamais la valeur.

Pour qu'elle refuse aussi des mots à vous, comme votre nom ou des entreprises, écrivez-les dans `guard-words.txt`, un
par ligne, dans le dossier que `doctor` affiche. Ce fichier n'entre jamais dans le dépôt.

**La vraie barrière contre une fuite est ce hook, sur votre poste.** La CI relance la même garde, mais elle arrive après
la publication de la branche : ce qu'elle trouve est déjà public. Pour les secrets seulement, GitHub ajoute une barrière
avant la publication, sa [push protection](https://docs.github.com/code-security/concepts/secret-security/push-protection),
qui refuse le push. Rien d'autre n'arrête un nom, une adresse ou un CV.

## Contribuer

L'organisation du code est dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Le projet avance avec
[ccgh](https://github.com/Hova25/ccgh-bridge) : ses spécifications, ses tâches et ses décisions sont dans
[docs/ccgh-bridge](docs/ccgh-bridge).
````

- [ ] **Écrire** `docs/ARCHITECTURE.md` :

````md
# L'architecture

## Les couches

```
            src/cli/main.ts          le seul point de composition
             /           \
     src/cli/             src/adapters/
     lit les arguments    parle au disque et au système
         |     \              |
         |   src/messages/    |  implémente les ports
         |     |              |
         +--> src/core/ <-----+
              la logique, sans I/O
```

Une flèche va de celui qui connaît vers celui qui est connu. `core` ne connaît personne.

| Dossier        | Contient                                                                        | N'importe jamais                                           |
| -------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `src/core`     | la logique, les noms d'erreur, et les ports : les interfaces dont elle a besoin | les autres dossiers, ni un module de Node sauf `node:path` |
| `src/adapters` | une implémentation réelle de chaque port                                        | `cli`, `messages`                                          |
| `src/messages` | les textes pour l'utilisateur, en français                                      |                                                            |
| `src/cli`      | les arguments, le texte ou le JSON, le code de sortie                           | `adapters`, sauf `main.ts`                                 |
| `tools/guard`  | la garde qui protège le dépôt. Elle ne fait pas partie du produit               |                                                            |

ESLint refuse les imports de la colonne de droite : voir `eslint.config.js`.

## Les erreurs

- Une erreur prévue est une valeur que rend `core`, par son nom. `messages` en fait une phrase.
- Une erreur imprévue est une exception. Seul `main.ts` l'attrape.

## Où ajouter quoi

- **Une fonction du produit** : un sous-dossier de `src/core`, avec ses ports et ses tests à côté.
- **Un accès au disque, au réseau ou à un programme** : un port dans `src/core`, son adaptateur dans `src/adapters`, puis
  son branchement dans `src/cli/main.ts`.
- **Une erreur** : son nom dans `src/core/error-names.ts`. `tsc` et les tests réclament alors sa phrase, son scénario et sa
  ligne dans [CLI.md](CLI.md).

## Les tests

Ils sont à côté du code, dans `*.test.ts`. Ceux de `core` et de `cli` inventent une machine en mémoire. Ceux des
adaptateurs et de `main.ts` travaillent dans un dossier temporaire. Personnes, entreprises et chemins sont inventés.

## Les décisions

Elles sont dans [docs/ccgh-bridge/app/decisions](ccgh-bridge/app/decisions), et leurs raisons dans le brainstorm de
chaque itération.
````

- [ ] **Compléter** `CLAUDE.md`. Tout ce qui est au-dessus du bloc de ccgh devient :

```md
# dev-job-hunt

Une ligne de commande qui aide un développeur en France dans sa recherche d'emploi. TypeScript exécuté par Node 26, sans
étape de build, et pnpm 11.

## Données personnelles

**Ce dépôt est public.** CV, noms, adresses, numéros, candidatures, entreprises visées et chemins d'un poste n'entrent
jamais dans le code, les tests, les journaux, les spécifications, les tâches, les branches, les commits, les issues ni les
pull requests. Les exemples sont inventés.

La garde de `tools/guard` en refuse une partie avant chaque commit : ce hook local est la vraie barrière. La CI relance la
même garde, mais trop tard : la branche est déjà publique. Pour les secrets seulement, GitHub peut aussi refuser le push
(« push protection »). La garde ne voit pas tout : relire reste nécessaire. Ne jamais la contourner avec `--no-verify`.

## Commandes

- `pnpm run check` : tous les contrôles, à lancer avant de dire qu'un travail est fini
- `pnpm run check:test` : les tests seuls
- `pnpm run format` : remet le format en ordre
- `node src/cli/main.ts doctor` : l'outil lui-même

## Règles

- Un test qui échoue d'abord, puis le code qui le fait passer.
- Code et commentaires en anglais ; documentation et messages en français, dans `src/messages`.
- `src/core` ne fait pas d'I/O : lire [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) avant d'ajouter un fichier.
- Codes de sortie et noms d'erreur : [docs/CLI.md](docs/CLI.md), et nulle part ailleurs.
- Une dépendance ou un paquet dans `allowBuilds` se demande avant : [décision 001](docs/ccgh-bridge/app/decisions/001-pnpm-11-until-its-support-ends.md).
- Aucune version de moins de sept jours, même indirecte : [décision 002](docs/ccgh-bridge/app/decisions/002-the-tools-that-check-the-code.md).
```

- [ ] **Vérifier** : lancer chaque commande citée depuis une copie neuve, ouvrir chaque lien, comparer chaque phrase au code, puis
  `pnpm run check`. Pour la « push protection », cette commande doit répondre `enabled` :

```
gh api repos/tropi83/dev-job-hunt --jq .security_and_analysis.secret_scanning_push_protection.status
```

- [ ] **Commit**

```
git add README.md docs/ARCHITECTURE.md CLAUDE.md
```

```
git commit -m "Say how to install, run and extend the project"
```
