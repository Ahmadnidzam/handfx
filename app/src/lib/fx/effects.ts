/**
 * HANDFX portal engine. One gesture (frame a quad with both hands), five
 * worlds rendered inside the framed window. Pure canvas 2D, driven each frame
 * by hand landmarks already mapped into canvas pixel space (mirrored,
 * cover-fit). One accent (#E5484D) + bone white for all chrome; world
 * interiors are treated as imagery and may carry their own color.
 */
import {
  LM,
  type Pt,
  lerpPt,
  orderQuad,
  polygonArea,
} from "./hand";

export const ACCENT = "#E5484D";
export const BONE = "#ECEAE4";

export type WorldId = "xray" | "heat" | "glitch" | "pixel" | "echo";

export type World = {
  id: WorldId;
  /** Short label for the on-stage dial. */
  label: string;
  /** Display name for sections + HUD. */
  name: string;
  /** One-line description used on the page. */
  blurb: string;
};

export const WORLDS: World[] = [
  {
    id: "xray",
    label: "XRAY",
    name: "X-Ray",
    blurb:
      "The world inverted. Light flips to negative, a red wash settles in, scanlines roll.",
  },
  {
    id: "heat",
    label: "HEAT",
    name: "Thermal",
    blurb:
      "A thermal read of the room. Cold blues climb through magenta and orange into burning white.",
  },
  {
    id: "glitch",
    label: "GLCH",
    name: "Glitch",
    blurb:
      "A broken signal. The feed tears into slices, jitters sideways, and snaps back in bursts.",
  },
  {
    id: "pixel",
    label: "PIXL",
    name: "Pixel",
    blurb:
      "An 8-bit dimension. The feed collapses into fat pixels on a hard retro grid.",
  },
  {
    id: "echo",
    label: "ECHO",
    name: "Echo",
    blurb:
      "A window into a moment ago. The portal replays the feed about half a second late, ghosts trailing behind.",
  },
];

export type Frame = {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  t: number; // seconds since start
  dt: number; // seconds since last frame
  hands: Pt[][]; // canvas-space landmarks per detected hand
  reduced: boolean; // prefers-reduced-motion
};

/**
 * Blit callback provided by the stage: draws any source mirrored + cover-fit
 * over the full canvas, exactly like the base camera feed, optionally shifted
 * horizontally by `ox` canvas pixels. Returns the screen-space rect it drew.
 */
export type Blit = (
  src: CanvasImageSource,
  sw: number,
  sh: number,
  ox?: number,
) => { dx: number; dy: number; dw: number; dh: number };

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */

type Buf = { cv: HTMLCanvasElement; ctx: CanvasRenderingContext2D; w: number; h: number };

function ensureBuf(ref: { buf: Buf | null }, video: HTMLVideoElement, maxW: number): Buf | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw === 0 || vh === 0) return null;
  const w = Math.min(maxW, vw);
  const h = Math.max(1, Math.round((vh / vw) * w));
  if (!ref.buf || ref.buf.w !== w || ref.buf.h !== h) {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ref.buf = { cv, ctx, w, h };
  }
  return ref.buf;
}

