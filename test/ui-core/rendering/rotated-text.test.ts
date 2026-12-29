import { describe, expect, it } from "vitest";
import { ROTATED_TEXT_WIDTH, rotateText } from "../../../src/ui-core/rendering/rotated-text.js";

describe("rotateText", () => {
  it("turns text a quarter clockwise so it reads from top to bottom", () => {
    expect(rotateText("1")).toEqual(["⠗⠒⠓"]);
    expect(rotateText("-")).toEqual(["⠀⠇⠀"]);
    expect(rotateText("main")).toEqual(["⣒⣲⠀", "⢒⡊⠀", "⠧⠼⠀", "⠭⢭⠈", "⠒⠊⠀"]);
  });

  it("keeps every row the same width", () => {
    for (const label of ["main", "sub-12", "sub-34", "sub-5678", "sub-90"]) {
      for (const row of rotateText(label)!) expect(row).toHaveLength(ROTATED_TEXT_WIDTH);
    }
  });

  it("reports text it cannot draw", () => {
    expect(rotateText("sub?")).toBeUndefined();
  });
});
