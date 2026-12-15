import { createHash } from 'node:crypto'
import {
  existsSync,
  readFileSync,
  readdirSync,
  lstatSync,
  realpathSync,
  writeFileSync,
  renameSync,
} from 'node:fs'
import { dirname, join, resolve, relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { errorMessage, loadModuleIfPresent, readProjectRoot } from './prototype-files.mjs'
import type { PrototypeFlags, PrototypeSpec, StateRegistry } from './prototype-files.mjs'

interface LockSnapshot {
  wholePrototype: boolean
  projectRoot: string
  files: Record<string, string | null>
  createdAt: string
}

interface LockStore {
  version: 1
  locks: Record<string, LockSnapshot>
  released?: string[]
}

export interface LockOptions {
  files?: string[]
}

interface MeasurementSummary {
  headless?: boolean
  checked: number
  uncheckedStates?: string[]
  runs: number
  failed: number
  passed: number
}

export const LOCK_FILE = '.prototype-locks.json'
const EXCLUDED = new Set([LOCK_FILE, '.review-feedback.json', '.git', 'node_modules', '.DS_Store'])
const readStore = (directory: string): LockStore => {
  const path = join(directory, LOCK_FILE)
  if (!existsSync(path)) return { version: 1, locks: {}, released: [] }
  const store = JSON.parse(readFileSync(path, 'utf8')) as LockStore
  if (store.version !== 1 || !store.locks || typeof store.locks !== 'object' || Array.isArray(store.locks))
    throw new Error('Invalid prototype lock file')
  return store
}
const legacyLocks = (directory: string): string[] => {
  const path = join(directory, 'notes.js')
  if (!existsSync(path)) return []
  const source = readFileSync(path, 'utf8').replace(/\/\/[^\n]*/g, '')
  const list = source.match(/\blockedAreas\s*:\s*\[([^\]]*)\]/)?.[1] ?? ''
  return [...list.matchAll(/['"]([^'"]+)['"]/g)].map((match) => match[1])
}
export const readLocks = (directory: string): string[] => {
  const store = readStore(directory)
  return [
    ...new Set([
      ...Object.keys(store.locks),
      ...legacyLocks(directory).filter((area) => !(store.released ?? []).includes(area)),
    ]),
  ]
}
const digest = (path: string): string | null => {
  if (!existsSync(path)) return null
  if (lstatSync(path).isSymbolicLink()) throw new Error(`Locked paths cannot be symbolic links: ${path}`)
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}
const walk = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (EXCLUDED.has(entry.name) || entry.name.startsWith(`${LOCK_FILE}.`)) return []
    const path = join(directory, entry.name)
    return entry.isDirectory() ? walk(path) : [path]
  })
const within = (root: string, path: string): boolean => {
  const location = relative(root, path)
  if (location.startsWith('..') || isAbsolute(location)) return false
  let ancestor = path
  while (!existsSync(ancestor) && dirname(ancestor) !== ancestor) ancestor = dirname(ancestor)
  const physical = relative(realpathSync(root), realpathSync(ancestor))
  return !physical.startsWith('..') && !isAbsolute(physical)
}
const snapshot = (directory: string, root: string, paths: readonly string[]): LockSnapshot['files'] =>
  Object.fromEntries(
    [...new Set(paths)].sort().map((path) => {
      if (!within(root, path)) throw new Error(`Lock path is outside the project: ${path}`)
      return [relative(directory, path), digest(path)]
    }),
  )
