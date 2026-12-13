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
| Cover and chapter choreography | [cover.ts](src/cover.ts), [story.ts](src/story.ts), [cues.json](src/assets/voice/cues.json) |
| Voice, score and reverb | [voice.ts](src/audio/voice.ts), [music.ts](src/audio/music.ts), [generate-voice.py](tools/generate-voice.py) |
| Controls, captions and layout | [app.ts](src/app.ts), [interface.ts](src/interface.ts), [shell.html](src/shell.html), [style.css](src/style.css) |
| Offline bundle and preview | [build.mjs](tools/build.mjs), [preview.mjs](tools/preview.mjs) |

## Editing the narration

The eight MP3s and sentence timestamps in `src/assets/voice/` are build inputs. A normal build needs neither Python nor access to a speech service. The standalone file includes the original bytes as data URLs. The playback path decodes those bytes directly.

To change a line, edit the script in [generate-voice.py](tools/generate-voice.py). The following optional command sequence creates an ignored virtual environment and sends **only the selected chapter text** to the online synthesis service. Omit the chapter numbers to generate all eight.

```sh
python3 -m venv test-output/voice-env
test-output/voice-env/bin/python -m pip install edge-tts==7.4.2 mutagen==1.48.1
test-output/voice-env/bin/python tools/generate-voice.py 3 7
npm run check
```

Check pronunciation and sentence timing after generation. A voice service update can change cadence and compressed bytes. The director uses sentence indices for the step, probes, lens phases and dive. Keep those in sync if the script changes. Review the spoken and written scientific scope together.

## Check a change

```sh
npm test
npx playwright install chromium webkit
npm run check
```

`npm test` builds the app and runs the numerical and server tests. For a full check you can skip the first line. `npm run check` runs those tests, browser interactions and a WebKit layout sweep. The guide checks include cue timing, manual takeover, the frozen cutoff and epilogue, real Web Audio scheduling, offline operation and caption-only playback. A fresh Linux host may need `npx playwright install --with-deps chromium webkit`.

For a quick iteration, build once with `npm run build`, then run a single browser flow such as `node tests/explore.mjs duo-probes`, `node tests/explore.mjs guide` or `node tests/explore.mjs webgl`. Browser captures and reports go in `test-output/`. The WebGL check needs a working WebGL 2 context. The independent fallback test disables it. If context loss cannot be simulated, the browser report records that limitation.

The regular check renders the score through a stereo offline audio context and compares the same passage with and without voice ducking. For a release, run `npm run test:offline` after the build as well. It copies only `index.html` into an isolated directory, disables networking, and plays all eight chapters in real time in mobile WebKit emulation. Allow a little over three minutes. The reports in `test-output/offline/` record the cue times, decoded audio starts, chord changes, closing cascade, and measured levels.

- For a scientific change, cite the relevant section of [the paper](https://cdn.openai.com/pdf/32d9f210-8b73-45e0-91bc-82a30aef8a9a/navier-stokes.pdf#page=3), identify any illustrative assumption and derive at least one expected result independently. Add the case at the level where the error occurred. Exercise the finite cutoff and the axis as well as an ordinary time and radius.
- For controls, try keyboard-only operation, touch without hover and reduced motion. Check both orientations on narrow screens and rotate mid-interaction. Verify the core and ring targets stay distinct, the comparison survives rotation and a dismissed panel returns focus. Report emulation, Simulator Safari and physical devices separately.
- For a rendering change, compare the same paused time, camera, viewport and browser before and after. Test the standalone file offline. Keep the default view, low-motion mode and Canvas fallback usable.

## Send a change

Describe the behavior, the smallest way to reproduce it, the fix and the checks you ran. Include a focused regression test where practical. Keep captured browser chrome, local addresses, personal data, generated HTML and test recordings out of commits. The eight narration clips and their cue table are source assets. Curated documentation images should show the app itself.

The README image uses a 1280 × 800 Chromium viewport with reduced motion. Start with Enter, press D once, and capture the page after the three readings settle. The optional walkthrough can be regenerated with `node tools/record.mjs` after a build, with FFmpeg and libx264 installed.
