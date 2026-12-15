import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path'
import {
  MIRROR_FOLDER,
  MOVE_KINDS,
  errorMessage,
  hashFile,
  isInside,
  listFiles,
  readProjectRoot,
  toPosix,
} from './prototype-files.mjs'
import type { PrototypeNotes, PrototypeReason } from './prototype-files.mjs'
import { isNonEmptyString, isRecord, readArray, readReasons, readStrings } from './validation-inputs.mjs'

interface Diagnostics {
  errors: string[]
  warnings: string[]
}

interface ProjectPaths {
  prototypeDirectory: string
  projectRoot?: string
}

interface SpecCheckOptions extends Diagnostics {
  prototypeDirectory: string
  spec?: unknown
  notes: PrototypeNotes
  reasons: PrototypeReason[]
  areaIds: string[]
  stateIds: string[]
}

export interface SpecCheckResult {
  values: number
  differences: number
  moves: number
  mirrorFiles: number
  staleMirrors: string[]
}

const SOURCE_EXTENSIONS = new Set([
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.mjs',
  '.cjs',
  '.css',
  '.scss',
  '.sass',
  '.less',
  '.vue',
  '.svelte',
  '.astro',
  '.html',
])
const THEMES = ['light', 'dark']
const COMMENT_LINE = /^\s*(?:\/\/|\/?\*|<!--)/
const FRAME_BRANCH_WHY = 'frame check: the After is the production version and needs no runtime switch'

