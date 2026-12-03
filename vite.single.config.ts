import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * Builds ONE fully offline HTML file (dist-single/index.html): code, styles and
 * fonts embedded. Open it by double-clicking, or in previews that block network access.
 *
 *   npx vite build --config vite.single.config.ts
 *
 * The build itself needs internet once, to download the fonts.
 */
const FONTS_CSS =
  'https://fonts.googleapis.com/css2?family=Antonio:wght@400&family=Manrope:wght@400;500&display=swap'
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'

async function toDataUri(url: string, fallbackType: string) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`)
  const type = res.headers.get('Content-Type')?.split(';')[0] || fallbackType
  return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`
}

function inlineFonts(): Plugin {
  return {
    name: 'fernhollow-inline-fonts',
    transformIndexHtml: {
      order: 'pre',
      async handler(html) {
        const css = await (await fetch(FONTS_CSS, { headers: { 'User-Agent': BROWSER_UA } })).text()
        let latin = css
          .split(/(?=\/\* )/)
          .filter((block) => block.startsWith('/* latin */'))
          .join('\n')
        for (const url of [...new Set(latin.match(/https:\/\/fonts\.gstatic\.com\/[^)]+/g) ?? [])]) {
          latin = latin.split(url).join(await toDataUri(url, 'font/woff2'))
        }
        return html
          .replace(/\s*<link rel="preconnect"[^>]*>/g, '')
          .replace(/\s*<link href="https:\/\/fonts\.googleapis\.com[^>]*>/g, '')
          .replace('</head>', `<style>${latin}</style>\n</head>`)
      },
    },
  }
}

export default defineConfig({
  plugins: [inlineFonts(), viteSingleFile()],
  base: './',
  build: { outDir: 'dist-single', chunkSizeWarningLimit: 800 },
})
