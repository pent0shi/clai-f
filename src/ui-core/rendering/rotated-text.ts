const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  m: [".....", ".....", "####.", "#.#.#", "#.#.#", "#.#.#"],
  a: ["....", "....", ".###", "#..#", "#..#", ".###"],
  i: ["#", ".", "#", "#", "#", "#"],
  n: ["....", "....", "###.", "#..#", "#..#", "#..#"],
  s: ["....", "....", ".###", "##..", "..##", "###."],
  u: ["....", "....", "#..#", "#..#", "#..#", ".###"],
  b: ["#...", "#...", "###.", "#..#", "#..#", "###."],
  "-": ["...", "...", "...", "###", "...", "..."],
  0: [".##.", "#..#", "#..#", "#..#", "#..#", ".##."],
  1: [".#.", "##.", ".#.", ".#.", ".#.", "###"],
  2: [".##.", "#..#", "...#", ".##.", "#...", "####"],
  3: ["###.", "...#", ".##.", "...#", "...#", "###."],
  4: ["#..#", "#..#", "####", "...#", "...#", "...#"],
  5: ["####", "#...", "###.", "...#", "...#", "###."],
  6: [".##.", "#...", "###.", "#..#", "#..#", ".##."],
  7: ["####", "...#", "..#.", "..#.", ".#..", ".#.."],
  8: [".##.", "#..#", ".##.", "#..#", "#..#", ".##."],
  9: [".##.", "#..#", "#..#", ".###", "...#", ".##."],
};

const GLYPH_HEIGHT = 6;
const CELL_COLUMNS = 2;
const CELL_ROWS = 4;
const BRAILLE_BLANK = 0x2800;
const DOT_BITS = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]] as const;

export const ROTATED_TEXT_WIDTH = GLYPH_HEIGHT / CELL_COLUMNS;

function rotatedDots(text: string): readonly string[] | undefined {
  const rows: string[] = [];
  for (const char of text) {
    const glyph = GLYPHS[char];
    if (!glyph) return undefined;
    if (rows.length) rows.push("");
    for (let column = 0; column < glyph[0]!.length; column += 1) {
      rows.push(glyph.map((line) => line[column]!).reverse().join(""));
    }
  }
  return rows;
}

function brailleCell(dots: readonly string[], top: number, left: number): string {
  let code = BRAILLE_BLANK;
  DOT_BITS.forEach((bits, row) => bits.forEach((bit, column) => {
    if (dots[top + row]?.[left + column] === "#") code |= bit;
  }));
  return String.fromCharCode(code);
}

export function rotateText(text: string): readonly string[] | undefined {
  const dots = rotatedDots(text);
  if (!dots) return undefined;
  const height = Math.ceil(dots.length / CELL_ROWS);
  const offset = Math.floor((height * CELL_ROWS - dots.length) / 2);
  return Array.from({ length: height }, (_, row) =>
    Array.from({ length: ROTATED_TEXT_WIDTH }, (_, column) =>
      brailleCell(dots, row * CELL_ROWS - offset, column * CELL_COLUMNS)).join(""));
}
