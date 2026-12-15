#!/usr/bin/env node
import { runIfMain } from './lib/entrypoint.mjs'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  errorMessage,
  loadModuleIfPresent,
  optionText,
  readOptions,
  readProjectRoot,
} from './lib/prototype-files.mjs'
import type { PrototypeSpec, PrototypeState, SpecValue, StateRegistry } from './lib/prototype-files.mjs'
import { servePrototype } from './lib/serve-prototype.mjs'

interface ControlsModule {
  getOptionValues: (controlId: 'width') => string[]
}

interface SpecCheckModule {
  appliesToState: (value: SpecValue, state: PrototypeState) => boolean
}

interface MeasurementRun {
  state: string
  theme: string
  width: number
}

interface MeasurementFailure {
  kind: string
  key?: string
  selector?: string
  font?: string
  element?: string
  property?: string
  before?: unknown
  after?: unknown
  actual?: unknown
  expected?: unknown
  problem?: string | null
}

interface MeasurementResult extends Omit<MeasurementRun, 'state'> {
  state: string | null
  pass: boolean
  checked?: number
  failures: MeasurementFailure[]
}

interface FailureGroup {
  kind: string
  element: string | undefined
  problems: Set<string | null | undefined>
  states: Set<string | null>
  runs: Set<string>
}

interface FailureSummary {
  kind: string
  element: string | undefined
  problems: (string | null | undefined)[]
  states: (string | null)[]
  runs: number
}

interface MeasurementPage {
  goto: (url: string) => Promise<unknown>
  waitForFunction: (
    callback: () => boolean,
    argument: undefined,
    options: { timeout: number },
  ) => Promise<unknown>
  title: () => Promise<string>
  textContent: (selector: string) => Promise<string | null>
  evaluate: <Result>(callback: () => Result) => Promise<Result>
}

interface MeasurementBrowser {
  newPage: (options: { viewport: { width: number; height: number } }) => Promise<MeasurementPage>
  close: () => Promise<void>
}

interface Chromium {
  launch: (options?: { channel: string }) => Promise<MeasurementBrowser>
}

interface PlaywrightModule {
  chromium?: Chromium
  default?: { chromium?: Chromium }
}

// From dist/scripts, these URLs resolve to the package-root JavaScript assets.
const coreDirectory = new URL('../../assets/review-shell/core/', import.meta.url)
const { getOptionValues } = (await import(new URL('controls.js', coreDirectory).href)) as ControlsModule
const { appliesToState } = (await import(new URL('spec-check.js', coreDirectory).href)) as SpecCheckModule

const MODES = ['values', 'parity']
const DEFAULT_THEMES = ['light', 'dark']
const DEFAULT_WIDTHS = getOptionValues('width')
  .filter((value) => value !== 'fit')
  .map(Number)
const PLAYWRIGHT_PACKAGES = ['playwright', '@playwright/test', 'playwright-core']
const RESULT_TIMEOUT_MS = 30000
const EXIT_COULD_NOT_RUN = 1
const EXIT_FAILURES = 2

const HELP = `Usage: state-prototyping verify <prototype-dir> --mode ${MODES.join('|')} [--url <measure.html URL>] [--states a,b] [--themes light,dark] [--widths ${DEFAULT_WIDTHS.join(',')}]

values  the After renders every spec.values entry for the state, and its fonts loaded. An area locks only when this passes.
parity  Before and After differ only where spec.differences allows. Used when applying the prototype.
--url   an already served measure.html. Without it the script serves the prototype itself (vite.config.mjs, else static).
        Needs Playwright in the project; without it the URLs are printed to open by hand.
Defaults: states with a spec value (values) or every state (parity), themes ${DEFAULT_THEMES.join(',')}, widths ${DEFAULT_WIDTHS.join(',')}.

Prints JSON. Exit codes: 0 all passed (or URLs printed), ${EXIT_FAILURES} failures, ${EXIT_COULD_NOT_RUN} could not run.`

