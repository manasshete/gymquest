// Package Vite's single entry point so it can be opened directly from disk.
import { readFileSync, writeFileSync } from 'node:fs'
const read = (path) => readFileSync('dist/' + path, 'utf8')
const dataURI = (type, path) =>
  'data:' + type + ';base64,' + readFileSync('dist/' + path).toString('base64')
const icon = dataURI('image/svg+xml', 'barbell.svg')
const html = read('index.html')
  .replace(/\n[ \t]*<script\b(?=[^>]*\bdata-web-only\b)[^>]*><\/script>/g, '')
  .replace(/<link rel="stylesheet"[^>]+href="\/([^"]+)"[^>]*>/, (_, path) => {
    const css = read(path).replace(
      /url\(["']?\/([^"')]+)["']?\)/g,
      (_, asset) => 'url(' + dataURI(asset.endsWith('.woff2') ? 'font/woff2' : 'image/webp', asset) + ')',
    )
    return '<style>' + css + '</style>'
  })
  .replace(
    /<script type="module"[^>]+src="\/([^"]+)"[^>]*><\/script>/,
    (_, path) =>
      '<script type="module">' + read(path).replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replaceAll('/barbell.svg', icon)
if (/\b(?:src|href)="\/|url\(\/|\/assets\/index-/.test(html) || !html.includes('data:image/webp'))
  throw Error('Missing bundled assets')
const licenses = [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  '@supabase/supabase-js',
  '@fontsource/jersey-10',
  '@fontsource/space-mono',
  '@fontsource-variable/dm-sans',
]
  .map((pkg) => pkg + '\n' + readFileSync('node_modules/' + pkg + '/LICENSE', 'utf8'))
  .join('\n\n')
writeFileSync(
  process.argv[2] ?? 'GymQuest.html',
  html + '\n<!--\n' + licenses.replaceAll('--', '—') + '\n-->\n<!-- GymQuest build complete -->\n',
)
