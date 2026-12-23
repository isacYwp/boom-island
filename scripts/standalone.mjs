import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

// One offline document, including the lazy scene, artwork and stylesheet.
const result = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    cssCodeSplit: false,
    rollupOptions: {
      input: 'src/main.tsx',
      output: { inlineDynamicImports: true, format: 'iife', name: 'BoomIsland' },
    },
  },
})
const output = result.output
const js = output.find((f) => f.type === 'chunk' && f.isEntry).code
let css = output.find((f) => f.fileName.endsWith('.css')).source
const assets = new Set(Array.from(css.matchAll(/\/art\/[\w-]+\.png/g), (m) => m[0]))
if (!assets.size) throw new Error('Missing inline artwork')
for (const file of assets) {
  const data = await readFile('public' + file, 'base64')
  css = css.replaceAll(file, 'data:image/png;base64,' + data)
}
const icon = await readFile('public/post.svg', 'base64')
const html = (await readFile('index.html', 'utf8'))
  .replace('/post.svg', 'data:image/svg+xml;base64,' + icon)
  .replace(/<link rel="preload"[^>]+>/, () => '<style>' + css + '</style>')
  .replace(
    /<script type="module" src="\/src\/main.tsx"><\/script>/,
    () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
if (html.includes('src="/src/') || !html.includes('<style>')) throw new Error('Check inline entry tags')
await mkdir('release', { recursive: true })
await writeFile('release/boom-island.html', html)
console.log('release/boom-island.html · ' + (Buffer.byteLength(html) / 1048576).toFixed(1) + ' MiB')
