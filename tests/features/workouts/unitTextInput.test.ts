import {
  parseDurationText,
  formatDurationInput,
  secondsToDurationDisplay,
} from "@/features/workouts/utils/durationInput";
import {
  beginUnitTextEdit,
  changeUnitText,
  endUnitTextEdit,
  unitTextDisplay,
  type UnitTextConfig,
  type UnitTextEditing,
} from "@/features/workouts/utils/unitTextInput";
import { resolveWeightText, weightToText } from "@/lib/units";

const poundsField: UnitTextConfig = {
  toText: (kg) => weightToText(kg, "lb"),
  parse: (text, snapshot) => resolveWeightText(text, "lb", [snapshot]),
};

const durationField: UnitTextConfig = {
  toText: secondsToDurationDisplay,
  parse: (text) => parseDurationText(text),
  formatText: formatDurationInput,
};

/** Types each string in turn, collecting every value committed along the way. */
function typeInto(
  editing: UnitTextEditing,
  inputs: string[],
  config: UnitTextConfig,
  commitWhileTyping: boolean,
): { editing: UnitTextEditing; commits: (number | null)[] } {
  const commits: (number | null)[] = [];
  let current = editing;
  for (const input of inputs) {
    const next = changeUnitText(current, input, config, commitWhileTyping);
    current = next.editing;
    if (next.commit) commits.push(next.commit.value);
  }
  return { editing: current, commits };
}

describe("unit text input (review M8)", () => {
  test("retyping the last digit of a converted weight keeps the stored kg", () => {
    // 60 kg reads "132.28" lb. Delete the 8 and type it again: the old row
    // re-derived the known value from "132.2" and drifted to 60.0012 kg.
    const editing = beginUnitTextEdit(60, poundsField);
    expect(editing.text).toBe("132.28");

    const typed = typeInto(editing, ["132.2", "132.28"], poundsField, true);
    // The intermediate value is committed live, then the retyped one resolves
    // back to the exact snapshot.
    expect(typed.commits).toHaveLength(2);
    expect(typed.commits[1]).toBe(60);

    const ended = endUnitTextEdit(typed.editing, 60, poundsField);
    expect(ended.commit).toBeNull();
  });

  test("focus then leave without typing writes nothing", () => {
    const editing = beginUnitTextEdit(60, poundsField);
    expect(endUnitTextEdit(editing, 60, poundsField)).toEqual({
      commit: null,
      settled: null,
    });
  });

  test("an empty duration commits null, and an untouched empty one writes nothing", () => {
    const empty = beginUnitTextEdit(null, durationField);
    expect(empty.text).toBe("");
    expect(endUnitTextEdit(empty, null, durationField).commit).toBeNull();

    const filled = beginUnitTextEdit(90, durationField);
    const cleared = typeInto(filled, [""], durationField, false);
    expect(endUnitTextEdit(cleared.editing, 90, durationField).commit).toEqual({
      value: null,
    });
  });

  test("without live commits, the value is committed exactly once on leaving", () => {
    const editing = beginUnitTextEdit(null, durationField);
    const typed = typeInto(editing, ["1", "13", "130"], durationField, false);
    expect(typed.commits).toEqual([]);
    expect(typed.editing.text).toBe("1:30");
    expect(endUnitTextEdit(typed.editing, null, durationField).commit).toEqual({
      value: 90,
    });
  });

  test("with live commits, leaving does not commit the same value again", () => {
    const editing = beginUnitTextEdit(null, durationField);
    const typed = typeInto(editing, ["1", "13", "130"], durationField, true);
    expect(typed.commits).toEqual([1, 13, 90]);
    expect(endUnitTextEdit(typed.editing, 13, durationField).commit).toBeNull();
  });

  test("the committed text stays shown until the stored value moves (review L10)", () => {
    const editing = beginUnitTextEdit(null, durationField);
    const typed = typeInto(editing, ["130"], durationField, false);
    const ended = endUnitTextEdit(typed.editing, null, durationField);
    expect(ended.settled).toEqual({ basis: null, value: 90 });

    // The write hasn't landed: the old stored value would read "", keep "1:30".
    expect(unitTextDisplay(null, ended.settled, null, durationField)).toBe(
      "1:30",
    );
    // It landed (or anything else changed the value): show the stored value.
    expect(unitTextDisplay(null, ended.settled, 90, durationField)).toBe(
      "1:30",
    );
    expect(unitTextDisplay(null, ended.settled, 45, durationField)).toBe("45");
  });

  test("while focused the field shows exactly what was typed", () => {
    const editing = beginUnitTextEdit(60, poundsField);
    const typed = typeInto(editing, ["13"], poundsField, false);
    expect(unitTextDisplay(typed.editing, null, 60, poundsField)).toBe("13");
  });
});
