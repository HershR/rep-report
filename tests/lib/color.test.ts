import { hslStringToRgb, withAlpha } from "@/lib/color";

describe("withAlpha", () => {
  test("turns a space-separated hsl token into legacy hsla", () => {
    expect(withAlpha("hsl(75 100% 60%)", 0.5)).toBe("hsla(75, 100%, 60%, 0.5)");
    expect(withAlpha("hsl( 240 7.3% 8.04% )", 1)).toBe(
      "hsla(240, 7.3%, 8.04%, 1)",
    );
  });

  test("leaves anything that isn't an hsl token alone", () => {
    expect(withAlpha("#ff0000", 0.5)).toBe("#ff0000");
  });
});

describe("hslStringToRgb", () => {
  test("converts hsl tokens to rgb", () => {
    expect(hslStringToRgb("hsl(0 100% 50%)")).toBe("rgb(255, 0, 0)");
    expect(hslStringToRgb("hsl(120 100% 25%)")).toBe("rgb(0, 128, 0)");
    expect(hslStringToRgb("hsl(240 100% 50%)")).toBe("rgb(0, 0, 255)");
    expect(hslStringToRgb("hsl(0 0% 100%)")).toBe("rgb(255, 255, 255)");
    expect(hslStringToRgb("hsl(75 100% 60%)")).toBe("rgb(204, 255, 51)");
  });

  test("leaves anything that isn't an hsl token alone", () => {
    expect(hslStringToRgb("rgb(1, 2, 3)")).toBe("rgb(1, 2, 3)");
  });
});
