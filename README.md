# Inside a Fluid Singularity

Open [index.html](index.html) in a modern browser. The whole visualization fits in that file, including Three.js, fonts and shaders. Only the paper links use the internet. The [48-second walkthrough](walkthrough.mp4) shows the main interactions.

## Try it

1. Choose **Set the fluid in motion**. When the three readings appear, press **10× less time left**. The dashes show the previous size. Read the tiny arrows beside the numbers to compare this step with the last one.
2. Tap the small view to swap cameras. Drag **Time remaining** to the right. **World view** holds its ruler fixed while **Ride the core** zooms in equally in every direction. The crosshair marks the origin when the core becomes too small to see.
3. Choose **Follow a tracer** to watch one bright dot escape. Its trail and the outline of the starting core remain visible with captions off. Scrubbing inside its flight lets you retrace the route.
4. In **Vertical**, look for fluid arriving from the sides and leaving through both ends. In **Horizontal**, tap two distances from the center. The result compares turns per unit time. A third tap starts a new pair.
5. Tap the dotted ring or **Inspect ring**. The main clock slows to one eighth of its speed if it was running. Follow the ripple from seed to damping, switch between the top and side views, and turn on **Average around the ring**. Outward and inward motions can cancel while the outward flow carries more spin.

On small screens, **Tracer**, **Ring** and **Σ** open the tracer, lens and math drawer. Drag with one finger or the mouse to orbit. Pinch or scroll to zoom. With reduced motion enabled, the display starts paused at the first scaling time.

## What the numbers mean

[Theorem 1.1](https://cdn.openai.com/pdf/32d9f210-8b73-45e0-91bc-82a30aef8a9a/navier-stokes.pdf#page=1) describes a viscous, incompressible fluid starting from rest under a smooth, localized force. The opening illustrates that setup. The quantitative clock begins separately, in the regime described in [Section 2.1 and Figure 1](https://cdn.openai.com/pdf/32d9f210-8b73-45e0-91bc-82a30aef8a9a/navier-stokes.pdf#page=4).

Time remaining is τ = 1 − t. I chose h = 0.008 and a display interval from τ₀ = 10⁻² to τ = 10⁻¹². The slider is logarithmic. Each prediction starts at 1, with q = τ / τ₀.

| Quantity | Leading scale | For each tenfold drop in τ |
| --- | --- | --- |
| Width or radius | q<sup>0.5</sup> | 0.316× |
| Height | q<sup>0.492</sup> | 0.322× |
| Characteristic swirl speed | q<sup>−0.508</sup> | 3.22× |
| Kinetic energy in the core | q<sup>0.476</sup> | 0.334× |

The shrinking core holds so little fluid that its energy falls even as the fluid speeds up. The whole fluid has bounded energy. The display stops before t = 1 and remains interactive. At the cutoff the core is 100,000 times narrower than at the start of the scale display. Its height-to-width ratio has increased by about 20.23%.

The geometry follows Figure 1. The path integrator samples an illustrative axisymmetric field with a small upward bias, zero swirl on the axis and a divergence-free radial and axial flow. Dots are replenished to show motion through the core. The highlighted parcel follows a single trajectory. The slices show projected motion, and colors give speed relative to the current core. The predictions come directly from the powers above, independently of how many dots are visible.

The lens uses the complete rings and two families in [Figure 2 and Section 2.2](https://cdn.openai.com/pdf/32d9f210-8b73-45e0-91bc-82a30aef8a9a/navier-stokes.pdf#page=5). It averages products of correlated sinusoidal velocities. The wave counts, envelopes, timing and detailed transport rates are schematic. The finer corrections that keep the applied force smooth are explained in the drawer. This illustration does not numerically solve the full forced Navier–Stokes equations.

## Keyboard

| Key | Action |
| --- | --- |
| Enter or Space on the opening | Start |
| Space | Play or pause, or activate the focused button |
| D · V · T | Step the clock · swap cameras · follow a tracer |
| 1 · 2 · 3 | 3D · vertical · horizontal |
| Arrows | Orbit in 3D or place probes in the horizontal slice |
| Arrows on the slider | Adjust the time, with Shift for a whole tick |
| Home · End on the slider | First scaling time · finite cutoff |
| + · − · 0 | Zoom in · zoom out · reset camera |
| R · M · C · F | Ring · math · captions · full view |
| Left or right in the lens | Change pulse stage |
| A · V in the lens | Average · switch projection |
| Esc | Close the current panel |

## Run and verify

The standalone file needs no installation. For a local server, use Node.js 24.14 or later from this directory.

- `npm start` serves the page on this computer at [127.0.0.1:4173](http://127.0.0.1:4173/).
- `npm run phone` shares just the page on a private network interface. On the same trusted Wi-Fi, open the printed address in iPhone Safari. Press Ctrl+C in that terminal to stop sharing.
- Set `PORT` to use a different port.

To rebuild and run the checks from a fresh checkout, run these commands in order.

```sh
npm ci
npx playwright install chromium webkit
npm run check
```

The checks cover the field, scale factors, camera geometry, tracer, pulse averages, and local preview server. They also run browser interactions and a viewport sweep in WebKit. Screenshots and reports go to the ignored `test-output/` directory. The browser tests use emulated viewports and touch input. They do not require a physical phone.

The app source lives in `src/`. The build inlines dependencies and their licenses into `index.html`. Three.js renders the trails with WebGL 2. A Canvas 2D fallback uses the same trajectory tables if WebGL is unavailable. To regenerate the optional silent movie with FFmpeg and libx264 installed, run `node tools/record.mjs`.

## iPhone Duo preview

These captures come from Safari in the iPhone Duo simulator. Two separate UI tests exercised the touch controls while rotating between portrait and landscape, the fixed and magnified cameras, time scrubbing, pinch zoom, camera reset, orbiting, both slices, ring selection, averaging, tracer tracking, pausing and the math drawer. A physical iPhone was not used.

| Portrait | Landscape |
| --- | --- |
| [Follow the bright tracer](docs/duo-tracer.png) | [Compare two radii](docs/duo-landscape.png) |
| [Examine the frozen core](docs/duo-portrait.png) | [See the averaged pulse transport](docs/duo-lens.png) |
