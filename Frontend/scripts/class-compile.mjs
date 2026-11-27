#!/usr/bin/env node
/**
 * Asks Tailwind itself whether a class name compiles. Unlike grepping the app
 * stylesheet, this distinguishes "invalid utility" from "valid but unused",
 * because the probe file is the only content source for the run.
 *
 * usage: node scripts/class-compile.mjs bg-violet-500/8 "hover:bg-ai/15" ...
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const TMP = join(ROOT, '.class-probe')
const names = process.argv.slice(2)
if (!names.length) { console.error('pass class names as arguments'); process.exit(1) }

rmSync(TMP, { recursive: true, force: true })
mkdirSync(TMP, { recursive: true })
writeFileSync(join(TMP, 'probe.html'), `<!doctype html><body><div class="${names.join(' ')}"></div>`)
writeFileSync(join(TMP, 'in.css'), '@tailwind utilities;')

let out = ''
try {
  execFileSync('npx',
    ['tailwindcss', '-c', join(ROOT, 'tailwind.config.js'), '-i', join(TMP, 'in.css'),
     '--content', join(TMP, 'probe.html'), '-o', join(TMP, 'out.css')],
    { cwd: ROOT, encoding: 'utf8', shell: true })
  out = readFileSync(join(TMP, 'out.css'), 'utf8')
} catch (e) {
  console.error('tailwind failed: ' + String(e.stderr || e.message).slice(0, 600))
  rmSync(TMP, { recursive: true, force: true })
  process.exit(1)
}
rmSync(TMP, { recursive: true, force: true })

const emitted = new Set()
for (const block of out.split('{').slice(0, -1)) {
  const selector = block.split(/,|}/).pop()
  for (const m of selector.matchAll(/\.((?:\\.|[-A-Za-z0-9_])+)/g)) emitted.add(m[1].replace(/\\/g, ''))
}
for (const n of names) console.log(`${emitted.has(n) ? 'COMPILES' : 'INVALID '}  ${n}`)
