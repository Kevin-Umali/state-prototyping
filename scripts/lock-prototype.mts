#!/usr/bin/env node
import { runIfMain } from './lib/entrypoint.mjs'
import { resolve } from 'node:path'
import { setLock, verifyAndLock } from './lib/locks.mjs'
import { errorMessage, optionText, readOptions } from './lib/prototype-files.mjs'
export const runCommand = async (argumentsInput: string[]): Promise<void> => {
  const argumentsList = [...argumentsInput]
  const command = ['lock', 'unlock'].includes(argumentsList[0]) ? argumentsList.shift() : undefined
  const { positional, options } = readOptions(argumentsList, ['unlock', 'help'])
  if (command === 'unlock') options.unlock = true
  if (options.help) {
    console.log(`Usage: state-prototyping lock <prototype-dir> <area> [--files path,path]
       state-prototyping unlock <prototype-dir> <area>

lock verifies the area and snapshots its files; unlock releases its lock.
--files selects prototype paths to protect. --unlock is also accepted by lock.
Prints JSON with lockedAreas. Exit codes: 0 done, 2 could not lock or unlock.`)
  } else {
    try {
      const [directory, area] = positional
      if (!directory || !area) throw new Error('A prototype directory and area ID are required')
      const locks = options.unlock
        ? await setLock(resolve(directory), area, false)
        : await verifyAndLock(resolve(directory), area, {
            files: optionText(options.files)?.split(',').filter(Boolean),
          })
      console.log(JSON.stringify({ lockedAreas: locks }))
    } catch (error) {
      console.error(errorMessage(error))
      process.exitCode = 2
    }
  }
}

await runIfMain(import.meta.url, runCommand)
