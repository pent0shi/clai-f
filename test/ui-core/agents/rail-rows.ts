import { rotateText } from "../../../src/ui-core/rendering/rotated-text.js";

export const rotatedLabel = (label: string): readonly string[] => {
  const rows = rotateText(label);
  if (!rows) throw new Error(`no rotated form for ${label}`);
  return rows;
};

export function labelRow(rail: readonly string[], label: string): number {
  const glyphs = rotatedLabel(label);
  return rail.findIndex((_, row) => glyphs.every((glyph, offset) => rail[row + offset]?.includes(glyph)));
}

export function closeRow(rail: readonly string[], label: string): number {
  const row = labelRow(rail, label);
  return row < 0 ? row : row + rotatedLabel(label).length;
}
