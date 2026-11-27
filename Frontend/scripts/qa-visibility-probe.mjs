import { chromium } from '@playwright/test'

const browser = await chromium.launch({ channel: 'msedge', headless: false })
const ctx = await browser.newContext()
const a = await ctx.newPage()
await a.goto('data:text/html,<title>A</title><h1>A</h1>')
const b = await ctx.newPage()
await b.goto('data:text/html,<title>B</title><h1>B</h1>')
await b.bringToFront()

const stateB = await b.evaluate(() => ({ hidden: document.hidden, focus: document.hasFocus() }))
const stateA = await a.evaluate(() => ({ hidden: document.hidden, focus: document.hasFocus() }))
console.log('after B front — A:', stateA, 'B:', stateB)

await a.bringToFront()
const stateA2 = await a.evaluate(() => ({ hidden: document.hidden, focus: document.hasFocus() }))
console.log('after A front — A:', stateA2)

await browser.close()
