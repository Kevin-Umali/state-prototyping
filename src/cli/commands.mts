import { Command, Option } from 'commander'

const commands = {
  detect: () => import('../../scripts/detect-context.mjs'),
  init: () => import('../../scripts/init-prototype.mjs'),
  mirror: () => import('../../scripts/mirror-file.mjs'),
  validate: () => import('../../scripts/check-prototype.mjs'),
  verify: () => import('../../scripts/measure-prototype.mjs'),
  hook: () => import('../../scripts/hook-check.mjs'),
  lock: () => import('../../scripts/lock-prototype.mjs'),
  unlock: () => import('../../scripts/lock-prototype.mjs'),
} as const
type CommandName = keyof typeof commands

function register(parent: Command, name: CommandName, args: string, description: string) {
  const command = parent.command([name, args].join(' ').trim()).description(description)
  command.action(async () => {
    const flags = command.options.flatMap((option) => {
      const value: unknown = command.getOptionValue(option.attributeName())
      if (option.negate) return value === false ? [option.long!] : []
      if (typeof value === 'string') return [option.long!, value]
      return value === true ? [option.long!] : []
    })
    const prefix = ['lock', 'unlock'].includes(name) ? [name] : []
    const { runCommand } = await commands[name]()
    await runCommand([...prefix, ...command.args, ...flags])
  })
  return command
}
export function registerCommands(program: Command) {
  register(program, 'detect', '[project]', 'Detect the project stack and tooling')
  register(program, 'init', '<dir>', 'Create a journey from an optional state inventory')
    .addOption(
      new Option('--stack <name>', 'frame adapter').choices(['react', 'vanilla']).makeOptionMandatory(),
    )
    .option('--project <dir>', 'app root (defaults to the current directory)')
    .option('--states <file>', 'JSON array of states and transitions')
    .addOption(new Option('--before-only', 'review the existing UI').conflicts('comparison'))
    .option('--no-comparison', 'show only the proposal')
    .option('--no-highlights', 'disable measured change markers')
    .option('--force', 'replace existing unlocked starter files')
    .addHelpText(
      'after',
      '\nExample\n  $ state-prototyping init .state-prototype/billing/card --stack react --states journey.json',
    )
  register(program, 'validate', '[dir]', 'Check the inventory, mirrors, specification and locks')
  register(program, 'verify', '<dir>', 'Measure the proposed UI or compare it with production')
    .addOption(
      new Option('--mode <mode>', 'verification method').choices(['values', 'parity']).makeOptionMandatory(),
    )
    .option('--states <ids>', 'comma-separated state IDs')
    .option('--themes <names>', 'light,dark')
    .option('--widths <pixels>', 'comma-separated viewport widths')
    .option('--url <url>', 'existing measure.html URL')
  register(program, 'mirror', '<dir> <file>', 'Prepare a project file for the proposal')
    .option('--kind <kind>', 'token, shared, view or container')
    .option('--hook <name>', 'view model hook for a container')
    .option('--new', 'create an empty file')
    .option('--force', 'replace an existing mirror')
  register(program, 'lock', '<dir> <area>', 'Verify and protect an approved area').option(
    '--files <paths>',
    'comma-separated paths to protect',
  )
  register(program, 'unlock', '<dir> <area>', 'Release a lock on explicit user request')
  register(program, 'hook', '', 'Check files from an edit event on stdin')
}
