import { spawn } from "node:child_process";

/** Opens an address in the Google Chrome of the person. Nothing is said when it cannot. */
export function openPage(address: string): void {
  const [command, args] = openingCommand(process.platform, address);
  const child = spawn(command, args, {
    detached: process.platform !== "win32",
    stdio: "ignore",
    windowsHide: true,
  });
  // The address is also written in the terminal.
  child.on("error", () => undefined);
  child.unref();
}

/** Each system knows where Chrome is, except for Linux, where its name is always the same. */
export function openingCommand(
  platform: NodeJS.Platform,
  address: string,
): [string, string[]] {
  switch (platform) {
    case "win32":
      // The empty text is the title of a window: without it, `start` takes the next one for it.
      return ["cmd", ["/d", "/c", "start", "", "chrome", address]];
    case "darwin":
      return ["open", ["-a", "Google Chrome", address]];
    default:
      return ["google-chrome", [address]];
  }
}
