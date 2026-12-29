import { homedir } from "node:os";
import type { Environment } from "../core/data-dir/ports.ts";

export function readEnvironment(): Environment {
  return {
    platform: process.platform,
    homeDir: homedir(),
    variables: process.env,
  };
}
