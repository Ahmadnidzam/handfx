/**
 * The HANDFX stage: webcam viewfinder + on-device hand tracking + the portal
 * engine. Fully client-side; SSR renders only the idle chrome. No pixels ever
 * leave the visitor's device.
 *
 * World switching is hand-driven: hold an index fingertip on a dial dot, or
 * swipe an open palm sideways. The dots are also tappable, and hidden
 * left/right arrow keys exist for keyboard access.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ACCENT,
  BONE,
  WORLDS,
  createEngine,
  type Blit,
  type Frame,
} from "../../lib/fx/effects";
import { createDial } from "../../lib/fx/dial";
import type { Pt } from "../../lib/fx/hand";
import { BrandMark } from "./Sections";

const MP_VERSION = "0.10.14";
const WASM_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const RING_R = 19;
const RING_C = 2 * Math.PI * RING_R;
const HINT = "Point and hold a dot, or swipe an open palm";

type Phase = "idle" | "starting" | "live" | "denied" | "error";

type LandmarkerLike = {
  detectForVideo(
    video: HTMLVideoElement,
    ts: number,
  ): { landmarks: { x: number; y: number; z: number }[][] };
  close(): void;
};

/* ------------------------------------------------------------------ */
/* bespoke CTA: shutter button (Start camera)                          */
/* ------------------------------------------------------------------ */

function StartCameraButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="group inline-flex items-center gap-3 rounded-full border border-[#3a423d] bg-[#101614]/80 py-3 pl-4 pr-6 backdrop-blur transition-transform duration-150 hover:border-[#ECEAE4]/60 active:scale-[0.98] disabled:opacity-60"
    >
      <span className="relative flex h-6 w-6 items-center justify-center rounded-full border border-[#ECEAE4]/70">
        <span className="h-2.5 w-2.5 rounded-full bg-[#E5484D] transition-transform duration-150 group-hover:scale-125 group-active:scale-90" />
      </span>
      <span className="font-medium tracking-tight text-[#ECEAE4]">
        {busy ? "Opening camera" : "Start camera"}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* bespoke CTA: save frame                                             */
/* ------------------------------------------------------------------ */

function SaveFrameButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#97A09A] transition-colors hover:text-[#ECEAE4] active:text-[#E5484D]"
    >
      <span className="pointer-events-none absolute left-0 top-0 h-2 w-2 border-l border-t border-[#ECEAE4]/0 transition-all duration-150 group-hover:border-[#ECEAE4]/70 group-active:translate-x-0.5 group-active:translate-y-0.5" />
      <span className="pointer-events-none absolute bottom-0 right-0 h-2 w-2 border-b border-r border-[#ECEAE4]/0 transition-all duration-150 group-hover:border-[#ECEAE4]/70 group-active:-translate-x-0.5 group-active:-translate-y-0.5" />
      Save frame
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* stage                                                               */
/* ------------------------------------------------------------------ */

