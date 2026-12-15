import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

export const MIRROR_FOLDER = 'mirror'
export const MOVE_KINDS = ['token', 'shared', 'view', 'container']
const HASH_LENGTH = 16
const IGNORED_ENTRIES = new Set(['.DS_Store', '.gitkeep'])

export interface PrototypeArea {
  id: string
  label?: string
}

export interface PrototypeState {
  id: string
  area: string
  label?: string
  description?: string
  owner?: unknown
  boundary?: unknown
  limits?: unknown
  fixture?: unknown
  kind?: string
  transitions?: { action: string; to: string; afterMs?: number }[]
  [field: string]: unknown
}

export interface StateRegistry {
  title?: string
  entry?: string
  areas?: PrototypeArea[]
  states?: PrototypeState[]
}

export interface PrototypeNotes {
  lockedAreas?: string[]
  shared?: string[]
  areas?: Record<string, string[]>
  states?: Record<string, string[]>
}

export interface PrototypeReason {
  selector: string
  why: string
  props?: string[]
}

export interface NotesModule {
  notes?: PrototypeNotes
  reasons?: PrototypeReason[]
}

export interface SpecValue {
  area: string
  selector: string
  expected?: Record<string, string | number>
  states?: string[]
  themes?: string[]
}

export interface PrototypeMove {
  from: string
  to: string
  kind: string
  hook?: string
  base?: string
}

export interface PrototypeSpec {
  projectRoot?: string
  values?: SpecValue[]
  differences?: PrototypeReason[]
  moves?: PrototypeMove[]
}

export interface PrototypeFlags {
  BEFORE_ONLY?: boolean
}

export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export const hashFile = (file: string): string =>
  `sha256-${createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, HASH_LENGTH)}`

export const isInside = (directory: string, file: string): boolean => {
  const fromDirectory = relative(directory, file)
  return fromDirectory !== '' && !fromDirectory.startsWith('..') && !isAbsolute(fromDirectory)
}

export const toPosix = (path: string): string => path.split(sep).join('/')

export const loadModuleIfPresent = async <Module extends object = Record<string, unknown>>(
  directory: string,
  file: string,
): Promise<Module | undefined> => {
  const path = join(directory, file)
  if (!existsSync(path)) return undefined
  return (await import(`${pathToFileURL(path).href}?t=${statSync(path, { bigint: true }).mtimeNs}`)) as Module
}

export const readProjectRoot = (
  prototypeDirectory: string,
  spec?: Pick<PrototypeSpec, 'projectRoot'>,
): string => resolve(prototypeDirectory, spec?.projectRoot ?? '../..')

export const listFiles = (directory: string): string[] => {
  if (!existsSync(directory)) return []
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => !IGNORED_ENTRIES.has(entry.name))
    .flatMap((entry) => {
      const entryPath = join(directory, entry.name)
      return entry.isDirectory() ? listFiles(entryPath) : [entryPath]
    })
}

export interface ParsedOptions {
  options: Record<string, string | true | undefined>
  positional: string[]
}

export const optionText = (value: string | true | undefined): string | undefined =>
  typeof value === 'string' ? value : undefined

export const readOptions = (argv: readonly string[], booleanFlags: readonly string[] = []): ParsedOptions => {
  const options: ParsedOptions['options'] = {}
  const positional: string[] = []
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (!argument.startsWith('--')) {
      positional.push(argument)
      continue
    }
    const name = argument.slice(2)
    if (booleanFlags.includes(name)) options[name] = true
    else {
      options[name] = argv[index + 1]
      index += 1
    }
  }
  return { options, positional }
}
