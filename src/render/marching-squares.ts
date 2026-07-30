/**
 * Contour extraction by marching squares.
 *
 * Given a scalar field sampled on a regular grid, returns the line segments where the field
 * crosses a level. Pure geometry — it never touches a canvas, which is what makes it testable.
 *
 * Coordinates come back in *grid space*: `x` runs 0..cols-1 and `y` runs 0..rows-1, both
 * fractional. The caller scales them to pixels.
 */

export interface Segment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface ScalarField {
  /** Row-major, length `cols * rows`. */
  readonly values: readonly number[];
  readonly cols: number;
  readonly rows: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where along an edge the level sits. Falls back to the midpoint on a flat edge. */
function crossing(a: number, b: number, level: number): number {
  const delta = b - a;
  if (delta === 0) {
    return 0.5;
  }
  const t = (level - a) / delta;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

export function contourSegments(field: ScalarField, level: number): Segment[] {
  const { values, cols, rows } = field;
  if (cols < 2 || rows < 2) {
    return [];
  }
  if (values.length !== cols * rows) {
    throw new Error(`Field is ${values.length} values, expected ${cols * rows}`);
  }

  const segments: Segment[] = [];

  for (let row = 0; row < rows - 1; row += 1) {
    for (let col = 0; col < cols - 1; col += 1) {
      const topLeft = values[row * cols + col];
      const topRight = values[row * cols + col + 1];
      const bottomRight = values[(row + 1) * cols + col + 1];
      const bottomLeft = values[(row + 1) * cols + col];

      if (
        topLeft === undefined ||
        topRight === undefined ||
        bottomRight === undefined ||
        bottomLeft === undefined
      ) {
        continue;
      }

      const code =
        (topLeft > level ? 8 : 0) |
        (topRight > level ? 4 : 0) |
        (bottomRight > level ? 2 : 0) |
        (bottomLeft > level ? 1 : 0);

      if (code === 0 || code === 15) {
        continue;
      }

      const top: Point = { x: col + crossing(topLeft, topRight, level), y: row };
      const right: Point = { x: col + 1, y: row + crossing(topRight, bottomRight, level) };
      const bottom: Point = { x: col + crossing(bottomLeft, bottomRight, level), y: row + 1 };
      const left: Point = { x: col, y: row + crossing(topLeft, bottomLeft, level) };

      const push = (a: Point, b: Point): void => {
        segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
      };

      switch (code) {
        case 1:
        case 14:
          push(left, bottom);
          break;
        case 2:
        case 13:
          push(bottom, right);
          break;
        case 3:
        case 12:
          push(left, right);
          break;
        case 4:
        case 11:
          push(top, right);
          break;
        case 6:
        case 9:
          push(top, bottom);
          break;
        case 7:
        case 8:
          push(left, top);
          break;
        // The two saddles. Which pair of corners the contour wraps depends on the middle of
        // the cell, so ask it: without this the contour picks a side at random and the lines
        // visibly cross each other.
        case 5: {
          const centre = (topLeft + topRight + bottomRight + bottomLeft) / 4;
          if (centre > level) {
            push(left, top);
            push(bottom, right);
          } else {
            push(left, bottom);
            push(top, right);
          }
          break;
        }
        case 10: {
          const centre = (topLeft + topRight + bottomRight + bottomLeft) / 4;
          if (centre > level) {
            push(left, bottom);
            push(top, right);
          } else {
            push(left, top);
            push(bottom, right);
          }
          break;
        }
      }
    }
  }

  return segments;
}
