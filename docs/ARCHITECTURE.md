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
