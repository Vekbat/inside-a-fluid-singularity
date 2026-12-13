# Inside a Fluid Singularity

**How can a vortex spin faster and hold less energy?** With one tenth of the time left, the core’s characteristic swirl speed rises to **3.22×** while its kinetic energy falls to **0.334×**. Take one step and compare the shrinking core with its dashed outline.

[**Try it live ↗**](https://inside-a-fluid-singularity.vercel.app/) · [Download offline HTML](https://github.com/Vekbat/inside-a-fluid-singularity/releases/latest/download/inside-a-fluid-singularity.html) · [Read the paper](https://cdn.openai.com/pdf/32d9f210-8b73-45e0-91bc-82a30aef8a9a/navier-stokes.pdf#page=3)

[![After one tenfold step, the camera follows a luminous spiral inside its former outline. The World view shows the contraction. Width is 0.316, swirl speed is 3.22 and core energy is 0.334 of their initial values.](docs/one-step.png)](https://inside-a-fluid-singularity.vercel.app/)

An independent, interactive reading of Section 2 of OpenAI’s *Finite Time Blowup for Navier–Stokes*. The numbers are normalized scaling predictions. The moving dots illustrate an approximate velocity field. This visualization does not solve the full equations or verify the proof.

## Take the three-minute tour

Choose **Begin Guided Experience** to follow eight narrated chapters. Watch a single parcel escape, compare two rings in a slice and replay all ten decades in one plunge. The guide ends with the three final readings, four takeaways and links back into the lab.

Choose a chapter from the playback bar, or pause at any time. Click, drag or zoom the fluid to examine it from any angle while the narration continues. Scrub the timeline or select a lab control to pause the guide and take over. **Resume Guide** returns to the interrupted moment. The voice and music switches work independently. Sentence captions stay visible throughout the guide, including when audio is muted or unavailable.

With reduced motion enabled, the cover is still and both opening buttons lead to a paused lab at the first scaling time. Choose **Guide** to start the narrated tour with discrete camera changes.

## Explore the lab

1. **Take one step.** Choose **Explore the Lab**, then **10× less time left**. The arrows compare the readings with the previous step. The dashed outline shows the previous size.
2. **Swap cameras.** Tap the small view and drag **Time remaining**. **World view** holds its ruler fixed. **Ride the core** magnifies every direction equally. Watch the crosshair when the core slips below a pixel.
3. **Follow a tracer.** The bright parcel escapes while the fast region keeps shrinking. Drag back along the same flight. Try it again with captions off.
4. **Take a slice.** In **Vertical**, follow the flow in from the sides and out through both ends. In **Horizontal**, tap two radii to compare how often they circle the axis. A third tap starts a new pair.
5. **Inspect the ring.** The main clock slows to one eighth speed if it was running. Follow the ripple through growth and damping. Compare the two families, then choose **Average around the ring**. Alternating motions can cancel while carrying momentum in a preferred direction.

On a phone, **Tracer**, **Ring** and **Σ** open the tracer, lens and math drawer. Drag to orbit and pinch to zoom. On desktop, drag and use the scroll wheel. The free lab starts without music. Enable it with the musical note. The microphone sets the guide’s voice preference.

## Why the energy falls

The fast region holds less and less fluid. After one full step, its volume falls to about **3.221%** and its squared characteristic speed rises by a factor of **10.375**. Multiplying those factors gives **0.03221 × 10.375 ≈ 0.3342**. That is the relative energy of the shrinking core. The energy of the entire fluid stays bounded.

The logarithmic clock uses time remaining τ = 1 − t. The opening push is separate from the scaling display. We choose h = 0.008, start at τ₀ = 10⁻² and stop at τ = 10⁻¹². With q = τ / τ₀, every reading starts at 1.

| Quantity | Normalized leading scale | One tenth of the time left |
| --- | --- | ---: |
| Core radius or width | q<sup>0.500</sup> | 0.316× |
| Core height | q<sup>0.492</sup> | 0.322× |
| Characteristic swirl speed | q<sup>−0.508</sup> | 3.22× |
| Kinetic energy in the core | q<sup>0.476</sup> | 0.334× |

At the finite cutoff the core is 100,000 times narrower. Its height has also fallen, and the ratio of height to width has grown by 20.23%. The frozen scene remains interactive.

### What comes from the paper?

| Source | What the visualization shows |
| --- | --- |
| [Theorem 1.1](https://cdn.openai.com/pdf/32d9f210-8b73-45e0-91bc-82a30aef8a9a/navier-stokes.pdf#page=1) | An incompressible viscous fluid starts at rest under a smooth, localized force. The opening illustrates this setup. |
| [Section 2.1 and Figure 1](https://cdn.openai.com/pdf/32d9f210-8b73-45e0-91bc-82a30aef8a9a/navier-stokes.pdf#page=4) | The inward spiral, slight upward bias, two axial exits and leading scales. The paper states bounds up to constant factors. The normalized powers, choice of h and display interval define this illustration. |
| [Section 2.2 and Figure 2](https://cdn.openai.com/pdf/32d9f210-8b73-45e0-91bc-82a30aef8a9a/navier-stokes.pdf#page=5) | Complete rings and two families of oscillations help supply missing momentum transport. The lens uses correlated sine waves. Its timing, spacing and amplitudes are schematic. The drawer describes the finer corrections that keep the forcing smooth. |

The particle integrator samples an illustrative axisymmetric field. Swirl speed vanishes on the axis. Ordinary dots are replenished as they leave the scene. The highlighted parcel traces one path. Color indicates speed relative to the current core, and the scaling predictions are independent of how many particles appear.

## Run locally

Use Node.js 24.14.0 or a compatible newer version.

```sh
npm ci
npm start
```

Open [the local preview](http://127.0.0.1:4173/) and stop the server with Ctrl+C. Set `PORT` to change the port. To test on a phone on the same trusted Wi-Fi, run `npm run phone` and use the address it prints.

**Offline copy.** Run `npm run build` and save the generated `index.html`. Open it directly in a modern desktop browser. It contains the code, shaders, fonts, narration, captions and notices. Only the paper links need internet access. Web Audio synthesizes the stereo score locally. Three.js renders the sheets and trails with WebGL 2 and a four-stage bloom pass. The Canvas 2D fallback uses the same trajectory tables. In Ride the core, thin circles mark fixed world distances. The paired bright ticks identify full decades of remaining time.

<details>
<summary>Keyboard controls</summary>

| Key | Action |
| --- | --- |
| Enter or Space on the opening | Begin the guide, or activate the focused button |
| G · N · U | Start, pause or resume the guide · toggle guide voice · toggle music |
| Space | Play, pause or activate the focused button |
| D · V · T | Step · swap cameras · follow a tracer |
| 1 · 2 · 3 | 3D · vertical · horizontal |
| Arrows | Orbit in 3D or place probes in the horizontal slice |
| Arrows on the slider | Adjust time, with Shift for a whole tick |
| Home · End on the slider | First scaling time · finite cutoff |
| + · − · 0 | Zoom in · zoom out · reset the camera |
| R · M · C · F | Ring · math · captions · full view |
| Left or right in the lens | Change pulse stage |
| A · V in the lens | Average · switch projection |
| Esc | Close the current panel or exit the guide |

</details>

## Contribute

Start with [the contributor guide](CONTRIBUTING.md) for a source map, scientific checks and instructions for testing touch input and rendering.

## License

Original code and artwork © 2026 Vekbat, released under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY.md) for the bundled libraries, fonts and synthetic narration.
