# HANDFX design brief

## Design read
Creators and curious visitors who point a webcam at their hands and want instant,
playful, slightly technical magic: the register is "precision instrument that
turned out to be a toy."

## Concept spine
**The site is a viewfinder.** Every surface borrows camera-rig language: corner
brackets, REC dot, mono readouts, calibration ticks. The visitor's own hands are
the controller; the page is the lens they look through.

## Delivery tier
`editorial` chrome around a maximally interactive centerpiece. The hero is not a
scroll trick: it is the product itself, a live webcam stage running on-device
hand tracking. Even before camera permission, the stage responds to the pointer
(a drifting landmark constellation that follows the cursor), so the hero always
answers the user's input. Micro-motion elsewhere: mount-fired headline builds,
transform-only accents, everything gated by `prefers-reduced-motion`.

## Locked palette (defense: viewfinder optics, not banned families)
- `--ink`      #0B0F0E  page ground, green-tinted near-black (not pure #000)
- `--ink-2`    #101614  raised surfaces
- `--line`     #1E2723  hairlines, brackets
- `--bone`     #ECEAE4  primary text (warm off-white)
- `--muted`    #97A09A  secondary text
- `--accent`   #E5484D  ONE accent: signal red (REC light), ~75% sat
Ban check: no orange/amber on near-black, no neon cyan/blue/green, no
beige+brass, no violet glow. Red is the recording light of the concept spine.
No previous build exists in this chat, so the anti-convergence ledger has no
prior axes to differ from; noted for the gate.

## Locked type
`Outfit` (variable) for display and body, tracking-tighter on display.
`IBM Plex Mono` for readouts, spec strips, mode labels. Sans pairing from the
recipe table; no serif (utility product, no editorial claim).

## Tier-1 technique
Interactive live canvas stage: webcam feed plus a real-time effect engine driven
by 21-point hand landmarks (MediaPipe HandLandmarker, on-device). The signature
"portal" effect renders inside the quad the visitor frames with their own
hands. This is input-driven by definition; the idle state substitutes a
pointer-tracked constellation so the stage is never passive. (Product-native
interactive canvas; catalog scroll techniques intentionally not layered on top
of a working camera tool.)

## Section plan (5 sections, 5 distinct families, zero eyebrows)
1. **Stage** : full-bleed interactive viewfinder (hero = product). Headline
   "Your hands are the controller." + one sub line + Start camera CTA.
2. **Modes** : ruled index rows (divide-y list), one row per effect with number,
   gesture hint, and per-row hover identity.
3. **How it works** : split 50/50, left three numbered steps, right a labeled
   21-landmark technical diagram (SVG figure of the actual data model).
4. **Privacy** : full-width statement band + mono spec strip. "Nothing leaves
   your device."
5. **Footer** : hairline bar, mark + copyright + repeat of the single CTA label.

## Asset plan (adapted to this environment)
Sandbox egress blocks downloads from cdn.higgsfield.ai, so generated files
cannot land in `app/public/`. Kit therefore: (a) hero visual = the live product
canvas itself (real component, per recipe section 3); (b) identity mark,
favicon set, webmanifest icons authored as SVG and rasterized locally; (c) the
21-landmark figure authored as a technical SVG (diagram, not decoration);
(d) launch cover + OG generated with gpt_image_2 per app-cover.md and wired by
durable CDN URL into app-meta.json (capsule compose step impossible without
asset egress; full-bleed art used for both cover fields, safe margins baked
into the prompt). Icons in dense UI: none needed beyond authored glyphs.

## CTA inventory (bespoke chrome, one label per intent)
- **Start camera** : shutter button. Bone ring, red REC dot core, press =
  scale 0.98 + dot flare. Appears in stage idle and (same label) as the footer
  text link with its own dotted-underline identity.
- **Mode chip** : mono uppercase chip in the stage rail; active = red tick
  underline + bone text; hover = tick slides in.
- **Save frame** : mono ghost control, camera-corner brackets appear on hover,
  active = brackets snap inward.

## Copy rules honored
Headline 5 words. No em/en dashes anywhere visible. No filler verbs, no fake
stats, no scroll cues, no section numbering as decoration (mode indices are
product data). English copy for the global feed.

## Addendum v2 (world pivot)

The five separate effect modes are replaced by one portal with five
interchangeable worlds: X-Ray, Thermal, Glitch, Pixel, Echo. The framing
gesture is unchanged. Switching is hand-driven only: hold an index fingertip
on a dial dot (~0.45s ring fill) or swipe an open palm left/right; the dial
dots stay tappable and hidden arrow keys remain for accessibility. Number keys
and mode chips are removed. Chrome stays bone + signal red; world interiors
are treated as imagery and may carry effect-inherent color (thermal LUT,
posterized pixels). Heavy worlds run on downscaled offscreen buffers.
