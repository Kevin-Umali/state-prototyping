import { Button } from '@ui-sdk/react/button'
import { Tool } from '../components/common.js'
import {
  ArrowCounterClockwiseIcon,
  CaretLeftIcon,
  PlayIcon,
  PauseIcon,
  ArrowsOutSimpleIcon,
  ArrowsInSimpleIcon,
  XIcon,
  CaretDownIcon,
  FrameCornersIcon,
  FlowArrowIcon,
  CheckCircleIcon,
} from '../icons.js'
import type { PlayerProps } from './use-playback.js'
import './player.css'

const History = ({ title, current, steps, entry, rewind, status, onMenuToggle, live }: PlayerProps) => (
  <>
    <Button className="run-location" popoverTarget="run-history" aria-label="Flow history">
      <span role="status">
        <span>
          <span className="run-name">{title} · </span>Step {steps.length + 1} ·{' '}
          {live === false ? 'Page preview' : status}
        </span>
        <strong>{current}</strong>
      </span>
      <CaretDownIcon size={14} aria-hidden />
    </Button>
    <nav
      popover="auto"
      onToggle={onMenuToggle}
      id="run-history"
      className="run-menu"
      aria-label="Flow history"
    >
      {[{ label: entry, action: 'Start' }, ...steps].map(({ label, action }, index) => (
        <Button
          key={index}
          aria-label={'Return to step ' + (index + 1) + ' ' + label}
          aria-current={index === steps.length ? 'step' : undefined}
          disabled={index === steps.length}
          popoverTarget="run-history"
          popoverTargetAction="hide"
          onClick={(event) => {
            event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()
            rewind(index)
          }}
        >
          <span>{index + 1}</span>
          <span>
            {label}
            <span>{action}</span>
          </span>
        </Button>
      ))}
    </nav>
  </>
)
const Result = ({ result, chooseResult, onMenuToggle }: PlayerProps) =>
  result ? (
    <>
      <Button
        className="run-result"
        aria-label={'Next result: ' + result.options[result.selected].label}
        popoverTarget="run-results"
        data-custom={result.selected !== result.defaultIndex}
      >
        <span>
          <span>Next result</span>
          <strong>{result.options[result.selected].label}</strong>
        </span>
        <CaretDownIcon size={14} aria-hidden />
      </Button>
      <div id="run-results" onToggle={onMenuToggle} className="run-menu" popover="auto">
        <div className="result-hint">After {result.label}, use this result once.</div>
        {result.options.map(({ label, action }, index) => (
          <Button
            key={index}
            aria-label={'Use ' + label + ' for ' + action}
            aria-pressed={index === result.selected}
            popoverTarget="run-results"
            popoverTargetAction="hide"
            onClick={() => chooseResult(result.id, index)}
          >
            <span>
              {label}
              <span>
                {action}
                {index === result.defaultIndex ? ' · Default' : ''}
              </span>
            </span>
            {index === result.selected && <CheckCircleIcon size={18} weight="fill" aria-hidden />}
          </Button>
        ))}
      </div>
    </>
  ) : null
const Actions = ({ choices, follow, onMenuToggle, result }: PlayerProps) => (
  <>
    <Button
      className="run-actions"
      aria-label="Actions"
      title="Actions"
      disabled={!choices.length}
      popoverTarget="run-options"
    >
      <FlowArrowIcon size={16} aria-hidden />
      {!result && (
        <>
          Actions
          <CaretDownIcon size={13} aria-hidden />
        </>
      )}
    </Button>
    <div id="run-options" onToggle={onMenuToggle} className="run-menu" popover="auto">
      {choices.map(({ action, to, label }, index) => (
        <Button
          key={index}
          aria-label={'Follow ' + action + ' to ' + label}
          popoverTarget="run-options"
          popoverTargetAction="hide"
          onClick={(event) => {
            event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()
            follow({ action, to })
          }}
        >
          <span>
            {action}
            <span>{label}</span>
          </span>
        </Button>
      ))}
    </div>
  </>
)
export const Player = (props: PlayerProps) => (
  <div
    className="run-shell"
    hidden={!props.visible}
    data-agent-hidden={!props.visible || undefined}
    data-full={props.full}
    onKeyDown={(event) => {
      if (props.full && event.key === 'Escape') {
        event.preventDefault()
        props.exit()
      }
    }}
  >
    <div className="run-bar" hidden={props.full}>
      <History {...props} />
      <div className="run-transport">
        <Tool label="Restart flow" icon={ArrowCounterClockwiseIcon} onClick={props.restart} />
        <Tool
          label="Back one step"
          icon={CaretLeftIcon}
          disabled={!props.steps.length}
          onClick={props.back}
        />
        <Tool
          label={props.playing ? 'Pause flow' : props.status === 'Paused' ? 'Resume flow' : 'Play flow'}
          icon={props.playing ? PauseIcon : PlayIcon}
          disabled={!props.canPlay}
          onClick={props.toggle}
        />
        <Actions {...props} />
        <Result {...props} />
      </div>
      <div className="run-tools">
        <Button aria-label="Expand preview" title="Open review" onClick={props.expand}>
          <FrameCornersIcon size={18} />
          <span>Review</span>
        </Button>
        <Tool label="Full screen" icon={ArrowsOutSimpleIcon} onClick={props.enter} />
        <Tool label="Stop flow" icon={XIcon} onClick={props.stop} />
      </div>
      {props.ready && props.playing && (
        <div
          key={props.steps.length}
          className="run-timer"
          aria-hidden
          style={{ animationDuration: props.stepMs + 'ms' }}
        />
      )}
    </div>
    <iframe ref={props.frame} src={props.src} title="Live flow preview" />
    {props.slow && (
      <div className="run-delay" role="status">
        <span>Still waiting for {props.current}. Check the preview server or restart the flow.</span>
        <Button className="border" onClick={props.restart}>
          Restart
        </Button>
      </div>
    )}
    {props.full && (
      <Tool
        autoFocus
        className="run-restore"
        label="Exit full screen"
        icon={ArrowsInSimpleIcon}
        onClick={props.exit}
      />
    )}
  </div>
)
