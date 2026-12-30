/** The address in the form that the PDF holds, or null when the link of a CV may not have it. */
export function readAddress(address: string): string | null {
  const url = URL.parse(address);
  switch (url?.protocol) {
    case "https:":
    case "http:":
      return isSite(url) ? url.href : null;
    case "mailto:":
      return /^[^\s@]+@[^\s@]+$/u.test(url.pathname) ? url.href : null;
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

function readPhone(address: string): string | null {
  const phone = address.replace(/[\s.-]/gu, "");
  return /^tel:\+?\d{3,15}$/u.test(phone) ? phone : null;
}