const PATCH_PATTERNS = [
  { pattern: /!important/, why: 'override CSS: change the rule itself' },
  {
    pattern: /data-prototype|prototype-variant/i,
    why: 'variant selector: the mirror file already is the After',
  },
  {
    pattern: /\.state-prototype|['"`](?:\.{1,2}\/)+(?:[^'"`]*\/)?mirror\//,
    why: 'path into the prototype: write the import as production will',
  },
  {
    pattern: /['"`][^'"`\n]*\/fixtures?\/[^'"`\n]*['"`]/,
    why: 'fixture import: pass a view model and callbacks as props',
  },
  {
    pattern: /location\.(?:pathname|href|search)[^\n]*\b(?:before|after)\b/i,
    why: FRAME_BRANCH_WHY,
  },
  {
    pattern: /\b(?:isBefore|isAfter|isPrototype|IS_PROTOTYPE|prototypeVariant|PROTOTYPE_VARIANT)\b/,
    why: FRAME_BRANCH_WHY,
  },
]
const NUMBER_IN_PROSE = /\b\d+(?:\.\d+)?(?:px|rem|em|ms|%)(?![\w-])|#[0-9a-f]{6}\b|#[0-9a-f]{3}\b(?![\w-])/i

const checkValues = ({
  values,
  areaIds,
  stateIds,
  errors,
}: Pick<SpecCheckOptions, 'areaIds' | 'stateIds' | 'errors'> & { values: unknown[] }): void => {
  values.forEach((value, index) => {
    const name = `spec.js: values[${index}]`
    if (!isRecord(value)) {
      errors.push(`${name} must be an object with "area", "selector" and "expected".`)
      return
    }
    if (!isNonEmptyString(value.area)) errors.push(`${name}.area must be a non-empty area id string.`)
    else if (!areaIds.includes(value.area))
      errors.push(`${name} has unknown area "${value.area}". Areas: ${areaIds.join(', ') || 'none'}.`)
    if (!isNonEmptyString(value.selector)) errors.push(`${name}.selector must be a non-empty string.`)
    if (!isRecord(value.expected) || !Object.keys(value.expected).length)
      errors.push(`${name}.expected must be a non-empty object: { cssProperty: renderedValue }.`)
    else
      Object.entries(value.expected).forEach(([property, rendered]) => {
        if (!property.trim()) errors.push(`${name}.expected needs non-empty CSS property names.`)
        if (!isNonEmptyString(rendered) && !(typeof rendered === 'number' && Number.isFinite(rendered)))
          errors.push(
            `${name}.expected[${JSON.stringify(property)}] must be a rendered value like "14px" or a finite number.`,
          )
      })
    if (value.states !== undefined)
      readStrings(value.states, `${name}.states`, 'state ids', errors)
        .filter((id) => !stateIds.includes(id))
        .forEach((id) => errors.push(`${name}.states has unknown state "${id}".`))
    if (value.themes !== undefined) {
      const themes = readStrings(value.themes, `${name}.themes`, THEMES.join(' or '), errors)
      if (themes.some((theme) => !THEMES.includes(theme)))
        errors.push(`${name}.themes must be an array of ${THEMES.join(' or ')}.`)
    }
  })
}

const isPathString = (value: unknown): value is string => isNonEmptyString(value) && !value.includes('\0')

const contains = (directory: string, path: string): boolean => directory === path || isInside(directory, path)

// Resolve existing ancestors too, so a missing destination beneath a symlink
// cannot escape the project while still looking like a relative project path.
const physicalPath = (path: string): string => {
  let ancestor = path
  while (!existsSync(ancestor) && dirname(ancestor) !== ancestor) ancestor = dirname(ancestor)
  if (ancestor !== path && !statSync(ancestor).isDirectory())
    throw new Error(`Path parent ${ancestor} must be a directory.`)
  return resolve(realpathSync(ancestor), relative(ancestor, path))
}

const checkProjectRoot = (
  prototypeDirectory: string,
  value: unknown,
  errors: string[],
): string | undefined => {
  if (value !== undefined && !isPathString(value)) {
    errors.push('spec.js: projectRoot must be a non-empty path string without null bytes.')
    return undefined
  }
  const root = readProjectRoot(prototypeDirectory, { projectRoot: value })
  try {
    if (!existsSync(root)) errors.push(`spec.js: projectRoot resolves to ${root}, which does not exist.`)
    else if (!statSync(root).isDirectory()) errors.push(`spec.js: projectRoot ${root} must be a directory.`)
    else return root
  } catch (error) {
    errors.push(`spec.js: could not inspect projectRoot ${root}: ${errorMessage(error)}`)
  }
  return undefined
}

const checkMoves = ({
  moves,
  prototypeDirectory,
  projectRoot,
  errors,
  warnings,
}: Diagnostics & ProjectPaths & { moves: unknown[] }): string[] => {
  const stale: string[] = []
  const targets = new Set<string>()
  const mirrorDirectory = join(prototypeDirectory, MIRROR_FOLDER)
  moves.forEach((move, index) => {
    const name = `spec.js: moves[${index}]`
    if (!isRecord(move)) {
      errors.push(`${name} must be an object with "from", "to" and "kind".`)
      return
    }
    if (!MOVE_KINDS.includes(typeof move.kind === 'string' ? move.kind : ''))
      errors.push(`${name}.kind must be one of: ${MOVE_KINDS.join(', ')}.`)
    if ((move.hook !== undefined || move.kind === 'container') && !isNonEmptyString(move.hook))
      errors.push(`${name}.hook must be a non-empty string naming the hook that builds the view model.`)
    if (move.base !== undefined && !isNonEmptyString(move.base))
      errors.push(`${name}.base must be a non-empty hash string (state-prototyping mirror prints it).`)

    try {
      if (
        !isPathString(move.from) ||
        !move.from.startsWith(`${MIRROR_FOLDER}/`) ||
        !isInside(mirrorDirectory, resolve(prototypeDirectory, move.from))
      )
        errors.push(
          `${name}.from must be a file path under ${MIRROR_FOLDER}/ without traversal or null bytes.`,
        )
      else {
        const source = resolve(prototypeDirectory, move.from)
        if (!existsSync(source)) errors.push(`${name}.from ${move.from} does not exist.`)
        else if (!isInside(physicalPath(mirrorDirectory), physicalPath(source)))
          errors.push(`${name}.from must stay inside ${MIRROR_FOLDER}/, including symbolic links.`)
        else if (!statSync(source).isFile()) errors.push(`${name}.from ${move.from} must be a file.`)
      }
    } catch (error) {
      errors.push(`${name}.from could not be inspected: ${errorMessage(error)}`)
    }

    if (!isPathString(move.to) || isAbsolute(move.to)) {
      errors.push(
        `${name}.to must be a relative file path inside the project and outside the prototype, without null bytes.`,
      )
      return
    }
    if (!projectRoot) return
    const productionFile = resolve(projectRoot, move.to)
    try {
      if (
        !isInside(projectRoot, productionFile) ||
        contains(prototypeDirectory, productionFile) ||
        !isInside(physicalPath(projectRoot), physicalPath(productionFile)) ||
        contains(physicalPath(prototypeDirectory), physicalPath(productionFile))
      ) {
        errors.push(`${name}.to must be a path inside the project and outside the prototype.`)
        return
      }
      const destination = physicalPath(productionFile)
      if (targets.has(destination)) errors.push(`spec.js: two moves target ${move.to}.`)
      targets.add(destination)
      const productionExists = existsSync(productionFile)
      if (productionExists && !statSync(productionFile).isFile()) {
        errors.push(`${name}.to ${move.to} must be a file, not a directory or another file type.`)
        return
      }
      if (productionExists && move.base === undefined)
        errors.push(
          `${name}: ${move.to} exists in production, so the move needs "base" (state-prototyping mirror prints it).`,
        )
      if (!productionExists && isNonEmptyString(move.base))
        warnings.push(`${name}: ${move.to} is gone from production. Find where it moved before applying.`)
      if (productionExists && isNonEmptyString(move.base) && hashFile(productionFile) !== move.base) {
        stale.push(move.to)
        warnings.push(
          `${name}: ${move.to} changed since it was mirrored. Merge the change into ${move.from}, then update "base".`,
        )
      }
    } catch (error) {
      errors.push(`${name}.to could not be inspected: ${errorMessage(error)}`)
    }
    if (isNonEmptyString(move.from) && move.from !== `${MIRROR_FOLDER}/${move.to}`)
      warnings.push(
        `${name}: ${move.from} is not at its project path ${move.to}. Mirror files keep their project path.`,
      )
  })
  return stale
}

const findPatchLines = (file: string, productionFile?: string): { line: number; why: string }[] => {
  if (!statSync(file).isFile()) throw new Error(`${file} must be a regular file.`)
  const productionLines = new Set(
    productionFile && existsSync(productionFile) && statSync(productionFile).isFile()
      ? readFileSync(productionFile, 'utf8')
          .split('\n')
          .map((line) => line.trim())
      : [],
  )
  return readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((line, index) => {
      if (productionLines.has(line.trim())) return []
      const match = PATCH_PATTERNS.find(({ pattern }) => pattern.test(line))
      return match ? [{ line: index + 1, why: match.why }] : []
    })
}

const checkMirror = ({
  prototypeDirectory,
  projectRoot,
  moves,
  errors,
  warnings,
}: Diagnostics & ProjectPaths & { moves: unknown[] }): number => {
  const mirrorDirectory = join(prototypeDirectory, MIRROR_FOLDER)
  const mirrorFiles = listFiles(mirrorDirectory).map((file) => toPosix(relative(prototypeDirectory, file)))
  const movedFiles = new Set(moves.filter(isRecord).map((move) => move.from))
  mirrorFiles
    .filter((file) => !movedFiles.has(file))
    .forEach((file) => warnings.push(`${file} has no move in spec.js, so it won't reach production.`))
  mirrorFiles
    .filter((file) => SOURCE_EXTENSIONS.has(extname(file)))
    .forEach((file) => {
      if (!projectRoot) return
      try {
        const source = join(prototypeDirectory, file)
        const productionFile = join(projectRoot, file.slice(MIRROR_FOLDER.length + 1))
        if (!isInside(physicalPath(mirrorDirectory), physicalPath(source))) {
          errors.push(`${file}: mirror files must stay inside ${MIRROR_FOLDER}/, including symbolic links.`)
          return
        }
        const physicalProduction = physicalPath(productionFile)
        if (
          !isInside(physicalPath(projectRoot), physicalProduction) ||
          contains(physicalPath(prototypeDirectory), physicalProduction)
        ) {
          errors.push(`${file}: the production path must stay inside the project and outside the prototype.`)
          return
        }
        findPatchLines(source, productionFile).forEach(({ line, why }) =>
          errors.push(`${file}:${line}: ${why}.`),
        )
      } catch (error) {
        errors.push(`${file}: could not inspect mirror file: ${errorMessage(error)}`)
      }
    })

  listFiles(join(prototypeDirectory, 'before'))
    .filter((file) => SOURCE_EXTENSIONS.has(extname(file)))
    .forEach((file) => {
      try {
        if (!statSync(file).isFile()) throw new Error(`${file} must be a regular file.`)
        readFileSync(file, 'utf8')
          .split('\n')
          .forEach((line, index) => {
            if (COMMENT_LINE.test(line)) return
            if (/['"`][^'"`]*\bmirror\//.test(line))
              errors.push(
                `${toPosix(relative(prototypeDirectory, file))}:${index + 1}: Before imports mirror/; it must import production only.`,
              )
          })
      } catch (error) {
        errors.push(
          `${toPosix(relative(prototypeDirectory, file))}: could not inspect Before file: ${errorMessage(error)}`,
        )
      }
    })
  return mirrorFiles.length
}

const checkNotesForNumbers = ({
  notes,
  reasons,
  warnings,
}: Pick<SpecCheckOptions, 'notes' | 'reasons' | 'warnings'>): void => {
  const lines = [
    ...(notes.shared ?? []),
    ...Object.values(notes.areas ?? {}).flat(),
    ...Object.values(notes.states ?? {}).flat(),
    ...reasons.map((reason) => reason.why ?? ''),
  ]
  const withNumbers = lines.filter((line) => typeof line === 'string' && NUMBER_IN_PROSE.test(line))
  if (withNumbers.length)
    warnings.push(
      `notes.js has numbers in ${withNumbers.length} line(s), for example "${withNumbers[0]}". Move them to spec.js values.`,
    )
}

export const checkSpec = ({
  spec,
  notes,
  reasons,
  areaIds,
  stateIds,
  prototypeDirectory,
  errors,
  warnings,
}: SpecCheckOptions): SpecCheckResult => {
  checkNotesForNumbers({ notes, reasons, warnings })
  if (spec === undefined) {
    warnings.push('spec.js not found. Rerun state-prototyping init to add it.')
    return { values: 0, differences: 0, moves: 0, mirrorFiles: 0, staleMirrors: [] }
  }
  if (!isRecord(spec)) {
    errors.push('spec.js: exports must be an object with values, differences and moves arrays.')
    return { values: 0, differences: 0, moves: 0, mirrorFiles: 0, staleMirrors: [] }
  }
  const projectRoot = checkProjectRoot(prototypeDirectory, spec.projectRoot, errors)
  const values = readArray(spec.values, 'spec.js: values', errors)
  const differences = readArray(spec.differences, 'spec.js: differences', errors)
  const moves = readArray(spec.moves, 'spec.js: moves', errors)
  checkValues({ values, areaIds, stateIds, errors })
  readReasons(differences, 'spec.js: differences', errors)
  const staleMirrors = checkMoves({ moves, prototypeDirectory, projectRoot, errors, warnings })
  let mirrorFiles = 0
  try {
    mirrorFiles = checkMirror({ prototypeDirectory, projectRoot, moves, errors, warnings })
  } catch (error) {
    errors.push(`mirror/ or before/: could not inspect files: ${errorMessage(error)}`)
  }
  return {
    values: values.length,
    differences: differences.length,
    moves: moves.length,
    mirrorFiles,
    staleMirrors,
  }
}
