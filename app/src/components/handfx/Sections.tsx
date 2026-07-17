import { WORLDS } from "../../lib/fx/effects";
import { HAND_CONNECTIONS } from "../../lib/fx/hand";

/* ------------------------------------------------------------------ */
/* technical figure: the 21-landmark hand model                        */
/* ------------------------------------------------------------------ */

// Normalized layout of the 21 MediaPipe landmarks (right hand, palm facing).
const LM_POS: [number, number][] = [
  [0.5, 0.95], // 0 wrist
  [0.36, 0.82], [0.25, 0.68], [0.17, 0.56], [0.1, 0.46], // thumb
  [0.38, 0.55], [0.35, 0.38], [0.33, 0.26], [0.31, 0.15], // index
  [0.5, 0.53], [0.5, 0.34], [0.5, 0.2], [0.5, 0.08], // middle
  [0.62, 0.55], [0.64, 0.37], [0.66, 0.24], [0.67, 0.13], // ring
  [0.73, 0.6], [0.78, 0.46], [0.82, 0.36], [0.85, 0.27], // pinky
];

function LandmarkFigure() {
  const W = 420;
  const H = 460;
  const px = (i: number) => LM_POS[i][0] * W;
  const py = (i: number) => LM_POS[i][1] * H;
  const tips = new Set([4, 8, 12, 16, 20]);
  return (
    <figure className="relative rounded-xl border border-[#1E2723] bg-[#101614] p-6 sm:p-8">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Diagram of the 21 hand landmarks tracked by the model"
        className="w-full"
      >
        {HAND_CONNECTIONS.map(([a, b]) => (
          <line
            key={`${a}-${b}`}
            x1={px(a)}
            y1={py(a)}
            x2={px(b)}
            y2={py(b)}
            stroke="#3a423d"
            strokeWidth={2}
          />
        ))}
        {LM_POS.map((_, i) => (
          <g key={i}>
            <circle
              cx={px(i)}
              cy={py(i)}
              r={tips.has(i) ? 7 : 5}
              fill={tips.has(i) ? "#E5484D" : "#0B0F0E"}
              stroke={tips.has(i) ? "#E5484D" : "#ECEAE4"}
              strokeWidth={1.5}
            />
            <text
              x={px(i) + (i === 0 ? 14 : 10)}
              y={py(i) + (i === 0 ? 4 : -8)}
              fill="#97A09A"
              fontSize={11}
              fontFamily="'IBM Plex Mono', monospace"
            >
              {i}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-[#97A09A]">
        Landmark map, indices 0 to 20. Red nodes are fingertips.
      </figcaption>
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* section 2: modes index                                              */
/* ------------------------------------------------------------------ */

export function WorldsSection() {
  return (
    <section id="worlds" className="border-t border-[#1E2723] px-6 py-20 sm:px-12 lg:px-16">
      <h2 className="text-3xl font-semibold tracking-tighter text-[#ECEAE4] md:text-5xl">
        One gesture. Five worlds.
      </h2>
      <p className="mt-4 max-w-[62ch] text-base leading-relaxed text-[#97A09A]">
        Frame a rectangle with your thumbs and index fingers and a portal opens,
        pinned to whatever your hands enclose. To travel, hold a fingertip on
        one of the five dial dots, or sweep an open palm left or right.
      </p>
      <div className="mt-10 divide-y divide-[#1E2723] border-y border-[#1E2723]">
        {WORLDS.map((wd, i) => (
          <div
            key={wd.id}
            className="group grid grid-cols-[3rem_1fr] items-baseline gap-x-4 gap-y-1 py-5 sm:grid-cols-[4rem_12rem_1fr] sm:py-6"
          >
            <span className="font-mono text-sm text-[#E5484D]">0{i + 1}</span>
            <h3 className="text-xl font-medium tracking-tight text-[#ECEAE4] transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none">
              {wd.name}
            </h3>
            <p className="col-start-2 text-base leading-relaxed text-[#97A09A] sm:col-start-3">
              {wd.blurb}
              <span className="ml-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#ECEAE4]/60">
                Dial {wd.label}
              </span>
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* section 3: how it works                                             */
/* ------------------------------------------------------------------ */

const STEPS: { title: string; body: string }[] = [
  {
    title: "Camera in",
    body: "Your browser opens the front camera. The feed is drawn straight to a canvas and stays in memory on your device.",
  },
  {
    title: "21 points per hand",
    body: "A hand landmark model runs locally on the video, up to 60 times a second, and returns 21 tracked points for each hand it finds.",
  },
  {
    title: "One window, five worlds",
    body: "Both hands together define the portal quad. Inside it, the active world redraws the feed: inverted, thermal, glitched, pixelated, or delayed. A fingertip held on a dial dot, or an open-palm swipe, moves you to the next world.",
  },
];

export function HowSection() {
  return (
    <section className="border-t border-[#1E2723] px-6 py-20 sm:px-12 lg:px-16">
      <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <h2 className="text-3xl font-semibold tracking-tighter text-[#ECEAE4] md:text-5xl">
            How the tracking works.
          </h2>
          <ol className="mt-10 space-y-0">
            {STEPS.map((s, i) => (
              <li key={s.title} className="border-t border-[#1E2723] py-6 first:border-t-0">
                <div className="flex items-baseline gap-4">
                  <span className="font-mono text-sm text-[#E5484D]">{i + 1}</span>
                  <div>
                    <h3 className="text-lg font-medium tracking-tight text-[#ECEAE4]">
                      {s.title}
                    </h3>
                    <p className="mt-1.5 max-w-[52ch] text-base leading-relaxed text-[#97A09A]">
                      {s.body}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="lg:pt-2">
          <LandmarkFigure />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* section 4: privacy band                                             */
/* ------------------------------------------------------------------ */

export function PrivacySection() {
  return (
    <section className="border-t border-[#1E2723] bg-[#101614] px-6 py-20 sm:px-12 lg:px-16">
      <h2 className="max-w-3xl text-3xl font-semibold tracking-tighter text-[#ECEAE4] md:text-5xl">
        Nothing leaves your device.
      </h2>
      <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-[#97A09A]">
        The camera feed, the tracking, and every effect run inside your browser.
        There is no upload, no account, and no recording unless you save a frame
        yourself.
      </p>
      <dl className="mt-10 grid grid-cols-2 gap-x-8 gap-y-6 border-t border-[#1E2723] pt-6 font-mono text-[11px] uppercase tracking-[0.14em] sm:grid-cols-4">
        {[
          ["Inference", "On device"],
          ["Landmarks", "21 per hand"],
          ["Hands", "Up to 2"],
          ["Servers touched", "0"],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-[#97A09A]">{k}</dt>
            <dd className="mt-1 text-sm normal-case tracking-normal text-[#ECEAE4]">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* section 5: footer                                                   */
/* ------------------------------------------------------------------ */

export function Footer({ onStart }: { onStart: () => void }) {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-[#1E2723] px-6 py-8 sm:px-12 lg:px-16">
      <div className="flex items-center gap-2.5">
        <BrandMark className="h-5 w-5" />
        <span className="font-semibold tracking-tight text-[#ECEAE4]">
          HAND<span className="text-[#E5484D]">FX</span>
        </span>
      </div>
      <button
        type="button"
        onClick={onStart}
        className="border-b border-dotted border-[#97A09A] pb-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#97A09A] transition-colors hover:border-[#E5484D] hover:text-[#ECEAE4]"
      >
        Start camera
      </button>
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#97A09A]">
        HANDFX 2026, on-device hand tracking
      </p>
    </footer>
  );
}

export function BrandMark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <path
        d="M4 10 V4 H10 M22 4 H28 V10 M28 22 V28 H22 M10 28 H4 V22"
        fill="none"
        stroke="#ECEAE4"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="4.5" fill="#E5484D" />
    </svg>
  );
}
