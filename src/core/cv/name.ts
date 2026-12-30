const longest = 60;

// Windows opens a device instead of a file under these names, even with an extension.
const keptByWindows = /^(?:con|prn|aux|nul|com\d|lpt\d)$/u;

/** Whether a CV or a theme can bear this name, which becomes the one of a file on every system. */
export function isName(text: string): boolean {
  return (
    text.length <= longest &&
    /^[a-z\d]+(?:-[a-z\d]+)*$/u.test(text) &&
    !keptByWindows.test(text)
  );
}
