#!/usr/bin/env node
// Persistent Playwright browser helper for the Kanban verification skill.
// Connects over CDP to a Chromium process this helper started, so separate
// commands share one browser session, cookies and tabs.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { chromium } from '../../../../frontend/node_modules/playwright/index.mjs'

const HOME_DIR = process.env.KANBAN_VERIFY_HOME || join(process.env.TMPDIR || '/tmp', 'kanban-verify')
const STATE_FILE = join(HOME_DIR, 'state.env')
const BROWSER_PID_FILE = join(HOME_DIR, 'browser.pid')
const ACTIVE_FILE = join(HOME_DIR, 'browser.active')
const PROFILE_DIR = join(HOME_DIR, 'chromium-profile')

function die(message) {
  process.stderr.write(`browser: ${message}\n`)
  process.exit(1)
}

function readState() {
  if (!existsSync(STATE_FILE)) {
    die(`no verification instance state at ${STATE_FILE}; run verify-kanban launch first`)
  }
  const state = {}
  for (const line of readFileSync(STATE_FILE, 'utf8').split('\n')) {
    const index = line.indexOf('=')
    if (index > 0) state[line.slice(0, index)] = line.slice(index + 1)
  }
  if (!state.FRONTEND_URL) die(`state file ${STATE_FILE} has no FRONTEND_URL`)
  return state
}

function parseArgs(args) {
  const opts = {}
  const positional = []
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]
    if (arg.startsWith('--')) {
      const key = arg.slice(2)
      if (key === 'exact' || key === 'full-page') {
        opts[key] = true
      } else {
        if (i + 1 >= args.length) die(`missing value for ${arg}`)
        opts[key] = args[i + 1]
        i += 1
      }
    } else {
      positional.push(arg)
    }
  }
  return { opts, positional }
}

function writeOutput(text) {
  return new Promise((done) => {
    process.stdout.write(text, () => done())
  })
}

async function finish(code = 0, text = '') {
  if (text) await writeOutput(text)
  process.exit(code)
}

function readActiveIndex() {
  if (!existsSync(ACTIVE_FILE)) return 0
  const value = Number.parseInt(readFileSync(ACTIVE_FILE, 'utf8').trim(), 10)
  return Number.isFinite(value) && value >= 0 ? value : 0
}

function writeActiveIndex(index) {
  writeFileSync(ACTIVE_FILE, String(index))
}

function devToolsPort() {
  const portFile = join(PROFILE_DIR, 'DevToolsActivePort')
  if (!existsSync(portFile)) die('Chromium DevToolsActivePort is missing; restart with browser.mjs start')
  const port = readFileSync(portFile, 'utf8').split('\n')[0].trim()
  if (!port) die('Chromium DevToolsActivePort is empty; restart with browser.mjs start')
  return port
}

async function connect() {
  const state = readState()
  if (!existsSync(BROWSER_PID_FILE)) {
    die('browser is not started; run: node .agents/skills/verify-kanban/scripts/browser.mjs start')
  }
  const port = devToolsPort()
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
  const context = browser.contexts()[0]
  if (!context) die('Chromium has no browser context')
  const pages = context.pages().filter((candidate) => !candidate.isClosed())
  const active = readActiveIndex()
  let page = pages[active] ?? pages[0]
  if (!page) {
    page = await context.newPage()
    writeActiveIndex(0)
  }
  page.setDefaultTimeout(10000)
  return { state, browser, context, page, pages }
}

async function waitForPortFile() {
  const portFile = join(PROFILE_DIR, 'DevToolsActivePort')
  const deadline = Date.now() + 20000
  while (Date.now() < deadline) {
    if (existsSync(portFile) && readFileSync(portFile, 'utf8').trim()) return
    await new Promise((done) => setTimeout(done, 100))
  }
  die('Chromium did not open its DevTools port within 20s')
}

async function cmdStart() {
  readState()
  if (existsSync(BROWSER_PID_FILE)) {
    const pid = Number.parseInt(readFileSync(BROWSER_PID_FILE, 'utf8').trim(), 10)
    if (Number.isFinite(pid)) {
      try {
        process.kill(pid, 0)
        if (existsSync(join(PROFILE_DIR, 'DevToolsActivePort'))) {
          await finish(0, `browser already running (PID ${pid})\n`)
        }
      } catch {
        // stale PID file; replace below
      }
    }
  }
  rmSync(PROFILE_DIR, { recursive: true, force: true })
  mkdirSync(PROFILE_DIR, { recursive: true })
  rmSync(BROWSER_PID_FILE, { force: true })
  rmSync(ACTIVE_FILE, { force: true })
  const executable = chromium.executablePath()
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-sync',
    '--disable-extensions',
    '--hide-scrollbars',
    '--window-size=1440,900',
    `--user-data-dir=${PROFILE_DIR}`,
    '--remote-debugging-port=0',
    'about:blank',
  ]
  const child = spawn(executable, args, { detached: true, stdio: 'ignore' })
  child.unref()
  writeFileSync(BROWSER_PID_FILE, String(child.pid))
  writeActiveIndex(0)
  await waitForPortFile()
  await finish(0, `browser started (PID ${child.pid}, profile ${PROFILE_DIR})\n`)
}

