import { Textarea } from '@ui-sdk/react/textarea'
import { Button } from '@ui-sdk/react/button'
import type { ComponentProps } from 'react'
import type { Icon } from '@phosphor-icons/react'
import { FlowArrowIcon, CaretRightIcon, FolderIcon, MoonIcon, SunIcon } from '../icons.js'
import type { Theme } from '../../types.js'

type ToolProps = ComponentProps<typeof Button> & { label: string; icon: Icon }
export const Tool = ({ label, icon: Symbol, ...props }: ToolProps) => (
  <Button type="button" title={label} aria-label={label} {...props}>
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
      <FlowArrowIcon size={18} />
      {project}
    </a>
    {folder && (
      <>
        <CaretRightIcon />
        <a href={'/?folder=' + encodeURIComponent(folder)}>
          <FolderIcon size={16} />
          {folder.replaceAll('-', ' ')}
        </a>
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