/** Pulsing index-tip rings shown while no portal is framed. */
function tipCues(f: Frame): void {
  const { ctx, hands, t } = f;
  ctx.save();
  for (const hand of hands) {
    const p = hand[LM.INDEX_TIP];
    ctx.strokeStyle = BONE;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    const r = 7 + Math.sin(t * 5) * 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* world renderers (called with the quad already clipped)              */
/* ------------------------------------------------------------------ */

/** XRAY: inverted feed + red wash + rolling scanlines. */
function renderXray(f: Frame, video: HTMLVideoElement, blit: Blit): void {
  const { ctx, t } = f;
  blit(video, video.videoWidth, video.videoHeight);
  ctx.globalCompositeOperation = "difference";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, f.w, f.h);
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = ACCENT;
  ctx.fillRect(0, 0, f.w, f.h);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 0.13;
  ctx.fillStyle = "#000000";
  const step = 6;
  const off = f.reduced ? 0 : (t * 40) % step;
  for (let y = -step + off; y < f.h; y += step) ctx.fillRect(0, y, f.w, 2);
  ctx.globalAlpha = 1;
}

/** HEAT: luminance mapped through a thermal palette on a small buffer. */
function makeHeat() {
  const ref: { buf: Buf | null } = { buf: null };
  let lut: Uint8ClampedArray | null = null;

  const buildLut = () => {
    const stops: [number, [number, number, number]][] = [
      [0, [8, 12, 42]],
      [0.3, [64, 18, 120]],
      [0.52, [190, 36, 96]],
      [0.72, [248, 110, 32]],
      [0.88, [255, 208, 74]],
      [1, [255, 250, 235]],
    ];
    const out = new Uint8ClampedArray(256 * 3);
    for (let i = 0; i < 256; i++) {
      const v = i / 255;
      let a = stops[0];
      let b = stops[stops.length - 1];
      for (let s = 0; s < stops.length - 1; s++) {
        if (v >= stops[s][0] && v <= stops[s + 1][0]) {
          a = stops[s];
          b = stops[s + 1];
          break;
        }
      }
      const span = Math.max(1e-6, b[0] - a[0]);
      const k = (v - a[0]) / span;
      out[i * 3] = a[1][0] + (b[1][0] - a[1][0]) * k;
      out[i * 3 + 1] = a[1][1] + (b[1][1] - a[1][1]) * k;
      out[i * 3 + 2] = a[1][2] + (b[1][2] - a[1][2]) * k;
    }
    return out;
  };

  return {
    reset() {
      ref.buf = null;
    },
    render(f: Frame, video: HTMLVideoElement, blit: Blit): void {
      const buf = ensureBuf(ref, video, 176);
      if (!buf) return;
      if (!lut) lut = buildLut();
      buf.ctx.drawImage(video, 0, 0, buf.w, buf.h);
      const img = buf.ctx.getImageData(0, 0, buf.w, buf.h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
        d[i] = lut[lum * 3];
        d[i + 1] = lut[lum * 3 + 1];
        d[i + 2] = lut[lum * 3 + 2];
      }
      buf.ctx.putImageData(img, 0, 0);
      f.ctx.imageSmoothingEnabled = true;
      blit(buf.cv, buf.w, buf.h);
      // Slow scan sweep so the read feels live.
      if (!f.reduced) {
        const y = ((f.t * 0.22) % 1) * f.h;
        f.ctx.save();
        f.ctx.globalCompositeOperation = "lighter";
        f.ctx.globalAlpha = 0.06;
        f.ctx.fillStyle = "#ffffff";
        f.ctx.fillRect(0, y - 9, f.w, 18);
        f.ctx.globalAlpha = 0.16;
        f.ctx.fillRect(0, y, f.w, 2);
        f.ctx.restore();
      }
    },
  };
}

/** GLITCH: sliced, jittering feed with periodic bursts. */
function makeGlitch() {
  const ref: { buf: Buf | null } = { buf: null };
  let nextBurst = 0;
  let burstUntil = 0;
  let slices: { y: number; h: number; ox: number }[] = [];
  let nextSlice = 0;

  return {
    reset() {
      ref.buf = null;
      nextBurst = 0;
      burstUntil = 0;
      slices = [];
      nextSlice = 0;
    },
    render(f: Frame, video: HTMLVideoElement, blit: Blit): void {
      const { ctx, t } = f;
      const buf = ensureBuf(ref, video, 480);
      if (!buf) return;
      buf.ctx.drawImage(video, 0, 0, buf.w, buf.h);

      if (!f.reduced && t >= nextBurst) {
        burstUntil = t + 0.12 + Math.random() * 0.16;
        nextBurst = t + 1.4 + Math.random() * 1.7;
      }
      const inBurst = !f.reduced && t < burstUntil;
      const intensity = f.reduced ? 0.16 : inBurst ? 1 : 0.32;

      // Re-roll the slice set at a bounded rate so it shimmers, not strobes.
      const rate = f.reduced ? 0.35 : inBurst ? 0.03 : 0.09;
      if (t >= nextSlice) {
        nextSlice = t + rate;
        const n = inBurst ? 7 : 3;
        slices = Array.from({ length: n }, () => ({
          y: Math.random() * f.h,
          h: (0.02 + Math.random() * 0.08) * f.h,
          ox: (Math.random() - 0.5) * f.w * 0.14,
        }));
      }

      blit(buf.cv, buf.w, buf.h);
      for (const s of slices) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, s.y, f.w, s.h);
        ctx.clip();
        blit(buf.cv, buf.w, buf.h, s.ox * intensity);
        ctx.restore();
      }

      // Thin inverted bands + white ticks only during bursts.
      if (inBurst) {
        ctx.save();
        ctx.globalCompositeOperation = "difference";
        ctx.fillStyle = "#ffffff";
        const bands = 1 + (Math.random() < 0.5 ? 1 : 0);
        for (let i = 0; i < bands; i++) {
          ctx.fillRect(0, Math.random() * f.h, f.w, 2 + Math.random() * 3);
        }
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = BONE;
        for (let i = 0; i < 24; i++) {
          ctx.fillRect(Math.random() * f.w, Math.random() * f.h, 2, 1);
        }
        ctx.restore();
      }
    },
  };
}

