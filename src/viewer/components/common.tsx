import { Textarea } from '@ui-sdk/react/textarea'
import { Button } from '@ui-sdk/react/button'
import type { ComponentProps } from 'react'
import type { Icon } from '@phosphor-icons/react'
import { FlowArrowIcon, CaretRightIcon, MoonIcon, SunIcon } from '../icons.js'
import type { Theme } from '../../types.js'

type ToolProps = ComponentProps<typeof Button> & { label: string; icon: Icon }
export const Tool = ({ label, icon: Symbol, className = '', ...props }: ToolProps) => (
  <Button type="button" className={'tool ' + className} title={label} aria-label={label} {...props}>
    <Symbol size={18} />
  </Button>
)
export const ThemeButton = ({ theme, toggle }: { theme: Theme; toggle: () => void }) => (
  <Tool
    label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
    icon={theme === 'light' ? MoonIcon : SunIcon}
    onClick={toggle}
  />
)
export const Trail = ({ project, folder, title }: { project: string; folder?: string; title?: string }) => (
  <nav className="trail" aria-label="Breadcrumb">
    <a href="/" aria-label="Project library">
      <span className="logo">
        <FlowArrowIcon size={18} weight="bold" />
      </span>
      {project}
    </a>
    {folder && (
      <>
        <CaretRightIcon />
        <a href={'/?folder=' + encodeURIComponent(folder)}>{folder.replaceAll('-', ' ')}</a>
      </>
    )}
    {title && (
      <>
        <CaretRightIcon />
        <b>{title}</b>
      </>
    )}
  </nav>
)
export const Meter = ({ states, reviewed }: { states: string[]; reviewed: string[] }) => (
  <div
    className="meter"
    role="progressbar"
    aria-label="Review progress"
    aria-valuemin={0}
    aria-valuemax={states.length}
    aria-valuenow={reviewed.length}
  >
    {states.map((id) => (
      <i key={id} data-done={reviewed.includes(id) || undefined} />
    ))}
  </div>
)
export interface NoteProps {
  label: string
  note: string
  edit: (value: string) => void
  save: () => void
  status: string
  pending: boolean
}
export const Note = ({ label, note, edit, save, status, pending }: NoteProps) => (
  <div className="note">
    <label>
      Feedback <span className="context">for {label}</span>
      <Textarea
        value={note}
        placeholder="What should change?"
        aria-label={'Feedback for ' + label}
        onValueChange={edit}
      />
    </label>
    <Button
      className="border"
      disabled={pending}
      data-agent-confirm="Save this feedback to the local journey?"
      onClick={save}
    >
      Save feedback
    </Button>
    <p role="status">{status}</p>
  </div>
)
