/**
 * Minimal RFC 4180 CSV encoding for exports that people open in a
 * spreadsheet. Not a parser: CSV exports are one-way, restores use the JSON
 * backup.
 */

export type CsvCell = string | number | null;

// A text cell starting with one of these is run as a formula by Excel, Sheets
// and Numbers. Names here are user-typed (workouts, custom exercises, notes),
// so neutralise them with a leading apostrophe (the OWASP CSV-injection fix).
// Some spreadsheets show that apostrophe; a rare "'-Legs" beats running code.
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;
const NEEDS_QUOTING = /[",\r\n]/;

function encodeCell(cell: CsvCell): string {
  if (cell === null) return "";
  if (typeof cell === "number")
    return Number.isFinite(cell) ? String(cell) : "";

  const text = FORMULA_TRIGGER.test(cell) ? `'${cell}` : cell;
  return NEEDS_QUOTING.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * CRLF line endings per RFC 4180, and a byte-order mark so Excel reads the
 * file as UTF-8 instead of mangling accented exercise names.
 */
export function toCsv(
  header: readonly string[],
  rows: readonly CsvCell[][],
): string {
  const lines = [header, ...rows].map((row) => row.map(encodeCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