function fail(message: string, code: number = EXIT_COULD_NOT_RUN): never {
  console.error(`Error: ${message}`)
  process.exit(code)
}

export const runCommand = async (argumentsInput: string[]): Promise<void> => {
  const { options, positional } = readOptions(argumentsInput, ['help'])
  if (options.help) {
    console.log(HELP)
    process.exit(0)
  }
  const [prototypeArgument] = positional
  if (!prototypeArgument) fail(`a prototype folder is required.\n${HELP}`)
  const mode = optionText(options.mode)
  if (!mode || !MODES.includes(mode)) fail(`--mode must be one of: ${MODES.join(', ')}.`)
  const measureUrl = optionText(options.url)

  const prototypeDirectory = resolve(prototypeArgument)
  const constantsPath = join(prototypeDirectory, 'core', 'constants.js')
  const constants = existsSync(constantsPath) ? readFileSync(constantsPath, 'utf8') : ''
  if (/BEFORE_ONLY\s*=\s*true/.test(constants))
    fail('Before-only has no After: values and parity measurements are unavailable.', EXIT_FAILURES)
  if (mode === 'parity' && /COMPARISON_ENABLED\s*=\s*false/.test(constants))
    fail('Parity needs both Before and After.', EXIT_FAILURES)
  const [statesModule, spec] = await Promise.all([
    loadModuleIfPresent<StateRegistry>(prototypeDirectory, 'states.js'),
    loadModuleIfPresent<PrototypeSpec>(prototypeDirectory, 'spec.js'),
  ])
  if (!statesModule || !spec)
    fail(`${prototypeDirectory} needs states.js and spec.js. Run state-prototyping init first.`)
  if (!existsSync(join(prototypeDirectory, 'measure.html')))
    fail(`${prototypeDirectory} has no measure.html. Rerun state-prototyping init.`)

  const splitList = (value: string | undefined): string[] | undefined =>
    value
      ?.split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  const states = statesModule.states ?? []
  const values = spec.values ?? []
  const defaultStates =
    mode === 'values'
      ? states.filter((state) => values.some((value) => appliesToState(value, state)))
      : states
  const stateIds = splitList(optionText(options.states)) ?? defaultStates.map((state) => state.id)
  const unknownStates = stateIds.filter((id) => !states.some((state) => state.id === id))
  if (unknownStates.length) fail(`unknown state id(s): ${unknownStates.join(', ')}.`)
  if (mode === 'values' && !stateIds.length)
    fail('No spec.values apply to these states. Add the numbers the After must render.', EXIT_FAILURES)
  const themes = splitList(optionText(options.themes)) ?? DEFAULT_THEMES
  const widths = (splitList(optionText(options.widths)) ?? DEFAULT_WIDTHS).map(Number)

  const runs: MeasurementRun[] = stateIds.flatMap((state) =>
    themes.flatMap((theme) => widths.map((width) => ({ state, theme, width }))),
  )
  const toQuery = (run: MeasurementRun): string =>
    `?${new URLSearchParams({ mode, state: run.state, theme: run.theme, width: String(run.width) })}`

  const loadPlaywright = async (): Promise<{ name: string; chromium: Chromium } | undefined> => {
    const projectRequire = createRequire(join(readProjectRoot(prototypeDirectory, spec), 'package.json'))
    for (const name of PLAYWRIGHT_PACKAGES) {
      try {
        const module = (await import(pathToFileURL(projectRequire.resolve(name)).href)) as PlaywrightModule
        const chromium = module.chromium ?? module.default?.chromium
        if (chromium) return { name, chromium }
      } catch {}
    }
    return undefined
  }

  const printUrls = (reason: string): void => {
    console.log(
      JSON.stringify(
        {
          mode,
          headless: false,
          reason,
          urls: runs.map((run) => `${measureUrl ?? 'measure.html'}${toQuery(run)}`),
          next: 'Open each URL: its title becomes measure:pass or measure:fail and #measure-result holds the JSON. An area locks only when every values run passes.',
        },
        null,
        2,
      ),
    )
  }

  const describeFailure = (failure: MeasurementFailure): string | null | undefined => {
    if (failure.property && failure.before !== undefined)
      return `${failure.property} ${failure.before} → ${failure.after}`
    if (failure.property) return `${failure.property} ${failure.actual}, expected ${failure.expected}`
    return failure.problem
  }

  const groupFailures = (results: MeasurementResult[]): FailureSummary[] => {
    const groups = new Map<string, FailureGroup>()
    results
      .filter((result) => !result.pass)
      .forEach((result) =>
        result.failures.forEach((failure) => {
          const target = failure.key ?? failure.selector ?? failure.font ?? ''
          const groupKey = `${failure.kind} ${target}`
          let group = groups.get(groupKey)
          if (!group) {
            group = {
              kind: failure.kind,
              element: failure.element ?? failure.selector ?? failure.font,
              problems: new Set(),
              states: new Set(),
              runs: new Set(),
            }
            groups.set(groupKey, group)
          }
          group.problems.add(describeFailure(failure))
          group.states.add(result.state)
          group.runs.add(`${result.state} ${result.theme} ${result.width}`)
        }),
      )
    return [...groups.values()].map((group) => ({
      ...group,
      problems: [...group.problems],
      states: [...group.states],
      runs: group.runs.size,
    }))
  }

  const playwright = await loadPlaywright()
  if (!playwright) {
    printUrls(
      `Playwright is not installed in the project (looked for ${PLAYWRIGHT_PACKAGES.join(', ')}). Serve the project and open the URLs.`,
    )
    process.exit(0)
  }

  let browser: MeasurementBrowser
  try {
    browser = await playwright.chromium
      .launch()
      .catch(() => playwright.chromium.launch({ channel: 'chrome' }))
  } catch (error) {
    printUrls(
      `${playwright.name} is installed but Chromium did not launch: ${errorMessage(error).split('\n')[0]}`,
    )
    process.exit(0)
  }

  const served = measureUrl
    ? { url: measureUrl, close: () => {}, kind: 'given' }
    : await servePrototype(readProjectRoot(prototypeDirectory, spec), prototypeDirectory)
  const page = await browser.newPage({ viewport: { width: Math.max(...widths) + 64, height: 1000 } })
  const results: MeasurementResult[] = []
  for (const run of runs) {
    try {
      await page.goto(`${served.url}${toQuery(run)}`)
      await page.waitForFunction(() => /^measure:(pass|fail|error)$/.test(document.title), undefined, {
        timeout: RESULT_TIMEOUT_MS,
      })
      const result =
        (await page.title()) === 'measure:error'
          ? {
              ...run,
              pass: false,
              failures: [{ kind: 'setup', problem: await page.textContent('#summary') }],
            }
          : await page.evaluate(
              () => (window as unknown as { measureResult: MeasurementResult }).measureResult,
            )
      results.push(result)
    } catch (error) {
      results.push({
        ...run,
        pass: false,
        failures: [{ kind: 'setup', problem: errorMessage(error).split('\n')[0] }],
      })
    }
  }
  await browser.close()
  await served.close()

  const failedRuns = results.filter((result) => !result.pass).length
  console.log(
    JSON.stringify(
      {
        mode,
        served: served.kind,
        runs: results.length,
        checked: results.reduce((total, result) => total + (result.checked ?? 0), 0),
        uncheckedStates: stateIds.filter(
          (id) => !results.some((result) => result.state === id && (result.checked ?? 0) > 0),
        ),
        passed: results.length - failedRuns,
        failed: failedRuns,
        failures: groupFailures(results),
      },
      null,
      2,
    ),
  )
  if (failedRuns) process.exit(EXIT_FAILURES)
}

await runIfMain(import.meta.url, runCommand)
