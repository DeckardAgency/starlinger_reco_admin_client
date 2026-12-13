/**
 * A list of e-mail addresses typed into one text field: separated by commas,
 * semicolons or white space. Each address is trimmed and kept once (compared
 * case-insensitively, the first spelling kept); empty entries are dropped.
 */
export function parseEmailList(text: string | null | undefined): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const entry of (text ?? '').split(/[\s,;]+/)) {
    const address = entry.trim();
    const key = address.toLowerCase();
    if (address === '' || seen.has(key)) continue;
    seen.add(key);
    list.push(address);
  }
  return list;
}

/** The HTML5 e-mail pattern with a dot in the domain, as the API's Email constraint (html5 mode). */
const EMAIL = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export function isValidEmail(address: string): boolean {
  return address.length <= 255 && EMAIL.test(address);
}

/**
 * Why a list of addresses cannot be saved, naming the first bad entry; '' when it can.
 */
export function emailListError(list: string[], max: number): string {
  const invalid = list.find(address => !isValidEmail(address));
  if (invalid !== undefined) return `Not a valid e-mail address: ${invalid}`;
  if (list.length > max) return `At most ${max} addresses`;
  return '';
}
