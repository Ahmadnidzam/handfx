/**
 * The world dial: hand-driven switching for the portal worlds.
 * Two gestures, no numbers:
 *  1. Point: hold an index fingertip on a dial target for ~0.45s.
 *  2. Swipe: sweep an open palm fast left/right for prev/next.
 * The stage owns the DOM targets; this module owns the gesture math.
 */
import {
  FINGERTIPS,
  LM,
  type Pt,
  dist,
  handSize,
  palmCenter,
} from "./hand";

const HOLD_S = 0.45; // dwell time to confirm a point-select
const SWIPE_WIN = 0.18; // seconds of palm history considered
const SWIPE_COOL = 0.8; // seconds between swipe switches

export type DialUpdate = {
  hands: Pt[][];
  w: number;
  h: number;
  dt: number;
  /** True while a two-hand portal frame is active: dial is inert. */
  framing: boolean;
  active: number;
};

type PalmSample = { x: number; y: number; t: number };

export function createDial(count: number) {
  let centers: Pt[] = [];
  let radius = 26;
  let hover = -1;
  let progress = 0;
  let cool = 0;
  let swipeCool = 0;
  let clock = 0;
  const palmHist: PalmSample[][] = [[], []];

  const wrap = (i: number) => (i + count) % count;

  return {
    /** Target centers in canvas CSS pixels (measured from the DOM buttons). */
    setLayout(c: Pt[], r: number) {
      centers = c;
      radius = r;
    },

    getState() {
      return { hover, progress };
    },

    update(u: DialUpdate): { switchTo?: number } {
      clock += u.dt;
      cool = Math.max(0, cool - u.dt);
      swipeCool = Math.max(0, swipeCool - u.dt);
      const ev: { switchTo?: number } = {};

      /* ------------------------- point + hold ---------------------- */
      if (!u.framing && cool <= 0 && centers.length > 0) {
        let best = -1;
        let bestD = Number.POSITIVE_INFINITY;
        for (const hand of u.hands) {
          const tip = hand[LM.INDEX_TIP];
          for (let i = 0; i < centers.length; i++) {
            const d = dist(tip, centers[i]);
            if (d < bestD) {
              bestD = d;
              best = i;
            }
          }
        }
        if (best >= 0 && bestD < radius * 1.6) {
          if (hover !== best) {
            hover = best;
            progress = 0;
          }
          progress = Math.min(1, progress + u.dt / HOLD_S);
          if (progress >= 1) {
            progress = 0;
            cool = 0.5;
            if (best !== u.active) ev.switchTo = best;
          }
        } else {
          hover = -1;
          progress = Math.max(0, progress - u.dt * 3);
        }
      } else {
        hover = -1;
        progress = 0;
      }

      /* ------------------------- open-palm swipe ------------------- */
      for (let hi = 0; hi < 2; hi++) {
        const hist = palmHist[hi];
        const hand = u.hands[hi];
        if (!hand) {
          hist.length = 0;
          continue;
        }
        const palm = palmCenter(hand);
        const last = hist[hist.length - 1];
        // Hand identity can swap between frames: a huge jump means the
        // slot now tracks a different hand, so restart its history.
        if (last && Math.abs(palm.x - last.x) > u.w * 0.3) hist.length = 0;
        hist.push({ x: palm.x, y: palm.y, t: clock });
        while (hist.length > 0 && clock - hist[0].t > SWIPE_WIN) hist.shift();

        if (u.framing || swipeCool > 0 || hist.length < 3) continue;

        const size = handSize(hand);
        if (size <= 0) continue;
        let spread = 0;
        for (const tip of FINGERTIPS) {
          if (tip === LM.THUMB_TIP) continue;
          spread += dist(hand[tip], palm);
        }
        spread /= 4;
        const open = spread > size * 1.0;
        if (!open) continue;

        const a = hist[0];
        const b = hist[hist.length - 1];
        const span = b.t - a.t;
        if (span < 0.08) continue;
        const vx = (b.x - a.x) / span;
        const vy = (b.y - a.y) / span;
        if (Math.abs(vx) > u.w * 0.95 && Math.abs(vx) > Math.abs(vy) * 2.2) {
          ev.switchTo = wrap(u.active + (vx > 0 ? 1 : -1));
          swipeCool = SWIPE_COOL;
          hist.length = 0;
          hover = -1;
          progress = 0;
          break;
        }
      }

      return ev;
    },

    /** Fingertip cursor so pointing feels aimed. Skipped while framing. */
    drawCursor(ctx: CanvasRenderingContext2D, hands: Pt[][], framing: boolean) {
      if (framing) return;
      ctx.save();
      for (const hand of hands) {
        const p = hand[LM.INDEX_TIP];
        ctx.globalAlpha = hover >= 0 ? 0.95 : 0.55;
        ctx.fillStyle = hover >= 0 ? "#E5484D" : "#ECEAE4";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
  };
}
