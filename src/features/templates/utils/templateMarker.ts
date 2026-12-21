const LETTERS = 26;
const CHAR_CODE_A = 65;

/**
 * The letter marker for the template at `index`, spreadsheet-style: A-Z, then
 * AA, AB, ... - plain `65 + index` ran past "Z" into "[", "\" and "]".
 */
export function templateMarker(index: number): string {
  let remaining = Math.max(0, Math.floor(index));
  let marker = "";
  do {
    marker = String.fromCharCode(CHAR_CODE_A + (remaining % LETTERS)) + marker;
    remaining = Math.floor(remaining / LETTERS) - 1;
  } while (remaining >= 0);
  return marker;
}
