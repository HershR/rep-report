import { toCsv } from "@/features/backup/csv";

const BOM = "\uFEFF";

describe("toCsv", () => {
  test("starts with a BOM and ends every line with CRLF", () => {
    expect(toCsv(["Date", "Exercise"], [["2026-01-01", "Squat"]])).toBe(
      `${BOM}Date,Exercise\r\n2026-01-01,Squat\r\n`,
    );
    expect(toCsv(["Only header"], [])).toBe(`${BOM}Only header\r\n`);
  });

  test("numbers and nulls", () => {
    expect(
      toCsv(["a", "b", "c", "d", "e"], [[1.5, 0, -2, null, Number.NaN]]),
    ).toBe(`${BOM}a,b,c,d,e\r\n1.5,0,-2,,\r\n`);
    expect(toCsv(["a"], [[Number.POSITIVE_INFINITY]])).toBe(`${BOM}a\r\n\r\n`);
  });

  test("quotes cells containing commas, quotes or line breaks (RFC 4180)", () => {
    const csv = toCsv(
      ["n"],
      [["Squat, back"], ['He said "go"'], ["line1\nline2"], ["a\r\nb"]],
    );
    expect(csv).toBe(
      `${BOM}n\r\n"Squat, back"\r\n"He said ""go"""\r\n"line1\nline2"\r\n"a\r\nb"\r\n`,
    );
  });

  test.each([
    ["=SUM(A1:A9)", "'=SUM(A1:A9)"],
    ["+1", "'+1"],
    ["-Legs", "'-Legs"],
    ["@cmd", "'@cmd"],
    ["\tTabbed", "'\tTabbed"],
  ])("neutralises formula trigger %p", (input, expected) => {
    expect(toCsv(["x"], [[input]])).toBe(`${BOM}x\r\n${expected}\r\n`);
  });

  test("neutralises before quoting, so the apostrophe sits inside the quotes", () => {
    expect(toCsv(["x"], [['=HYPERLINK("http://evil","click")']])).toBe(
      `${BOM}x\r\n"'=HYPERLINK(""http://evil"",""click"")"\r\n`,
    );
    expect(toCsv(["x"], [["\r=1"]])).toBe(`${BOM}x\r\n"'\r=1"\r\n`);
  });

  test("header cells are encoded too, and inner triggers are left alone", () => {
    expect(toCsv(["=evil", "a=b"], [])).toBe(`${BOM}'=evil,a=b\r\n`);
  });
});
