# La ligne de commande

```
node src/cli/main.ts doctor [--json]
node src/cli/main.ts --help
```

`doctor` dit si l'outil est prêt. Il affiche le dossier de vos données et d'où il vient, sans jamais le créer.

Cette page est le seul endroit qui décrit les codes de sortie et les noms d'erreur. Un test la compare au code.

## Codes de sortie

Un code par famille. La cause exacte est dans le JSON.

| Code | Sens                             |
| ---- | -------------------------------- |
| `0`  | tout va bien                     |
| `1`  | erreur inattendue                |
| `2`  | commande ou option mal écrite    |
| `20` | la commande a trouvé un problème |

Node se réserve 1 et la plupart des codes de 3 à 14 : ceux du projet commencent à 20.

## Le JSON

Avec `--json`, la sortie standard ne contient que du JSON, sur une ligne :

```json
{ "schema": 1, "ok": false, "errors": ["command-unknown"] }
```

- `schema` change quand un champ disparaît ou change de sens. Un champ ajouté ne le change pas.
- `errors` contient des noms de la liste ci-dessous. Elle est vide quand `ok` vaut `true`.

`doctor` ajoute `dataDir`, avec `path` (le dossier), `source` (`variable` ou `system`) et `exists`. Le chemin contient
souvent votre nom : ne publiez pas cette sortie.

## Noms d'erreur

| Nom                     | Code | Quand                                                        |
| ----------------------- | ---- | ------------------------------------------------------------ |
| `unexpected`            | `1`  | une erreur que le programme n'a pas prévue                   |
| `command-unknown`       | `2`  | la commande n'existe pas, ou elle manque                     |
| `arguments-invalid`     | `2`  | une option ou un argument n'est pas reconnu                  |
| `data-dir-relative`     | `20` | le chemin du dossier de données n'est pas absolu             |
| `data-dir-in-git-repo`  | `20` | le dossier est dans un dépôt git, une fois ses liens résolus |
| `data-dir-not-a-folder` | `20` | ce chemin est un fichier, ou un lien qui ne mène nulle part  |
| `data-dir-not-writable` | `20` | le dossier existe, mais on ne peut pas y écrire              |

## Le dossier de données

| Système | Dossier                                                            |
| ------- | ------------------------------------------------------------------ |
| Windows | `%APPDATA%\dev-job-hunt`                                           |
| Linux   | `$XDG_DATA_HOME/dev-job-hunt`, sinon `~/.local/share/dev-job-hunt` |
| macOS   | `~/Library/Application Support/dev-job-hunt`                       |

La variable `DEV_JOB_HUNT_DATA_DIR` en choisit un autre, par un chemin absolu. Vide, elle ne compte pas.

Sous Windows, un programme lancé depuis certaines applications voit une copie privée de `%APPDATA%`. Si vos données
semblent absentes, comparez ce qu'affiche `doctor` dans un terminal, et choisissez un dossier avec la variable.

## Voir une erreur inattendue en entier

Le programme n'affiche que le type et le code système d'une erreur inattendue : son message contient souvent un
chemin, donc un nom. Avec la variable `DEV_JOB_HUNT_DEBUG=1`, il affiche aussi le message et la pile, sur la sortie
d'erreur. Le JSON ne les contient jamais, et la variable est ignorée en CI, où les journaux sont publics.