/** PIXEL: posterized chunky pixels + retro grid. */
function makePixel() {
  const ref: { buf: Buf | null } = { buf: null };

  return {
    reset() {
      ref.buf = null;
    },
    render(f: Frame, video: HTMLVideoElement, blit: Blit): void {
      const { ctx } = f;
      const buf = ensureBuf(ref, video, 72);
      if (!buf) return;
      buf.ctx.drawImage(video, 0, 0, buf.w, buf.h);
      const img = buf.ctx.getImageData(0, 0, buf.w, buf.h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = Math.round((d[i] / 255) * 4) * 63.75;
        d[i + 1] = Math.round((d[i + 1] / 255) * 4) * 63.75;
        d[i + 2] = Math.round((d[i + 2] / 255) * 4) * 63.75;
      }
      buf.ctx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const m = blit(buf.cv, buf.w, buf.h);
      ctx.imageSmoothingEnabled = true;

      const pitchX = m.dw / buf.w;
      const pitchY = m.dh / buf.h;
      if (pitchX >= 4) {
        ctx.save();
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = "#000000";
        const x0 = Math.max(0, m.dx);
        const x1 = Math.min(f.w, m.dx + m.dw);
        const y0 = Math.max(0, m.dy);
        const y1 = Math.min(f.h, m.dy + m.dh);
        for (let x = m.dx; x <= m.dx + m.dw; x += pitchX) {
          if (x >= x0 && x <= x1) ctx.fillRect(x, y0, 1, y1 - y0);
        }
        for (let y = m.dy; y <= m.dy + m.dh; y += pitchY) {
          if (y >= y0 && y <= y1) ctx.fillRect(x0, y, x1 - x0, 1);
        }
        ctx.restore();
      }
    },
  };
}

/** ECHO: replays the feed ~half a second late, with ghost trails. */
function makeEcho() {
  const N = 16;
  const CAP_W = 288;
  let frames: Buf[] = [];
  let idx = 0;
  let filled = 0;
  let tick = 0;

  const ensure = (video: HTMLVideoElement): boolean => {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (vw === 0 || vh === 0) return false;
    const w = Math.min(CAP_W, vw);
    const h = Math.max(1, Math.round((vh / vw) * w));
    if (frames.length !== N || frames[0].w !== w || frames[0].h !== h) {
      frames = [];
      for (let i = 0; i < N; i++) {
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const c = cv.getContext("2d");
        if (!c) return false;
        frames.push({ cv, ctx: c, w, h });
      }
      idx = 0;
      filled = 0;
    }
    return true;
  };

  return {
    reset() {
      frames = [];
      idx = 0;
      filled = 0;
      tick = 0;
    },
    /** Keep recording history even while the portal is closed. */
    capture(video: HTMLVideoElement): void {
      if (!ensure(video)) return;
      tick++;
      if (tick % 2 !== 0) return;
      const b = frames[idx];
      b.ctx.drawImage(video, 0, 0, b.w, b.h);
      idx = (idx + 1) % N;
      filled = Math.min(N, filled + 1);
    },
    render(f: Frame, video: HTMLVideoElement, blit: Blit): void {
      const { ctx } = f;
      if (filled < N) {
        // History still filling: show the live feed dimmed while it syncs.
        blit(video, video.videoWidth, video.videoHeight);
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = "#0B0F0E";
        ctx.fillRect(0, 0, f.w, f.h);
        ctx.restore();
        return;
      }
      const oldest = frames[idx]; // next overwrite slot = oldest frame
      blit(oldest.cv, oldest.w, oldest.h);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const g1 = frames[(idx + N - 5) % N];
      ctx.globalAlpha = 0.3;
      blit(g1.cv, g1.w, g1.h);
      const g2 = frames[(idx + N - 10) % N];
      ctx.globalAlpha = 0.16;
      blit(g2.cv, g2.w, g2.h);
      ctx.restore();
    },
  };
}

