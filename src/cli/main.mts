import { Command, Option } from 'commander'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { registerCommands } from './commands.mjs'

const program = new Command()
const manifest = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'))
const output = (value: unknown) => console.log(JSON.stringify(value, null, 2))
program
  .name('state-prototyping')
  .description('Build, review and verify local UI journeys.')
  .version(manifest.version)
  .showSuggestionAfterError()
  .showHelpAfterError('(Use state-prototyping help <command> for examples.)')
  .addHelpText(
    'after',
    `
Quick start in a trusted project
  $ state-prototyping detect .
  $ state-prototyping init .state-prototype/billing/card --stack vanilla
  $ state-prototyping dev . --flow billing/card

For agents
  $ state-prototyping list --json
  $ state-prototyping feedback .state-prototype/billing/card
  $ state-prototyping validate .state-prototype/billing/card
`,
  )
program
  .command('dev [project]')
  .description('Serve a local viewer and print its address')
  .option('--flow <key>', 'start with a journey such as billing/card')
  .option('--state <id>', 'select a state within --flow')
  .option('--json', 'print a machine-readable ready event')
  .action(async (project = '.', options: { flow?: string; state?: string; json?: boolean }) => {
    if (options.state && !options.flow) throw new Error('--state requires --flow.')
    const { start } = await import('../server.mjs')
    await start(resolve(project), options)
  })
program
  .command('list [project]')
  .description('Find journeys and report invalid registries')
  .addOption(new Option('--json', 'return the full catalog (default when piped)'))
  .action(async (project = '.', { json }: { json?: boolean }) => {
    const { discover } = await import('../catalog.mjs')
    const catalog = await discover(resolve(project))
    if (json || !process.stdout.isTTY) return output(catalog)
    if (!catalog.length) console.log('No journeys yet. Run state-prototyping init --help.')
    for (const item of catalog) {
      if ('error' in item) console.log(item.key + '   Invalid · ' + item.error)
      else
        console.log(
          [
            item.key,
            item.beforeOnly ? 'Before' : item.comparison ? 'Before + After' : 'After',
            item.states.length + (item.states.length === 1 ? ' state' : ' states'),
            item.feedback.reviewed.length + ' reviewed',
            item.lockedAreas.length + (item.lockedAreas.length === 1 ? ' locked area' : ' locked areas'),
          ].join('   '),
        )
    }
  })
program
  .command('feedback <dir>')
  .description('Read saved notes and annotations as JSON')
  .action(async (dir: string) => {
    const { readFeedback } = await import('../feedback.mjs')
    output(readFeedback(resolve(dir)))
  })
registerCommands(program)
try {
  if (process.argv.length === 2) program.outputHelp()
  else await program.parseAsync()
} catch (error) {
  console.error('Error: ' + (error instanceof Error ? error.message : String(error)))
  process.exitCode = 1
}
