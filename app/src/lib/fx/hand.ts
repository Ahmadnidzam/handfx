/** Shared geometry + landmark helpers for the HANDFX engine. */

export type Pt = { x: number; y: number };

/** MediaPipe hand landmark indices we care about. */
export const LM = {
  WRIST: 0,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_TIP: 20,
} as const;

export const FINGERTIPS = [4, 8, 12, 16, 20] as const;

/** Skeleton connections (21-point hand model). */
export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const lerpPt = (a: Pt, b: Pt, t: number): Pt => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
});

/** Palm center: average of wrist + the four finger MCP knuckles. */
export function palmCenter(hand: Pt[]): Pt {
  const ids = [LM.WRIST, LM.INDEX_MCP, LM.MIDDLE_MCP, LM.RING_MCP, LM.PINKY_MCP];
  let x = 0;
  let y = 0;
  for (const i of ids) {
    x += hand[i].x;
    y += hand[i].y;
  }
  return { x: x / ids.length, y: y / ids.length };
}

/** Scale-invariant hand size: wrist to middle knuckle. */
export function handSize(hand: Pt[]): number {
  return dist(hand[LM.WRIST], hand[LM.MIDDLE_MCP]);
}

/** True when thumb tip and index tip touch, relative to hand size. */
export function isPinching(hand: Pt[]): boolean {
  const s = handSize(hand);
  if (s <= 0) return false;
  return dist(hand[LM.THUMB_TIP], hand[LM.INDEX_TIP]) < s * 0.42;
}

/** Midpoint between thumb tip and index tip. */
export function pinchPoint(hand: Pt[]): Pt {
  return lerpPt(hand[LM.THUMB_TIP], hand[LM.INDEX_TIP], 0.5);
}

/** Order 4 points into a convex quad (by angle around the centroid). */
export function orderQuad(pts: Pt[]): Pt[] {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return [...pts].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  );
}

export function polygonArea(pts: Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}
