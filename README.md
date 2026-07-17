# HANDFX

Hand-tracked portal camera in the browser. Frame a rectangle with your thumbs and index fingers and a portal opens, pinned to whatever your hands enclose. Five worlds live inside it.

**Live demo:** https://handfx.higgsfield.app

## Worlds

1. **X-Ray** (XRAY): the feed inverted, red wash, rolling scanlines
2. **Thermal** (HEAT): luminance mapped through a thermal palette, cold blue to burning white
3. **Glitch** (GLCH): the feed tears into slices, jitters sideways, snaps back in bursts
4. **Pixel** (PIXL): posterized chunky pixels on a hard retro grid
5. **Echo** (ECHO): replays the feed about half a second late, ghosts trailing behind

## Gestures

- **Open a portal:** frame a rectangle with the thumbs + index fingers of both hands
- **Travel:** hold an index fingertip on one of the five dial dots (about half a second), or sweep an open palm fast left/right
- The dots are also tappable, and hidden ArrowLeft/ArrowRight keys exist for keyboard access

## How it works

`getUserMedia` feeds a mirrored, cover-fit canvas. MediaPipe HandLandmarker (WASM, running entirely on device) returns 21 landmarks per hand each frame, mapped into canvas pixels. The portal is a quad built from four fingertips, corner-ordered, exponentially smoothed, then applied with `ctx.clip()` so the active world only draws inside the frame.

Worlds are small renderers: X-Ray uses composite tricks (`difference` to invert, `multiply` for the red wash). Thermal and Pixel copy the frame into a small offscreen buffer, edit pixels via `getImageData` (luminance LUT / posterize), and stretch it back, which keeps phones fast. Glitch redraws horizontal slices with random offsets. Echo keeps a 16-frame ring buffer and plays the oldest.

No pixels ever leave the device. There is no upload path.

## Key files

- `app/src/lib/fx/effects.ts` - portal engine + the five worlds
- `app/src/lib/fx/dial.ts` - fingertip dwell + open-palm swipe switching
- `app/src/lib/fx/hand.ts` - landmark constants + small geometry utils
- `app/src/components/handfx/Stage.tsx` - camera, tracking loop, HUD, dial UI

## Run locally

```bash
cd app
bun install
bun run dev
```

Needs a webcam and camera permission. The tracking model and WASM load from a CDN on first start, so the first run needs a connection.

Built with React 19 + TanStack Start, deployed on the Higgsfield website platform (Cloudflare Workers).

## License

MIT
