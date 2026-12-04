import { readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'dist-single')
const inputHtml = path.join(outDir, 'single.html')
const outputHtml = path.join(outDir, 'chirp.html')
const inlinedAssetPaths = new Set()

function attribute(tag, name) {
  const match = tag.match(new RegExp('\\b' + name + '="([^"]*)"', 'i'))
  return match?.[1]
}

function localAssetPath(url) {
  const pathname = decodeURIComponent(new URL(url, 'https://chirp.invalid/').pathname)
  const relative = pathname.replace(/^\/+/, '')
  const file = path.resolve(outDir, relative)
  if (file !== outDir && !file.startsWith(outDir + path.sep)) {
    throw new Error('Refusing to inline an asset outside dist-single: ' + url)
  }
  return file
}

async function replaceAsync(source, regex, replacer) {
  const matches = [...source.matchAll(regex)]
  let result = source
  for (const match of matches.reverse()) {
    const replacement = await replacer(...match)
    result = result.slice(0, match.index) + replacement + result.slice(match.index + match[0].length)
  }
  return result
}

let html = await readFile(inputHtml, 'utf8')
let inlinedScripts = 0
let inlinedStyles = 0
const inlinedCss = []

html = await replaceAsync(html, /<script\b[^>]*>[\s\S]*?<\/script>/gi, async (tag) => {
  const src = attribute(tag, 'src')
  if (!src) return tag
  const file = localAssetPath(src)
  const js = await readFile(file, 'utf8')
  inlinedAssetPaths.add(file)
  inlinedScripts += 1
  return '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script>'
})

html = await replaceAsync(html, /<link\b[^>]*>/gi, async (tag) => {
  const rel = (attribute(tag, 'rel') || '').toLowerCase()
  if (rel === 'stylesheet') {
    const href = attribute(tag, 'href')
    if (!href) throw new Error('Stylesheet link is missing href.')
    const file = localAssetPath(href)
    const css = await readFile(file, 'utf8')
    inlinedAssetPaths.add(file)
    inlinedStyles += 1
    inlinedCss.push(css)
    return '<style>\n' + css.replace(/<\/style/gi, '<\\/style') + '\n</style>'
  }
  if (rel === 'modulepreload') return ''
  return tag
})

if (inlinedScripts !== 1) {
  throw new Error('Expected one application JS bundle, inlined ' + inlinedScripts + '.')
}
if (inlinedStyles < 1) {
  throw new Error('No compiled stylesheet was inlined.')
}
if (/<script\b[^>]*\bsrc\s*=/i.test(html)) {
  throw new Error('The HTML still contains an external script reference.')
}
if (/<link\b[^>]*\bhref\s*=/i.test(html)) {
  throw new Error('The HTML still contains an external linked resource.')
}
if (/<(?:img|audio|video|source|iframe)\b[^>]*\bsrc\s*=/i.test(html)) {
  throw new Error('The HTML still contains an external media resource.')
}
for (const css of inlinedCss) {
  for (const match of css.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) {
    const url = match[2].trim()
    if (url && !url.startsWith('data:') && !url.startsWith('#')) {
      throw new Error('The CSS still references an external asset: ' + url)
    }
  }
}
if (!html.includes('data:font/woff;base64,')) {
  throw new Error('The embedded Unifont font was not found in the final HTML.')
}

for (const file of inlinedAssetPaths) await rm(file, { force: true })

const assetsDir = path.join(outDir, 'assets')
try {
  const remaining = await readdir(assetsDir)
  if (remaining.length > 0) {
    throw new Error('Uninlined build assets remain: ' + remaining.join(', '))
  }
  await rm(assetsDir, { recursive: true, force: true })
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}

await writeFile(inputHtml, html)
await rename(inputHtml, outputHtml)
const bytes = (await stat(outputHtml)).size
console.log('Built dist-single/chirp.html (' + (bytes / 1024 / 1024).toFixed(2) + ' MiB), with all JS, CSS and font assets embedded.')
