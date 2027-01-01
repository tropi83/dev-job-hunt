import type { Sheet, TextBox } from "../browser.ts";
import type { Area } from "../theme/manifest.ts";
import { smallestScale } from "./format.ts";

/** Under this size, in points, a running text is too small to be read on paper. */
export const smallestPoints = 7.2;

export interface Fit {
  readonly scale: number;
  /** The size of the running text at this scale. */
  readonly points: number;
}

export type LengthProblem =
  /** `fit` is the largest scale that would do, or null when the text has to be shortened. */
  | { readonly name: "cv-too-long"; readonly fit: Fit | null }
  | { readonly name: "cv-text-too-small"; readonly points: number };

/** Whether every text is in its area, and large enough to be read. */
export async function checkLength(
  sheet: Sheet,
  scale: number,
  area: Area,
): Promise<LengthProblem | null> {
  const boxes = await sheet.measure(scale);
  if (!isInside(boxes, area)) {
    return { name: "cv-too-long", fit: await findFit(sheet, scale, area) };
  }
  const points = runningSize(boxes);
  return points < smallestPoints ? { name: "cv-text-too-small", points } : null;
}

/**
 * The largest scale under `from` that would do. One after the other, downwards: a text that wraps
 * does not shrink evenly.
 */
export async function findFit(
  sheet: Sheet,
  from: number,
  area: Area,
): Promise<Fit | null> {
  // In hundredths, because 0.01 cannot be added without an error.
  for (
    let step = Math.ceil(from * 100) - 1;
    step >= smallestScale * 100;
    step--
  ) {
    const scale = step / 100;
    const boxes = await sheet.measure(scale);
    const points = runningSize(boxes);
    if (points < smallestPoints) return null;
    if (isInside(boxes, area)) return { scale, points };
  }
  return null;
}

/** The smallest running text, or the smallest text when none is running. */
function runningSize(boxes: readonly TextBox[]): number {
  const running = boxes.filter((it) => it.running);
  const sizes = (running.length > 0 ? running : boxes).map(({ size }) => size);
  return Math.round(Math.min(...sizes) * 100) / 100;
}

function isInside(boxes: readonly TextBox[], area: Area): boolean {
  return boxes.every(
    ({ left, right, top, bottom }) =>
      left >= area.left &&
      right <= area.right &&
      top >= area.top &&
      bottom <= lowestBottom(area.bottom, left, right),
  );
}

/** The highest place that the bottom edge reaches between two sides. */
function lowestBottom(
  edge: Area["bottom"],
  left: number,
  right: number,
): number {
  const between = edge.filter(([x]) => x > left && x < right);
  return Math.min(
    bottomAt(edge, left),
    bottomAt(edge, right),
    ...between.map(([, y]) => y),
  );
}

/** The edge is flat before its first point and after its last one. */
function bottomAt(edge: Area["bottom"], x: number): number {
  const next = edge.find((point) => point[0] >= x);
  const previous = edge.findLast((point) => point[0] < x);
  if (next === undefined) return previous?.[1] ?? 0;
  if (previous === undefined) return next[1];
  const part = (x - previous[0]) / (next[0] - previous[0]);
  return previous[1] + part * (next[1] - previous[1]);
}
