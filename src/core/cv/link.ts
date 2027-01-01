import type { ContactType, Text } from "./format.ts";

/** The address in the form that the PDF holds, or null when the link of a CV may not have it. */
export function readAddress(address: string): string | null {
  const url = URL.parse(address);
  switch (url?.protocol) {
    case "https:":
    case "http:":
      return isSite(url) ? url.href : null;
    case "mailto:":
      return isMail(url) ? url.href : null;
    case "tel:":
      return readPhone(url.href);
    default:
      return null;
  }
}

/** A name without a dot is one of the machine or of its network. */
function isSite({ hostname, username, password }: URL): boolean {
  return /[^.]\.[^.]/u.test(hostname) && username === "" && password === "";
}

/** One address, then a subject at most: nobody sees in a CV that a link adds a copy or a text. */
function isMail({ pathname, search, hash }: URL): boolean {
  return (
    /^[^\s@,;]+@[^\s@,;]+$/u.test(decodeAscii(pathname)) &&
    // A line break in the subject could start another field.
    /^(?:\?subject=(?:(?!%0[ad])[^&#])*)?$/iu.test(search + hash)
  );
}

/** As a mail program reads it. What separates two addresses is in ASCII: the rest stays encoded. */
function decodeAscii(text: string): string {
  return text.replace(/%[0-7][\da-f]/giu, (code) =>
    String.fromCharCode(Number.parseInt(code.slice(1), 16)),
  );
}

function readPhone(address: string): string | null {
  const phone = address.replace(/[\s.-]/gu, "");
  return /^tel:\+?\d{3,15}$/u.test(phone) ? phone : null;
}

/** The address that the text of a contact is, or null. One that is not whole is never completed. */
export function addressIn(type: ContactType, text: Text): string | null {
  const whole = wholeText(text);
  if (whole === null) return null;
  switch (type) {
    case "email":
      return /^[^\s@?#]+@[^\s@?#]+$/u.test(whole)
        ? readAddress(`mailto:${whole}`)
        : null;
    case "phone":
      return /^\+\d(?:[\s.-]*\d){7,14}$/u.test(whole)
        ? readAddress(`tel:${whole.replace(/\s/gu, "")}`)
        : null;
    case "url":
      return siteIn(whole);
    case "github":
      return siteIn(whole, "github.com");
    case "linkedin":
      return siteIn(whole, "linkedin.com");
    case "location":
      return null;
  }
}

/** A text on two lines is not an address. */
function wholeText(text: Text): string | null {
  if (typeof text === "string") return text.trim();
  let whole = "";
  for (const piece of text) {
    if (typeof piece === "string") whole += piece;
    else if ("bold" in piece) whole += piece.bold;
    else return null;
  }
  return whole.trim();
}

function siteIn(text: string, owner?: string): string | null {
  if (/[\s@]/u.test(text)) return null;
  const hasKind = /^https?:\/\//iu.test(text);
  const address = readAddress(hasKind ? text : `https://${text}`);
  if (address === null || owner === undefined) return address;
  const { hostname } = new URL(address);
  return hostname === owner || hostname.endsWith(`.${owner}`) ? address : null;
}
