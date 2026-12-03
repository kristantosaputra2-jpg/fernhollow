# fernhollow

A single full-screen hero for **Fernhollow**, a fictional regenerative design studio. It sits on an interactive
3D night valley of glowing flowers, with the centred headline "Grown, not built.", a short caption, a round arrow
button, a top nav and an ambient sound toggle.

Live site: https://kristantosaputra2-jpg.github.io/fernhollow/

Vite + TypeScript + three.js. The valley engine is written from scratch for this template: no third-party scenes,
models, textures or audio files.

## Run it

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open the address Vite prints (usually http://localhost:5173).

| Command | What it does |
|---|---|
| `npm run build` | Type-checks and builds to `dist/` |
| `npm run preview` | Serves the built `dist/` locally |
| `npx vite build --config vite.single.config.ts` | Builds one offline file, `dist-single/index.html` (fonts embedded), that opens with a double-click |

Don't double-click `index.html` in the project folder: it only works through `npm run dev`. Use the single-file build
for that.

## Publish on GitHub Pages

`vite.config.ts` uses relative paths (`base: './'`), and `.github/workflows/deploy.yml` builds and publishes the site
on every push to `main`.

1. Create a public repository and push this folder to it (keep the hidden `.github` folder; skip `node_modules`,
   `dist` and `dist-single`).
2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Open **Actions** and wait for "Deploy to GitHub Pages" to turn green. If the very first run failed because Pages
   wasn't switched on yet, press **Run workflow**.
4. The site is live at `https://<your-username>.github.io/<repo-name>/`.

## Files

```
index.html                 the interface: header, hero, corner, loader, all copy and styles
src/main.ts                boots the valley and wires the loader, interface reveal, sound and arrow hover
src/valley/Valley.ts       the 3D valley: terrain, flowers, leaves, dust, light rays, camera flight, post effects
src/valley/shaders.ts      GLSL for the points, terrain, light rays and the final split-RGB/noise/vignette pass
src/valley/terrain.ts      the valley's shape (a winding ring, so the flight loops forever) and noise
src/valley/audio.ts        ambient sound generated with the Web Audio API (no audio file)
vite.config.ts             relative paths for GitHub Pages
vite.single.config.ts      offline single-file build
.github/workflows/deploy.yml  GitHub Pages deploy
```

## How it behaves

- **Loader:** a pulsing cream dot on black, fading out once the first frame has rendered.
- **Intro:** the camera glides down into the valley while the flowers grow in; the interface fades in over 1.6 s
  when the intro is done.
- **Flight:** the camera follows a closed path along the valley floor. The mouse wheel or a touch swipe moves along
  it (touch has a 20× multiplier); when idle it drifts forward by itself.
- **Flowers:** about 42,000 flowers and 26,000 leaves as point sprites. Flowers bloom from small to full size as they
  approach the camera; leaves grow in further back.
- **Mouse:** pushes every point on screen away from the cursor (strongest close by), makes the nearest points glow,
  and tilts the camera slightly toward the cursor.
- **Effects:** bloom, a split-RGB and film-noise pass, depth fog, light-ray sprites, floating dust and a vignette
  that tightens as you move faster.
- **Arrow hover:** the flight eases to a stop, the flowers drift apart into floating glowing particles and the
  sound is muffled through a low-pass filter. Leaving the arrow reverses it.
- **Sound:** starts muted. The speaker button fades a generated ambient track (drones, wind, soft chimes) in and out.
- **Phones (≤ 820 px):** nav links hidden, smaller pill, wrapping headline, corner centred; fewer points for speed.
- **Reduced motion:** the loader dot stops pulsing, the intro is shorter and the idle drift is slower.

## Make it yours

- **Copy and nav:** edit the text in `index.html` (brand name, nav links, headline, caption, corner label).
- **Colours:** `--cream` in `index.html`; flower and leaf colours are `FLOWER_COLOURS` and `LEAF_COLOURS` at the top
  of `src/valley/Valley.ts`.
- **Density and feel:** `FLOWERS`, `LEAVES`, `DUST`, `VALLEY_SPREAD`, `IDLE_DRIFT`, `TOUCH_MULTIPLIER`,
  `INTRO_SECONDS` at the top of `src/valley/Valley.ts`.
- **Glow:** the bloom settings in `Valley.ts` (`new UnrealBloomPass(..., strength, radius, threshold)`).
- **Sound:** `VOLUME`, the drone notes and the chime notes in `src/valley/audio.ts`.
