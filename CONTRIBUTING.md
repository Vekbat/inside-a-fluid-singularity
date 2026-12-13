# Contributing

This is a static TypeScript and Three.js app. Its production build is one self-contained HTML file. Keep the visualization usable with the network disconnected and preserve the distinction between normalized predictions and illustrative paths.

## Get a local copy running

Use Node.js 24.14.0, the version exercised in CI. From the project directory run `npm ci` and `npm start`. Open [the preview](http://127.0.0.1:4173/). The server serves the generated page and rejects requests for source files. Restart it after edits to rebuild.

## Find your change

| Area | Files |
| --- | --- |
| Scaling, field and integration | [model.ts](src/model.ts), [seeds.ts](src/seeds.ts) |
| Camera projection, gestures and clock | [geometry.ts](src/geometry.ts), [control.ts](src/control.ts) |
| WebGL trails and Canvas recovery | [stage.ts](src/stage.ts), [webgl.ts](src/webgl.ts), [illustration.ts](src/illustration.ts) |
| Slices and pulse transport | [slices.ts](src/slices.ts), [pulses.ts](src/pulses.ts), [lens.ts](src/lens.ts) |
| Controls, captions and layout | [app.ts](src/app.ts), [interface.ts](src/interface.ts), [shell.html](src/shell.html), [style.css](src/style.css) |
| Offline bundle and preview | [build.mjs](tools/build.mjs), [preview.mjs](tools/preview.mjs) |

## Check a change

```sh
npm test
npx playwright install chromium webkit
npm run check
```

`npm test` builds the app and runs the numerical and server tests. For a full check you can skip the first line. `npm run check` runs those tests, browser interactions and a WebKit layout sweep. A fresh Linux host may need `npx playwright install --with-deps chromium webkit`.

For a quick iteration, build once with `npm run build`, then run a single browser flow such as `node tests/explore.mjs duo-probes` or `node tests/explore.mjs webgl`. Browser captures and reports go in `test-output/`. The WebGL check needs a working WebGL 2 context. The independent fallback test disables it. If context loss cannot be simulated, the browser report records that limitation.

- For a scientific change, cite the relevant section of [the paper](https://cdn.openai.com/pdf/32d9f210-8b73-45e0-91bc-82a30aef8a9a/navier-stokes.pdf#page=3), identify any illustrative assumption and derive at least one expected result independently. Add the case at the level where the error occurred. Exercise the finite cutoff and the axis as well as an ordinary time and radius.
- For controls, try keyboard-only operation, touch without hover and reduced motion. Check both orientations on narrow screens and rotate mid-interaction. Verify the core and ring targets stay distinct, the comparison survives rotation and a dismissed panel returns focus. Report emulation, Simulator Safari and physical devices separately.
- For a rendering change, compare the same paused time, camera, viewport and browser before and after. Test the standalone file offline. Keep the default view, low-motion mode and Canvas fallback usable.

## Send a change

Describe the behavior, the smallest way to reproduce it, the fix and the checks you ran. Include a focused regression test where practical. Keep captured browser chrome, local addresses, personal data, generated HTML and recordings out of commits. Curated documentation images should show the app itself.

The README image uses a 1280 × 800 Chromium viewport with reduced motion. Start with Enter, press D once, and capture the page after the three readings settle. The optional walkthrough can be regenerated with `node tools/record.mjs` after a build, with FFmpeg and libx264 installed.