export const checkLocks = (directory: string): string[] => {
  try {
    const store = readStore(directory)
    const errors: string[] = []
    for (const area of readLocks(directory)) {
      const lock = store.locks[area]
      if (!lock) {
        errors.push(
          `Area "${area}" has a legacy lock without a snapshot; explicitly unlock it before editing.`,
        )
        continue
      }
      const root = resolve(directory, lock.projectRoot)
      for (const [storedPath, expected] of Object.entries(lock.files)) {
        const path = resolve(directory, storedPath)
        if (!within(root, path)) throw new Error('Lock path is outside the project')
        if (digest(path) !== expected)
          errors.push(
            `Locked area "${area}" changed: ${relative(directory, path)}. Explicitly unlock the area before editing.`,
          )
      }
      if (lock.wholePrototype) {
        for (const path of walk(directory))
          if (!(relative(directory, path) in lock.files))
            errors.push(`Locked area "${area}" gained file: ${relative(directory, path)}.`)
      }
    }
    return errors
  } catch (error) {
    return [`Cannot verify prototype locks: ${errorMessage(error)}`]
  }
}
export const assertFilesUnlocked = (directory: string, paths: readonly string[]): void => {
  const store = readStore(directory)
  for (const area of readLocks(directory)) {
    const lock = store.locks[area]
    if (
      !lock ||
      lock.wholePrototype ||
      paths.some((path) => relative(directory, resolve(path)) in lock.files)
    )
      throw new Error(`Area "${area}" is locked. Explicitly unlock it before mirroring files.`)
  }
}
export const setLock = async (
  directory: string,
  area: string,
  locked: boolean,
  { files }: LockOptions = {},
): Promise<string[]> => {
  directory = resolve(directory)
  if (typeof area !== 'string' || !area.trim() || ['__proto__', 'constructor', 'prototype'].includes(area))
    throw new Error('A valid area ID is required')
  const store = readStore(directory)
  if (locked) {
    if (readLocks(directory).includes(area))
      throw new Error(`Area "${area}" is already locked; explicitly unlock before replacing its snapshot`)
    const errors = checkLocks(directory)
    if (errors.length) throw new Error(errors.join('\n'))
    const spec = await loadModuleIfPresent<PrototypeSpec>(directory, 'spec.js')
    const projectRoot = readProjectRoot(directory, spec)
    const moves = spec?.moves ?? []
    const selected = files?.length ? files.map((path) => resolve(directory, path)) : walk(directory)
    const protectedMoves = files?.length
      ? moves.filter(
          (move) =>
            ['shared', 'token'].includes(move.kind) || selected.includes(resolve(directory, move.from)),
        )
      : moves
    const paths = [
      ...selected,
      ...['spec.js', 'states.js', 'notes.js', 'core/constants.js'].map((file) => join(directory, file)),
      ...protectedMoves.flatMap((move) => [resolve(directory, move.from), resolve(projectRoot, move.to)]),
    ]
    // Follow local imports from protected files, including production shared dependencies.
    const visited = new Set<string>()
    const visit = (path: string): void => {
      if (visited.has(path)) return
      if (!within(projectRoot, path)) throw new Error(`Lock dependency is outside the project: ${path}`)
      visited.add(path)
      if (!existsSync(path) || !/\.(?:[cm]?[jt]sx?|css)$/.test(path)) return
      const source = readFileSync(path, 'utf8')
      for (const match of source.matchAll(
        /(?:from\s*|import\s*\(?\s*|require\s*\(\s*|@import\s*)['"](\.[^'"]+)['"]/g,
      )) {
        const base = resolve(dirname(path), match[1])
        const dependency = [
          base,
          ...['.js', '.jsx', '.ts', '.tsx', '.mjs', '.css', '/index.js', '/index.ts', '/index.tsx'].map(
            (suffix) => base + suffix,
          ),
        ].find((candidate) => existsSync(candidate) && lstatSync(candidate).isFile())
        if (dependency) visit(dependency)
      }
    }
    paths.forEach(visit)
    store.locks[area] = {
      wholePrototype: !files?.length,
      projectRoot: relative(directory, projectRoot),
      files: snapshot(directory, projectRoot, [...visited]),
      createdAt: new Date().toISOString(),
    }
    store.released = (store.released ?? []).filter((item) => item !== area)
  } else {
    delete store.locks[area]
    store.released = [...new Set([...(store.released ?? []), area])]
  }
  const path = join(directory, LOCK_FILE)
  const temporary = `${path}.${process.pid}.tmp`
  writeFileSync(temporary, `${JSON.stringify(store, null, 2)}\n`)
  renameSync(temporary, path)
  return readLocks(directory)
}
export const verifyAndLock = async (
  directory: string,
  area: string,
  options: LockOptions = {},
): Promise<string[]> => {
  const statesModule = await loadModuleIfPresent<StateRegistry>(resolve(directory), 'states.js')
  const flags = await loadModuleIfPresent<PrototypeFlags>(resolve(directory), 'core/constants.js')
  const beforeOnly = flags?.BEFORE_ONLY === true
  if (!(statesModule?.states ?? []).some((state) => state.area === area))
    throw new Error(`No states for area "${area}"`)
  if (!beforeOnly) {
    const states = (statesModule?.states ?? [])
      .filter((state) => state.area === area)
      .map((state) => state.id)
    if (!states.length) throw new Error(`No states for area "${area}"`)
    const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'measure-prototype.mjs')
    const run = spawnSync(
      process.execPath,
      [script, resolve(directory), '--mode', 'values', '--states', states.join(',')],
      { encoding: 'utf8' },
    )
    let result: MeasurementSummary
    try {
      result = JSON.parse(run.stdout) as MeasurementSummary
    } catch {
      throw new Error(run.stderr?.trim() || 'Measurement did not return JSON')
    }
    if (
      run.status !== 0 ||
      result.headless === false ||
      !result.checked ||
      result.uncheckedStates?.length ||
      !(result.runs > 0) ||
      result.failed !== 0 ||
      result.passed !== result.runs
    )
      throw new Error('Lock requires a passing headless values measurement for every area state')
  }
  return setLock(directory, area, true, options)
}
