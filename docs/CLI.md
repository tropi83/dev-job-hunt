# La ligne de commande

```
node src/cli/main.ts <commande> [--json]
node src/cli/main.ts --help
```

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

## Noms d'erreur

| Nom                 | Code | Quand                                       |
| ------------------- | ---- | ------------------------------------------- |
| `unexpected`        | `1`  | une erreur que le programme n'a pas prévue  |
| `command-unknown`   | `2`  | la commande n'existe pas, ou elle manque    |
| `arguments-invalid` | `2`  | une option ou un argument n'est pas reconnu |

## Voir une erreur inattendue en entier

Le programme n'affiche que le type et le code système d'une erreur inattendue : son message contient souvent un
chemin, donc un nom. Avec la variable `DEV_JOB_HUNT_DEBUG=1`, il affiche aussi le message et la pile, sur la sortie
d'erreur. Le JSON ne les contient jamais, et la variable est ignorée en CI, où les journaux sont publics.
