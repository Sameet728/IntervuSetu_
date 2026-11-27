#!/usr/bin/env node
/**
 * Reports every class name in src/ that Tailwind cannot compile. Candidates are
 * any string token in a .jsx file that begins with a known utility prefix, so
 * nothing depends on how the className was written (literal, template, cx(),
 * style-map object). Variants of hand-authored classes (hover:bg-inset) are
 * caught too, because Tailwind cannot generate variants for them.
 *
 * usage: node scripts/dead-classes.mjs [--all]
 */
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const SRC = join(ROOT, 'src')
const TMP = join(ROOT, '.class-probe')

const PREFIXES = `text|bg|border|rounded|ring|shadow|font|leading|tracking|opacity|translate|scale|rotate|skew|cursor|select|pointer|whitespace|break|overflow|object|align|list|sr|underline|uppercase|lowercase|capitalize|truncate|italic|antialiased|resize|visible|invisible|isolate|order|col|row|grid|flex|items|justify|self|content|place|basis|grow|shrink|auto|static|fixed|absolute|relative|sticky|block|inline|hidden|top|left|right|bottom|inset|z|space|divide|from|via|to|backdrop|fill|stroke|aspect|animation|animate|transition|duration|ease|delay|mix|blend|filter|blur|brightness|contrast|grayscale|invert|saturate|sepia|drop|snap|touch|will|appearance|columns|min|max|w|h|p|m|gap`

const VARIANT = `(?:[a-z-]+(?::[a-z-]+)*:)?(?:sm|md|lg|xl|2xl|max-sm|max-md|max-lg|hover|focus|focus-visible|focus-within|active|dark|group-hover(?:/[a-z]+)?|peer-checked|first|last|odd|even|placeholder|disabled|checked|motion-safe|motion-reduce|only|marker|file|selection):`
const TOKEN_RE = new RegExp(`^(?:${VARIANT})*(?:${PREFIXES})(?:-[a-z0-9.\\[\\]#%/,(){}:*+-]*)?$`)

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.jsx?$/.test(name)) out.push(p)
  }
  return out
}

const authored = new Set()
for (const m of readFileSync(join(SRC, 'index.css'), 'utf8').matchAll(/\.([-a-zA-Z0-9_]+)\s*[{,:.\s]/g)) authored.add(m[1])

const found = new Map()
for (const file of walk(SRC)) {
  const rel = file.replace(SRC, 'src').replace(/\\/g, '/')
  const src = readFileSync(file, 'utf8')
  for (const m of src.matchAll(/["'`]([^"'`\n]{2,400})["'`]/g)) {
    for (const raw of m[1].split(/[\s,]+/)) {
      const tok = raw.trim()
      if (!tok || tok.includes('${') || tok.includes('\\')) continue
      if (!TOKEN_RE.test(tok)) continue
      const base = tok.split(':').pop()
      if (authored.has(base) && !tok.includes('-' + base) && tok === base) continue
      if (!found.has(tok)) found.set(tok, new Set())
      found.get(tok).add(rel)
    }
  }
}

const names = [...found.keys()].sort()
rmSync(TMP, { recursive: true, force: true })
mkdirSync(TMP, { recursive: true })
writeFileSync(join(TMP, 'probe.html'), `<!doctype html><body><div class="${names.join(' ')}"></div>`)
writeFileSync(join(TMP, 'in.css'), '@tailwind utilities;')

try {
  execFileSync('npx', ['tailwindcss', '-c', join(ROOT, 'tailwind.config.js'), '-i', join(TMP, 'in.css'),
    '--content', join(TMP, 'probe.html'), '-o', join(TMP, 'out.css')], { cwd: ROOT, encoding: 'utf8', shell: true, stdio: 'ignore' })
} catch (e) {
  console.error('tailwind failed: ' + String(e.stderr || e.message).slice(0, 600))
  process.exit(1)
}
const out = readFileSync(join(TMP, 'out.css'), 'utf8')
rmSync(TMP, { recursive: true, force: true })

const emitted = new Set()
for (const block of out.split('{').slice(0, -1)) {
  const selector = block.split(/,|}/).pop()
  for (const m of selector.matchAll(/\.((?:\\.|[-A-Za-z0-9_])+)/g)) emitted.add(m[1].replace(/\\/g, ''))
}

const dead = names.filter((n) => !emitted.has(n))
console.log(`\nchecked ${names.length} utility-looking class names — ${dead.length} do not compile\n`)
const byFile = new Map()
for (const d of dead) for (const f of found.get(d)) { if (!byFile.has(f)) byFile.set(f, []); byFile.get(f).push(d) }
for (const [f, list] of [...byFile].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`${f}\n  ${[...new Set(list)].sort().join('\n  ')}`)
}