/* ------------------------------------------------------------------ */
/* engine: portal core + pluggable worlds                              */
/* ------------------------------------------------------------------ */

export function createEngine() {
  let corners: Pt[] | null = null; // smoothed quad
  let energy = 0; // 0..1 open amount
  let flashAmt = 0; // white pulse on world switch

  const heat = makeHeat();
  const glitch = makeGlitch();
  const pixel = makePixel();
  const echo = makeEcho();

  return {
    resetAll() {
      corners = null;
      energy = 0;
      flashAmt = 0;
      heat.reset();
      glitch.reset();
      pixel.reset();
      echo.reset();
    },

    /** Called by the stage when the active world changes. */
    flash() {
      flashAmt = 1;
    },

    step(
      world: WorldId,
      f: Frame,
      video: HTMLVideoElement | null,
      blit: Blit,
    ): { framing: boolean } {
      const { ctx, dt, hands } = f;

      // Echo keeps recording while selected so the past exists on open.
      if (world === "echo" && video) echo.capture(video);

      let target: Pt[] | null = null;
      if (hands.length >= 2) {
        const raw = [
          hands[0][LM.THUMB_TIP],
          hands[0][LM.INDEX_TIP],
          hands[1][LM.THUMB_TIP],
          hands[1][LM.INDEX_TIP],
        ];
        const quad = orderQuad(raw);
        if (polygonArea(quad) > f.w * f.h * 0.004) target = quad;
      }

      const k = 1 - Math.exp(-dt * 12);
      if (target) {
        energy = Math.min(1, energy + dt * 3.2);
        corners = corners
          ? corners.map((c, i) => lerpPt(c, target[i], k))
          : target.map((p) => ({ ...p }));
      } else {
        energy = Math.max(0, energy - dt * 2.4);
        if (energy <= 0.01) corners = null;
      }
      flashAmt = f.reduced ? 0 : Math.max(0, flashAmt - dt * 3);

      if (!corners || energy <= 0.01) {
        tipCues(f);
        return { framing: false };
      }

      // Shrink toward centroid while opening/closing.
      const cx = corners.reduce((s, p) => s + p.x, 0) / 4;
      const cy = corners.reduce((s, p) => s + p.y, 0) / 4;
      const q = corners.map((p) => ({
        x: cx + (p.x - cx) * energy,
        y: cy + (p.y - cy) * energy,
      }));

      const path = () => {
        ctx.beginPath();
        ctx.moveTo(q[0].x, q[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(q[i].x, q[i].y);
        ctx.closePath();
      };

      // 1. The active world, inside the frame.
      ctx.save();
      path();
      ctx.clip();
      if (video && video.videoWidth > 0) {
        switch (world) {
          case "xray":
            renderXray(f, video, blit);
            break;
          case "heat":
            heat.render(f, video, blit);
            break;
          case "glitch":
            glitch.render(f, video, blit);
            break;
          case "pixel":
            pixel.render(f, video, blit);
            break;
          case "echo":
            echo.render(f, video, blit);
            break;
        }
      }
      if (flashAmt > 0) {
        ctx.globalAlpha = flashAmt * 0.4;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, f.w, f.h);
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      // 2. Frame stroke + corner ticks (shared chrome, brand red).
      ctx.save();
      ctx.globalAlpha = energy;
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2;
      ctx.shadowColor = ACCENT;
      ctx.shadowBlur = 14;
      path();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = BONE;
      ctx.lineWidth = 2.5;
      for (const p of q) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      return { framing: target !== null };
    },
  };
}
