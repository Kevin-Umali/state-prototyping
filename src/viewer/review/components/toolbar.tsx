import type { ReviewProps } from '../hooks/use-review.js'
import {
  CaretDownIcon,
  CaretRightIcon,
  ColumnsIcon,
  ClockCounterClockwiseIcon,
  SparkleIcon,
  SquareHalfIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  CursorClickIcon,
  DesktopIcon,
  LinkIcon,
  DeviceMobileIcon,
} from '../../icons.js'
import { Tool, ThemeButton } from '../../components/common.js'
import { Select, SelectTrigger, SelectItem, SelectContent } from '@ui-sdk/react/select'
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control'
import { Button } from '@ui-sdk/react/button'
const modeIcons = {
  before: ClockCounterClockwiseIcon,
  after: SparkleIcon,
  split: ColumnsIcon,
  slider: SquareHalfIcon,
}
type Props = ReviewProps['toolbar']
export const Toolbar = (props: Props) => (
  <header className="studio-header">
    <div className="studio-context">
      <Tool label="Back to flow" icon={ArrowLeftIcon} onClick={props.close} />
      <div>
        <span>{props.flowTitle}</span>
        <CaretRightIcon size={12} aria-hidden />
        <strong title={props.stateLabel}>{props.stateLabel}</strong>
      </div>
    </div>
    {props.modes.length ? (
      <SegmentedControl
        className="view-choices"
        aria-label="Comparison mode"
        value={props.view}
        onValueChange={(mode) => {
          if (mode) props.changeMode(mode)
        }}
      >
        {props.modes.map((mode) => {
          const Symbol = modeIcons[mode]
          return (
            <SegmentedControlItem key={mode} value={mode}>
              <Symbol size={16} aria-hidden />
              {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </SegmentedControlItem>
          )
        })}
      </SegmentedControl>
    ) : (
      <div />
    )}
    <div className="studio-options">
      <Select
        value={String(props.width)}
        onValueChange={(value) => {
          if (value !== null) props.resize(Number(value))
        }}
      >
        <SelectTrigger className="width-choice" aria-label="Preview width">
          {props.width && props.width <= 390 ? <DeviceMobileIcon size={18} /> : <DesktopIcon size={18} />}
          <span>{props.width ? props.width + ' px' : 'Fit'}</span>
          <CaretDownIcon size={12} />
        </SelectTrigger>
        <SelectContent className="width-menu">
          {props.widths.map((size) => (
            <SelectItem key={size.value} value={String(size.value)}>
              {size.label}
              {size.value ? ' · ' + size.value : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <ThemeButton theme={props.theme} toggle={props.themeToggle} />
      <Tool
        label={props.copied ? 'Copied' : 'Copy preview link'}
        icon={props.copied ? CheckCircleIcon : LinkIcon}
        onClick={props.copyLink}
      />
      <Button className="border" aria-pressed={props.picking} onClick={props.annotate}>
        <CursorClickIcon size={17} />
        {props.picking ? 'Done' : 'Annotate'}
      </Button>
    </div>
  </header>
)
