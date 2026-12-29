import type { DataDirReport } from "../core/data-dir/check.ts";
import type { ErrorName } from "../core/error-names.ts";

/** One sentence for each error name: tsc refuses a missing one, and one too many. */
export const errorMessages = {
  unexpected: "Erreur inattendue",
  "command-unknown": "Commande inconnue.",
  "arguments-invalid": "Option ou argument non reconnu.",
  "data-dir-relative": "Le chemin du dossier de données doit être absolu.",
  "data-dir-in-git-repo":
    "Le dossier de données est dans un dépôt git, une fois ses liens résolus : il pourrait être publié.",
  "data-dir-not-a-folder":
    "Le dossier de données est un fichier, ou un lien qui ne mène nulle part.",
  "data-dir-not-writable": "Le dossier de données refuse l'écriture.",
} satisfies Record<ErrorName, string>;

export const seeHelp = "Pour voir l'aide : node src/cli/main.ts --help";

export const help = `Utilisation : node src/cli/main.ts <commande> [options]

Commandes :
  doctor    dit si l'outil est prêt, et où vivent vos données

Options :
  --json    écrit le résultat en JSON
  --help    affiche cette aide`;

export function doctorReport({
  path,
  source,
  exists,
  problem,
}: DataDirReport): string {
  const origin =
    source === "variable"
      ? "variable DEV_JOB_HUNT_DATA_DIR"
      : "dossier du système";
  const state = exists ? "existe" : "sera créé à la première écriture";
  return [
    `Dossier de données : ${path}`,
    `Origine : ${origin}`,
    ...(problem === null
      ? [`État : ${state}`, "Tout est prêt."]
      : [`Problème : ${errorMessages[problem]}`]),
  ].join("\n");
}
