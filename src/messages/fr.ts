import type { ErrorName } from "../core/error-names.ts";

/** One sentence for each error name: tsc refuses a missing one, and one too many. */
export const errorMessages = {
  unexpected: "Erreur inattendue",
  "command-unknown": "Commande inconnue.",
  "arguments-invalid": "Option ou argument non reconnu.",
} satisfies Record<ErrorName, string>;

export const seeHelp = "Pour voir l'aide : node src/cli/main.ts --help";

export const help = `Utilisation : node src/cli/main.ts <commande> [options]

Options :
  --json    écrit le résultat en JSON
  --help    affiche cette aide`;
