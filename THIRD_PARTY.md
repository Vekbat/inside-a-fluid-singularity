# Third-party notices

The [build script](tools/build.mjs) embeds the full license and copyright notices shipped with these dependencies in a comment at the end of the standalone HTML file. Preserve those notices when redistributing the bundle.

| What is bundled | npm package | License |
| --- | --- | --- |
| Three.js renderer | `three` 0.187.0 | MIT, three.js authors |
| Newsreader, Latin upright and italic | `@fontsource-variable/newsreader` 5.3.1 | SIL Open Font License 1.1, Newsreader Project Authors |
| DM Sans, Latin variable weight | `@fontsource-variable/dm-sans` 5.3.1 | SIL Open Font License 1.1, DM Sans Project Authors |
| IBM Plex Mono, Latin regular | `@fontsource/ibm-plex-mono` 5.3.2 | SIL Open Font License 1.1, IBM Corp. |

The [lockfile](package-lock.json) pins dependency versions. After `npm ci`, each package’s full notice is in its `LICENSE` file under `node_modules/`.

## Narration and sound

The eight synthetic narration clips use Microsoft’s British English `en-GB-RyanNeural` voice. The [generator](tools/generate-voice.py) supplies the original script to the service through `edge-tts` 7.4.2 and reads MP3 metadata using Mutagen 1.48.1. The page ships the resulting mono 24 kHz, 48 kbps MP3s and sentence timing data. Synthesis tools and voice models are absent from the runtime.

The original score and stereo impulse response are generated locally through Web Audio. The visualization uses no sampled soundtrack or downloaded impulse response.

## Scientific reference

OpenAI, [*Finite Time Blowup for Navier–Stokes*](https://cdn.openai.com/pdf/32d9f210-8b73-45e0-91bc-82a30aef8a9a/navier-stokes.pdf), Theorem 1.1 and Section 2, Figures 1 and 2. The visualization uses its own rendered geometry, paths and diagrams. The PDF is linked separately. The project is an independent educational work.

The original code and artwork are covered by [Vekbat’s MIT license](LICENSE). The standalone HTML includes that license alongside the dependency notices.
