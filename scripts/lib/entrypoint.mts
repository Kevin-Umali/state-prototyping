import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const runIfMain = async (
  moduleURL: string,
  run: (argumentsList: string[]) => Promise<void>,
): Promise<void> => {
  const entrypoint = process.argv[1]
  if (entrypoint && pathToFileURL(resolve(entrypoint)).href === moduleURL) {
    await run(process.argv.slice(2))
  }
}
