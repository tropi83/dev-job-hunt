---
title: pnpm 11 jusqu'à la fin de son support
date: 2026-12-29
status: accepted
supersedes: null
---

# pnpm 11 jusqu'à la fin de son support

## La question

pnpm est retenu plutôt que npm pour deux raisons : il ne lance pas le script d'installation d'une dépendance sans accord écrit,
et il refuse une dépendance que `package.json` ne déclare pas. Le dépôt est public, sa chaîne d'approvisionnement compte.

Depuis la version 12, le paquet `pnpm` de npm installe un exécutable natif, `@pnpm/exe.win32-x64`. Celui de la 12.31.0 n'est pas
signé (contrôlé le 2026-12-29). Smart App Control, sous Windows 11, peut bloquer un exécutable non signé.

## Ce qui est décidé

**pnpm 11.29.1**, installé par `npm install -g pnpm@11.29.1` et fixé par `packageManager` dans `package.json`. Cette version est en
JavaScript et tourne avec Node, dont l'exécutable est signé.

- Un paquet n'a le droit de lancer un script d'installation que s'il est inscrit dans `allowBuilds`, dans `pnpm-workspace.yaml`. Chaque
  inscription est une décision du propriétaire, prise avant et avec sa raison.
- `engineStrict: true` refuse une autre version de Node que celle du projet. Sans lui, `engines` ne fait qu'avertir.

## Quand rouvrir la question

**Avant le 30 avril 2027**, fin du support de pnpm 11 d'après la
[politique de sécurité de pnpm](https://github.com/pnpm/pnpm/blob/main/SECURITY.md), modifiée le 2026-12-14 et lue le 2026-12-29.

Les suites possibles : un pnpm 12 signé, ou un autre outil. **Désactiver Smart App Control n'en est pas une.**

## Ce qui est écarté

- **pnpm 12** : version courante, au support plus long, mais son exécutable n'est pas signé.
- **npm** : il laisse importer une dépendance non déclarée. La version fournie avec Node 26, 11.21.3, lance aussi les scripts d'installation
  en se contentant d'avertir (essayé le 2026-12-29). D'après sa documentation, npm 12 les bloque ; cela reste à essayer si l'on y revient.
