import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const read = loc => readFile(join(root, loc), 'utf8')
const make = (entry, options = {}) => build({
  entryPoints: [join(root, 'src', entry)],
  target: ['safari16.4', 'chrome109', 'firefox112'],
  bundle: true, minify: true, legalComments: 'none', write: false, ...options
}).then(bundle => bundle.outputFiles[0].text)
const [html, js, css, ...licenses] = await Promise.all([
  read('src/shell.html'),
  make('app.ts', { format: 'iife', loader: { '.mp3': 'dataurl' } }),
  make('style.css', { loader: { '.woff2': 'dataurl' } }),
  read('LICENSE'),
  'Synthetic narration: Microsoft en-GB-RyanNeural. Original script, synthesized with edge-tts 7.4.2 and embedded for offline use.',
  ...['three', '@fontsource-variable/newsreader', '@fontsource-variable/dm-sans', '@fontsource/ibm-plex-mono']
    .map(async name => name + '\n' + await read('node_modules/' + name + '/LICENSE')),
])
const output = html
  .replace('<!--STYLE-->', () => '<style>' + css + '</style>')
  .replace('<!--APP-->', () => '<script>' + js.replaceAll('</script>', '<\\/script>') + '</script>')
  .replace('<!--LICENSES-->', () => '<!--\n' + licenses.join('\n\n').replaceAll('-->', '→') + '\n-->')
await writeFile(join(root, 'index.html'), output)
console.log('Built standalone index.html (' + Math.ceil(Buffer.byteLength(output) / 1024) + ' KiB).')