export function Stage() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<LandmarkerLike | null>(null);
  const engineRef = useRef(createEngine());
  const dialRef = useRef(createDial(WORLDS.length));
  const dialWrapRef = useRef<HTMLDivElement | null>(null);
  const dialBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const ringRefs = useRef<(SVGCircleElement | null)[]>([]);
  const rafRef = useRef(0);
  const pointerRef = useRef<Pt>({ x: -1000, y: -1000 });
  const worldRef = useRef(0);
  const phaseRef = useRef<Phase>("idle");
  const reducedRef = useRef(false);
  const hudRef = useRef({ fps: 0, hands: 0 });
  const dotsRef = useRef<{ x: number; y: number; vx: number; vy: number }[]>([]);

  const [phase, setPhase] = useState<Phase>("idle");
  const [worldIdx, setWorldIdx] = useState(0);
  const [tracking, setTracking] = useState(false);
  const [hud, setHud] = useState({ fps: 0, hands: 0 });
  const [errMsg, setErrMsg] = useState("");

  phaseRef.current = phase;
  worldRef.current = worldIdx;

  const switchWorld = (i: number) => {
    const n = ((i % WORLDS.length) + WORLDS.length) % WORLDS.length;
    if (n === worldRef.current) return;
    worldRef.current = n;
    setWorldIdx(n);
    engineRef.current.flash();
  };

  /** Measure the DOM dial dots into canvas space for fingertip hit tests. */
  const measureDial = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const wr = wrap.getBoundingClientRect();
    const centers: Pt[] = [];
    let r = 22;
    for (const btn of dialBtnRefs.current) {
      if (!btn) return;
      const b = btn.getBoundingClientRect();
      centers.push({ x: b.left - wr.left + b.width / 2, y: b.top - wr.top + b.height / 2 });
      r = b.width / 2;
    }
    if (centers.length === WORLDS.length) dialRef.current.setLayout(centers, r);
  }, []);

  /* -------------------------------- render loop ------------------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = mq.matches;
    const onMq = () => {
      reducedRef.current = mq.matches;
    };
    mq.addEventListener("change", onMq);

    let cw = 0;
    let ch = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cw = wrap.clientWidth;
      ch = wrap.clientHeight;
      canvas.width = Math.max(1, Math.round(cw * dpr));
      canvas.height = Math.max(1, Math.round(ch * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      measureDial();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // Idle constellation dots.
    const seedDots = () => {
      const n = Math.round(Math.min(90, (cw * ch) / 16000));
      dotsRef.current = Array.from({ length: n }, () => ({
        x: Math.random() * cw,
        y: Math.random() * ch,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 14,
      }));
    };
    seedDots();

    const start = performance.now();
    let last = start;
    let fpsEma = 0;
    let hudLast = 0;

    const drawIdle = (t: number, dt: number) => {
      ctx.clearRect(0, 0, cw, ch);
      const dots = dotsRef.current;
      const ptr = pointerRef.current;
      const moving = !reducedRef.current;
      for (const d of dots) {
        if (moving) {
          const ddx = ptr.x - d.x;
          const ddy = ptr.y - d.y;
          const dd = Math.hypot(ddx, ddy);
          if (dd < 220 && dd > 1) {
            d.vx += (ddx / dd) * 26 * dt;
            d.vy += (ddy / dd) * 26 * dt;
          }
          d.vx *= 1 - 0.25 * dt;
          d.vy *= 1 - 0.25 * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          if (d.x < 0 || d.x > cw) d.vx *= -1;
          if (d.y < 0 || d.y > ch) d.vy *= -1;
          d.x = Math.max(0, Math.min(cw, d.x));
          d.y = Math.max(0, Math.min(ch, d.y));
        }
      }
      ctx.lineWidth = 1;
      for (let i = 0; i < dots.length; i++) {
        for (let j = i + 1; j < dots.length; j++) {
          const a = dots[i];
          const b = dots[j];
          const dd = Math.hypot(a.x - b.x, a.y - b.y);
          if (dd < 90) {
            ctx.globalAlpha = (1 - dd / 90) * 0.22;
            ctx.strokeStyle = BONE;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      for (const d of dots) {
        const nearPtr = Math.hypot(ptr.x - d.x, ptr.y - d.y) < 110;
        ctx.globalAlpha = nearPtr ? 0.95 : 0.5;
        ctx.fillStyle = nearPtr ? ACCENT : BONE;
        ctx.beginPath();
        ctx.arc(d.x, d.y, nearPtr ? 2.2 : 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      void t;
    };

    const drawLive = (t: number, dt: number) => {
      const video = videoRef.current;
      ctx.fillStyle = "#0B0F0E";
      ctx.fillRect(0, 0, cw, ch);

      // Draws any source mirrored + cover-fit, like the base feed.
      const blit: Blit = (src, sw, sh, ox = 0) => {
        const scale = Math.max(cw / sw, ch / sh);
        const dw = sw * scale;
        const dh = sh * scale;
        const dx = (cw - dw) / 2;
        const dy = (ch - dh) / 2;
        ctx.save();
        ctx.translate(ox, 0);
        ctx.translate(cw, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(src, dx, dy, dw, dh);
        ctx.restore();
        return { dx, dy, dw, dh };
      };

      if (video && video.readyState >= 2 && video.videoWidth > 0) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const m = blit(video, vw, vh);

        // subtle vignette so HUD text stays readable
        const g = ctx.createLinearGradient(0, 0, 0, ch);
        g.addColorStop(0, "rgba(11,15,14,0.45)");
        g.addColorStop(0.2, "rgba(11,15,14,0)");
        g.addColorStop(0.8, "rgba(11,15,14,0)");
        g.addColorStop(1, "rgba(11,15,14,0.55)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, cw, ch);

        let hands: Pt[][] = [];
        const lmk = landmarkerRef.current;
        if (lmk) {
          try {
            const res = lmk.detectForVideo(video, performance.now());
            hands = res.landmarks.map((hand) =>
              hand.map((p) => ({
                x: cw - (m.dx + p.x * m.dw),
                y: m.dy + p.y * m.dh,
              })),
            );
          } catch {
            /* one bad frame is fine */
          }
        }

        const frame: Frame = {
          ctx,
          w: cw,
          h: ch,
          t,
          dt,
          hands,
          reduced: reducedRef.current,
        };
        const res = engineRef.current.step(
          WORLDS[worldRef.current].id,
          frame,
          video,
          blit,
        );

        const ev = dialRef.current.update({
          hands,
          w: cw,
          h: ch,
          dt,
          framing: res.framing,
          active: worldRef.current,
        });
        if (ev.switchTo != null) switchWorld(ev.switchTo);
        dialRef.current.drawCursor(ctx, hands, res.framing);

        // Imperative dial feedback: ring fill + dim while framing.
        const ds = dialRef.current.getState();
        ringRefs.current.forEach((c, i) => {
          if (!c) return;
          const p = i === ds.hover ? ds.progress : 0;
          c.style.strokeDashoffset = String(RING_C * (1 - p));
        });
        if (dialWrapRef.current) {
          dialWrapRef.current.style.opacity = res.framing ? "0.3" : "1";
        }

        hudRef.current.hands = hands.length;
      }
    };

    const loop = (nowMs: number) => {
      rafRef.current = requestAnimationFrame(loop);
      const t = (nowMs - start) / 1000;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - last) / 1000));
      last = nowMs;

      if (phaseRef.current === "live") drawLive(t, dt);
      else drawIdle(t, dt);

      fpsEma = fpsEma * 0.92 + (1 / dt) * 0.08;
      hudRef.current.fps = Math.round(fpsEma);
      if (nowMs - hudLast > 250) {
        hudLast = nowMs;
        setHud({ ...hudRef.current });
      }
    };
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      mq.removeEventListener("change", onMq);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* --------------------- dial measurement on go-live --------------- */
  useEffect(() => {
    if (phase !== "live") return;
    const id = requestAnimationFrame(() => requestAnimationFrame(measureDial));
    return () => cancelAnimationFrame(id);
  }, [phase, measureDial]);

  /* -------------------------------- teardown ---------------------- */
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  /* --------------------- keyboard (hidden a11y) -------------------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current !== "live") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        switchWorld(worldRef.current + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        switchWorld(worldRef.current - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* -------------------------------- pointer ----------------------- */
  const onPointerMove = useCallback((e: { clientX: number; clientY: number }) => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    pointerRef.current = { x: e.clientX - r.left, y: e.clientY - r.top };
  }, []);

  /* -------------------------------- start ------------------------- */
  const startCamera = useCallback(async () => {
    if (phaseRef.current === "starting" || phaseRef.current === "live") return;
    setErrMsg("");
    setPhase("starting");
    try {
      const streamP = navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });

      const modelP = (async () => {
        const vision = await import("@mediapipe/tasks-vision");
        const files = await vision.FilesetResolver.forVisionTasks(WASM_BASE);
        const opts = {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" as const },
          runningMode: "VIDEO" as const,
          numHands: 2,
        };
        try {
          return await vision.HandLandmarker.createFromOptions(files, opts);
        } catch {
          return await vision.HandLandmarker.createFromOptions(files, {
            ...opts,
            baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
          });
        }
      })();

      const stream = await streamP;
      streamRef.current = stream;
      const video = document.createElement("video");
      video.playsInline = true;
      video.muted = true;
      video.srcObject = stream;
      await video.play();
      videoRef.current = video;
      engineRef.current.resetAll();
      setPhase("live");

      modelP
        .then((lmk) => {
          landmarkerRef.current = lmk as unknown as LandmarkerLike;
          setTracking(true);
        })
        .catch(() => {
          setErrMsg("Tracking model failed to load. Check your connection and retry.");
          setPhase("error");
        });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") setPhase("denied");
      else {
        setErrMsg("No camera found, or it is in use by another app.");
        setPhase("error");
      }
    }
  }, []);

  /* -------------------------------- snapshot ---------------------- */
  const saveFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `handfx-${Date.now()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, "image/png");
  }, []);

  /* ------------------------- external start trigger --------------- */
  useEffect(() => {
    const onStart = () => {
      void startCamera();
    };
    window.addEventListener("handfx:start", onStart);
    return () => window.removeEventListener("handfx:start", onStart);
  }, [startCamera]);

  return (
    <div
      ref={wrapRef}
      onPointerMove={onPointerMove}
      className="relative h-full w-full overflow-hidden bg-[#0B0F0E]"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* viewfinder brackets */}
      <div aria-hidden className="pointer-events-none absolute inset-3 sm:inset-5">
        <span className="absolute left-0 top-0 h-6 w-6 border-l-2 border-t-2 border-[#ECEAE4]/50" />
        <span className="absolute right-0 top-0 h-6 w-6 border-r-2 border-t-2 border-[#ECEAE4]/50" />
        <span className="absolute bottom-0 left-0 h-6 w-6 border-b-2 border-l-2 border-[#ECEAE4]/50" />
        <span className="absolute bottom-0 right-0 h-6 w-6 border-b-2 border-r-2 border-[#ECEAE4]/50" />
      </div>

      {/* top HUD */}
      <div className="pointer-events-none absolute inset-x-5 top-5 flex items-start justify-between font-mono text-[11px] uppercase tracking-[0.14em] sm:inset-x-8 sm:top-7">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2">
            <BrandMark className="h-5 w-5" />
            <span className="font-sans text-sm font-semibold normal-case tracking-tight text-[#ECEAE4]">
              HAND<span className="text-[#E5484D]">FX</span>
            </span>
          </span>
          <span className="flex items-center gap-2 border-l border-[#3a423d]/60 pl-3 text-[#ECEAE4]">
            {phase === "live" ? (
              <>
                <span className="h-2 w-2 rounded-full bg-[#E5484D] motion-safe:animate-pulse" />
                Live
                {!tracking && <span className="ml-1 text-[#97A09A]">Calibrating</span>}
              </>
            ) : (
              <span className="text-[#97A09A]">Standby</span>
            )}
          </span>
        </div>
        <div className="text-right text-[#97A09A]">
          {phase === "live" && (
            <div>
              <span className="text-[#E5484D]">0{worldIdx + 1}</span>{" "}
              <span className="text-[#ECEAE4]">{WORLDS[worldIdx].label}</span>
            </div>
          )}
          <div>
            <span className="text-[#ECEAE4]">{phase === "live" ? hud.fps : 0}</span> fps
          </div>
          <div>
            <span className="text-[#ECEAE4]">{phase === "live" ? hud.hands : 0}</span> hands
          </div>
        </div>
      </div>

      {/* idle overlay: headline + CTA */}
      {(phase === "idle" || phase === "starting") && (
        <div className="absolute inset-0 flex items-center">
          <div className="hfx-rise w-full px-6 sm:px-12 lg:px-16">
            <h1 className="max-w-3xl text-4xl font-semibold leading-none tracking-tighter text-[#ECEAE4] md:text-6xl lg:text-7xl">
              Your hands are the controller.
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-[#97A09A]">
              Frame a window with both hands to open a portal, then point or
              swipe to travel five worlds. All tracking runs in your browser.
            </p>
            <div className="mt-7">
              <StartCameraButton onClick={startCamera} busy={phase === "starting"} />
            </div>
          </div>
        </div>
      )}

      {/* denied / error overlays */}
      {(phase === "denied" || phase === "error") && (
        <div className="absolute inset-0 flex items-center">
          <div className="w-full px-6 sm:px-12 lg:px-16">
            <h2 className="max-w-2xl text-3xl font-semibold tracking-tighter text-[#ECEAE4] md:text-4xl">
              {phase === "denied" ? "Camera access is off." : "The camera did not start."}
            </h2>
            <p className="mt-3 max-w-md text-base leading-relaxed text-[#97A09A]">
              {phase === "denied"
                ? "Allow camera access for this site in your browser, then try again. The feed never leaves your device."
                : errMsg}
            </p>
            <div className="mt-6">
              <StartCameraButton onClick={startCamera} busy={false} />
            </div>
          </div>
        </div>
      )}

      {/* bottom rail: world dial + save */}
      {phase === "live" && (
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 px-4 pb-4 sm:px-7 sm:pb-6">
          <div
            ref={dialWrapRef}
            role="radiogroup"
            aria-label="Portal world"
            className="flex items-center gap-1.5 rounded-lg border border-[#1E2723] bg-[#0B0F0E]/70 p-1.5 backdrop-blur transition-opacity duration-300"
          >
            {WORLDS.map((wd, i) => (
              <button
                key={wd.id}
                ref={(el) => {
                  dialBtnRefs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={i === worldIdx}
                aria-label={`World: ${wd.name}`}
                onClick={() => switchWorld(i)}
                className="relative flex h-11 w-11 items-center justify-center rounded-full"
              >
                <svg viewBox="0 0 44 44" aria-hidden className="absolute inset-0 h-full w-full -rotate-90">
                  <circle
                    cx="22"
                    cy="22"
                    r={RING_R}
                    fill={i === worldIdx ? "rgba(229,72,77,0.16)" : "transparent"}
                    stroke={i === worldIdx ? "#E5484D" : "#3a423d"}
                    strokeWidth="1.5"
                  />
                  <circle
                    ref={(el) => {
                      ringRefs.current[i] = el;
                    }}
                    cx="22"
                    cy="22"
                    r={RING_R}
                    fill="none"
                    stroke="#E5484D"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray={RING_C}
                    strokeDashoffset={RING_C}
                  />
                </svg>
                <span
                  className={`relative font-mono text-[9px] tracking-[0.08em] ${
                    i === worldIdx ? "text-[#ECEAE4]" : "text-[#97A09A]"
                  }`}
                >
                  {wd.label}
                </span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-[#1E2723] bg-[#0B0F0E]/70 py-1 pl-3 pr-1 backdrop-blur">
            <span className="hidden font-mono text-[11px] uppercase tracking-[0.14em] text-[#97A09A] sm:inline">
              {HINT}
            </span>
            <SaveFrameButton onClick={saveFrame} />
          </div>
        </div>
      )}
    </div>
  );
}