async function cmdStop() {
  if (!existsSync(BROWSER_PID_FILE)) {
    rmSync(PROFILE_DIR, { recursive: true, force: true })
    rmSync(ACTIVE_FILE, { force: true })
    await finish(0, 'browser is not running\n')
  }
  const pid = Number.parseInt(readFileSync(BROWSER_PID_FILE, 'utf8').trim(), 10)
  if (Number.isFinite(pid)) {
    let cmdline = ''
    try {
      cmdline = readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' ')
    } catch {
      // process already gone
    }
    if (cmdline.includes('chromium-profile')) {
      try {
        process.kill(-pid, 'SIGTERM')
      } catch {
        // group already gone
      }
      const deadline = Date.now() + 5000
      while (Date.now() < deadline) {
        try {
          process.kill(-pid, 0)
          await new Promise((done) => setTimeout(done, 100))
        } catch {
          break
        }
      }
      try {
        process.kill(-pid, 'SIGKILL')
      } catch {
        // group gone
      }
    } else if (cmdline) {
      process.stderr.write(`browser: refusing to kill PID ${pid}: command line does not match chromium-profile\n`)
    }
  }
  rmSync(BROWSER_PID_FILE, { force: true })
  rmSync(ACTIVE_FILE, { force: true })
  rmSync(PROFILE_DIR, { recursive: true, force: true })
  await finish(0, 'browser stopped\n')
}

function resolveLocator(page, opts) {
  let root = page
  if (opts.dialog) {
    const dialog = root.getByRole('dialog', { name: opts.dialog })
    const alertDialog = root.getByRole('alertdialog', { name: opts.dialog })
    root = dialog.or(alertDialog)
  }
  if (opts.lane) {
    root = root
      .getByRole('heading', { name: opts.lane, level: 3 })
      .locator('xpath=ancestor::section[1]')
  }
  if (opts.card) {
    root = root.getByRole('article', { name: opts.card })
  }
  if (opts.selector) return root.locator(opts.selector)
  if (opts.role) {
    const options = {}
    if (opts.name !== undefined) {
      options.name = opts.name
      options.exact = Boolean(opts.exact)
    }
    if (opts.level !== undefined) options.level = Number(opts.level)
    return root.getByRole(opts.role, options)
  }
  if (opts.label !== undefined) {
    return root.getByLabel(opts.label, { exact: Boolean(opts.exact) })
  }
  if (opts.text !== undefined) {
    return root.getByText(opts.text, { exact: Boolean(opts.exact) })
  }
  if (opts.placeholder !== undefined) {
    return root.getByPlaceholder(opts.placeholder, { exact: Boolean(opts.exact) })
  }
  die('locator required: --role/--name, --label, --text, --placeholder or --selector')
}

async function withPage(action) {
  const connection = await connect()
  try {
    await action(connection)
  } finally {
    // Disconnect the CDP session without closing the shared Chromium process.
    if (connection.browser._connection) {
      try {
        connection.browser._connection.close()
      } catch {
        // ignore disconnect failures
      }
    }
  }
}

