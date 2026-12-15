#!/usr/bin/env node
import { runIfMain } from './lib/entrypoint.mjs'
// PostToolUse hook: runs check-prototype on the prototype an edit touched and reports its errors.
// Reads the hook JSON on stdin. Claude Code sends tool_input.file_path; Codex sends an apply_patch body in tool_input.command.
// Exit 2 with errors on stderr feeds them back to the model in both harnesses; anything else stays silent.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { checkLocks, LOCK_FILE } from './lib/locks.mjs'

const EXIT_FEEDBACK = 2
const PROTOTYPE_MARKERS = ['spec.js', 'states.js']
const PATCH_FILE_LINE = /^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm
const CHECK_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'check-prototype.mjs')

interface HookInput {
  tool_input?: {
    command?: unknown
    file_path?: unknown
    path?: unknown
  }
  cwd?: string
}

interface ValidationReport {
  errors?: string[]
}

const readInput = (): HookInput => {
  try {
    return JSON.parse(readFileSync(0, 'utf8')) as HookInput
  } catch {
    return {}
  }
}

const listEditedFiles = ({ tool_input: toolInput = {}, cwd = process.cwd() }: HookInput): string[] => {
  const patchFiles =
    typeof toolInput.command === 'string'
      ? [...toolInput.command.matchAll(PATCH_FILE_LINE)].map((match) => match[1].trim())
      : []
  const directFiles = [toolInput.file_path, toolInput.path].filter((file) => typeof file === 'string')
  return [...directFiles, ...patchFiles].map((file) => resolve(cwd, file))
}

const findPrototype = (file: string): string | undefined => {
  let directory = dirname(file)
  while (directory !== dirname(directory)) {
    if (PROTOTYPE_MARKERS.every((marker) => existsSync(join(directory, marker)))) return directory
    directory = dirname(directory)
  }
  return undefined
}

const checkPrototype = (prototypeDirectory: string): string[] => {
  const run = spawnSync(process.execPath, [CHECK_SCRIPT, prototypeDirectory], { encoding: 'utf8' })
  try {
    return (JSON.parse(run.stdout) as ValidationReport).errors ?? []
  } catch {
    return [run.stderr.trim() || `check-prototype exited ${run.status}`]
  }
}

export const runCommand = async (_argumentsInput: string[]): Promise<void> => {
  const input = readInput()
  const discoverLocks = (directory: string): string[] => {
    try {
      return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        if (['node_modules', '.git', 'dist', 'build'].includes(entry.name)) return []
        const path = join(directory, entry.name)
        if (entry.name === LOCK_FILE) return [directory]
        return entry.isDirectory() ? discoverLocks(path) : []
      })
    } catch {
      return []
    }
  }
  const prototypes = [
    ...new Set(
      listEditedFiles(input)
        .map(findPrototype)
        .filter((directory): directory is string => directory !== undefined),
    ),
  ]
  const lockedProblems = [
    ...new Set(discoverLocks(join(input.cwd ?? process.cwd(), '.state-prototype'))),
  ].flatMap((directory) =>
    checkLocks(directory).map(
      (error) => `${relative(input.cwd ?? process.cwd(), directory) || '.'}: ${error}`,
    ),
  )
  const problems = [
    ...lockedProblems,
    ...prototypes.flatMap((prototypeDirectory) =>
      checkPrototype(prototypeDirectory).map(
        (error) => `${relative(input.cwd ?? process.cwd(), prototypeDirectory) || '.'}: ${error}`,
      ),
    ),
  ]
  if (problems.length) {
    console.error(
      `check-prototype found problems after this edit:\n${problems.map((problem) => `- ${problem}`).join('\n')}`,
    )
    process.exit(EXIT_FEEDBACK)
  }
}

await runIfMain(import.meta.url, runCommand)
