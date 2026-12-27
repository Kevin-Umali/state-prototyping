import { Button } from '@ui-sdk/react/button'
import { SidebarIcon, ChatTextIcon, ArrowsOutSimpleIcon, XIcon, CopyIcon } from '../icons.js'
import { Tool, ThemeButton, Trail } from './common.js'
import type { WorkspaceProps } from '../hooks/use-workspace.js'
import { States } from './states.js'
import { Canvas } from '../graph/canvas.js'
import { FlowPlayer } from '../playback/container.js'
import { Review } from '../review/container.js'

export const Workspace = (props: WorkspaceProps) => (
  <>
    <header data-agent-hidden={props.dialog ? true : undefined}>
      <div className="line">
        <Tool
          label="Toggle states"
          icon={SidebarIcon}
          aria-expanded={props.left}
          onClick={props.toggleLeft}
        />
        <Trail project={props.project} folder={props.flow.folder} title={props.flow.title} />
      </div>
      <div className="line">
        <ThemeButton theme={props.theme} toggle={props.toggleTheme} />
        <Button className="border notes" aria-label={'Notes (' + props.noteCount + ')'} onClick={props.notes}>
          <ChatTextIcon size={17} />
          <span>Notes</span> {props.noteCount || ''}
          {props.unsaved && <small role="status">Unsaved</small>}
        </Button>
        <Button
          ref={props.expandButton}
          className="border expand"
          aria-label="Expand preview"
          title={'Expand ' + props.state.label + ' (Enter)'}
          onClick={props.expand}
        >
          <ArrowsOutSimpleIcon size={17} />
          <span>Expand</span>
          <kbd aria-hidden>↵</kbd>
        </Button>
      </div>
    </header>
    <div className="workspace" data-agent-hidden={props.dialog ? true : undefined}>
      {props.left && <States {...props.sidebar} />}
      <Canvas {...props.canvas} />
    </div>
    <dialog
      ref={props.modal}
      aria-label={
        props.dialog === 'run' ? 'Run flow' : props.dialog === 'notes' ? 'Review notes' : 'Expanded preview'
      }
      onCancel={(event) => {
        event.preventDefault()
        props.close()
      }}
      className={props.dialog === 'run' ? 'flow-player' : props.dialog === 'preview' ? 'studio' : ''}
    >
      <FlowPlayer />
      {props.dialog === 'notes' ? (
        <>
          <div className="line">
            <strong>Review notes</strong>
            <Tool label="Back to flow" icon={XIcon} onClick={props.close} />
          </div>
          <pre>{props.summary || 'Add a note or annotation to share feedback with your agent.'}</pre>
          {props.summary && (
            <Button className="primary" onClick={props.copy}>
              <CopyIcon />
              {props.copyLabel}
            </Button>
          )}
        </>
      ) : props.dialog === 'preview' ? (
        <Review close={props.close} />
      ) : null}
    </dialog>
  </>
)
