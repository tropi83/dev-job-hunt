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
par ligne, dans le dossier que `doctor` affiche. Enregistrez-le en UTF-8, sinon la garde refuse le commit. Ce fichier
n'entre jamais dans le dépôt.

**La vraie barrière contre une fuite est ce hook, sur votre poste.** La CI relance la même garde, mais elle arrive après
la publication de la branche : ce qu'elle trouve est déjà public. Pour les secrets seulement, GitHub ajoute une barrière
avant la publication, sa [push protection](https://docs.github.com/code-security/concepts/secret-security/push-protection),
qui refuse le push. Rien d'autre n'arrête un nom, une adresse ou un CV.

## Contribuer

L'organisation du code est dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Le projet avance avec
[ccgh](https://github.com/Hova25/ccgh-bridge) : ses spécifications, ses tâches et ses décisions sont dans
[docs/ccgh-bridge](docs/ccgh-bridge).

## Licence

[MIT](LICENSE).