async function main() {
  const [command, ...rest] = process.argv.slice(2)
  if (!command) {
    die('usage: browser.mjs {start|stop|goto|reload|click|fill|focus|press|drag|wait|wait-gone|count|text|titles|value|eval|aria|screenshot|url|title|open-tab|tab-select|tab-list}')
  }
  if (command === 'start') return cmdStart()
  if (command === 'stop') return cmdStop()

  const { opts, positional } = parseArgs(rest)
  const { state } = (() => {
    // connect() validates state, but commands that do not need a page still
    // require a launched instance.
    return { state: readState() }
  })()
  const baseUrl = state.FRONTEND_URL.replace(/\/$/, '')

  await withPage(async ({ page, context }) => {
    switch (command) {
      case 'goto': {
        const target = positional[0]
        if (!target) die('goto needs a path or URL')
        const url = /^https?:\/\//.test(target) ? target : `${baseUrl}${target.startsWith('/') ? target : `/${target}`}`
        await page.goto(url, { waitUntil: 'domcontentloaded' })
        await finish(0, `${page.url()}\n`)
      }
      case 'reload': {
        await page.reload({ waitUntil: 'domcontentloaded' })
        await finish(0, `${page.url()}\n`)
      }
      case 'click': {
        const locator = resolveLocator(page, opts)
        await locator.click()
        await finish(0, 'clicked\n')
      }
      case 'fill': {
        if (opts.value === undefined) die('fill needs --value')
        const locator = resolveLocator(page, opts)
        await locator.fill(opts.value)
        await finish(0, 'filled\n')
      }
      case 'focus': {
        const locator = resolveLocator(page, opts)
        await locator.focus()
        await finish(0, 'focused\n')
      }
      case 'press': {
        if (!opts.key) die('press needs --key')
        await page.keyboard.press(opts.key)
        await finish(0, `pressed ${opts.key}\n`)
      }
      case 'drag': {
        if (!opts.name) die('drag needs --name <card title>')
        if (!opts.into) die('drag needs --into <column name>')
        const card = page.getByRole('article', { name: opts.name })
        const lane = page
          .getByRole('heading', { name: opts.into, level: 3 })
          .locator('xpath=ancestor::section[1]')
        await card.hover()
        await page.mouse.down()
        const target = await lane.boundingBox()
        if (!target) die(`the lane "${opts.into}" has no bounding box`)
        await page.mouse.move(target.x + target.width / 2, target.y + target.height - 24, {
          steps: 20,
        })
        await page.mouse.up()
        await finish(0, `dragged ${opts.name} into ${opts.into}\n`)
      }
      case 'wait': {
        const locator = resolveLocator(page, opts)
        await locator.waitFor({ state: 'visible' })
        await finish(0, 'visible\n')
      }
      case 'wait-gone': {
        const locator = resolveLocator(page, opts)
        await locator.waitFor({ state: 'detached' })
        await finish(0, 'gone\n')
      }
      case 'count': {
        const locator = resolveLocator(page, opts)
        await finish(0, `${await locator.count()}\n`)
      }
      case 'text': {
        const locator = resolveLocator(page, opts)
        const text = await locator.innerText()
        await finish(0, `${text}\n`)
      }
      case 'value': {
        const locator = resolveLocator(page, opts)
        await finish(0, `${await locator.inputValue()}\n`)
      }
      case 'titles': {
        if (!opts.lane) die('titles needs --lane')
        const root = page
          .getByRole('heading', { name: opts.lane, level: 3 })
          .locator('xpath=ancestor::section[1]')
        const titles = await root.getByRole('article').evaluateAll((articles) =>
          articles.map((article) => article.innerText.split('\n')[0]),
        )
        await finish(0, `${JSON.stringify(titles)}\n`)
      }
      case 'eval': {
        const expression = positional.join(' ')
        if (!expression) die('eval needs an expression')
        const result = await page.evaluate(expression)
        await finish(0, `${JSON.stringify(result) ?? 'undefined'}\n`)
      }
      case 'aria': {
        if (!opts.path) die('aria needs --path')
        const target = resolve(opts.path)
        mkdirSync(dirname(target), { recursive: true })
        const snapshot = await page.locator('body').ariaSnapshot()
        writeFileSync(target, `${snapshot}\n`)
        await finish(0, `${target}\n`)
      }
      case 'screenshot': {
        if (!opts.path) die('screenshot needs --path')
        const target = resolve(opts.path)
        mkdirSync(dirname(target), { recursive: true })
        await page.screenshot({ path: target, fullPage: Boolean(opts['full-page']) })
        await finish(0, `${target}\n`)
      }
      case 'url': {
        await finish(0, `${page.url()}\n`)
      }
      case 'title': {
        await finish(0, `${await page.title()}\n`)
      }
      case 'open-tab': {
        const newPage = await context.newPage()
        newPage.setDefaultTimeout(10000)
        const target = positional[0]
        if (target) {
          const url = /^https?:\/\//.test(target) ? target : `${baseUrl}${target.startsWith('/') ? target : `/${target}`}`
          await newPage.goto(url, { waitUntil: 'domcontentloaded' })
        }
        const pages = context.pages().filter((candidate) => !candidate.isClosed())
        const index = pages.indexOf(newPage)
        writeActiveIndex(index >= 0 ? index : 0)
        await finish(0, `tab ${index >= 0 ? index : 0}: ${newPage.url()}\n`)
      }
      case 'tab-select': {
        if (opts.index === undefined) die('tab-select needs --index')
        const index = Number.parseInt(opts.index, 10)
        const pages = context.pages().filter((candidate) => !candidate.isClosed())
        if (!Number.isInteger(index) || index < 0 || index >= pages.length) {
          die(`tab index ${opts.index} is out of range (0..${pages.length - 1})`)
        }
        writeActiveIndex(index)
        await finish(0, `tab ${index}: ${pages[index].url()}\n`)
      }
      case 'tab-list': {
        const pages = context.pages().filter((candidate) => !candidate.isClosed())
        const result = await Promise.all(
          pages.map(async (candidate, index) => ({
            index,
            url: candidate.url(),
            title: await candidate.title(),
          })),
        )
        await finish(0, `${JSON.stringify(result)}\n`)
      }
      default:
        die(`unknown command: ${command}`)
    }
  })
}

main().catch((error) => {
  process.stderr.write(`browser: ${error?.message ?? String(error)}\n`)
  process.exit(1)
})
