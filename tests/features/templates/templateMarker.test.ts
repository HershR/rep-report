import { templateMarker } from "@/features/templates/utils/templateMarker";

// Review L13: `String.fromCharCode(65 + index)` marked the 27th template "[".
test.each([
  [0, "A"],
  [1, "B"],
  [25, "Z"],
  [26, "AA"],
  [27, "AB"],
  [51, "AZ"],
  [52, "BA"],
  [701, "ZZ"],
  [702, "AAA"],
])("template %i is marked %p", (index, marker) => {
  expect(templateMarker(index)).toBe(marker);
});

test("every marker is letters only", () => {
  for (let index = 0; index < 1000; index += 1) {
    expect(templateMarker(index)).toMatch(/^[A-Z]+$/);
  }
});
