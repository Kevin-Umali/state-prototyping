import { Button } from '@ui-sdk/react/button'
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control'
import { ArrowRightIcon, CrosshairSimpleIcon } from '../../icons.js'
import { describe, propertyLabel } from '../lib/describe-element.js'
import type { ReviewProps } from '../hooks/use-review.js'
import type { ChangeKind } from '../types.js'
import '../changes.css'

const groups = { changes: 'Edited', added: 'Added', removed: 'Removed' }
export const Changes = ({
  diff,
  filter,
  setFilter,
  highlight,
  count,
}: ReviewProps['panel']['comparison']) => {
  if (!diff) return <p role="status">Measuring changes…</p>
  if (diff.error) return <p role="alert">{diff.error} Reset the state to try again.</p>
  if (!count) return <p role="status">No measured differences.</p>
  const rows =
    filter === 'changes' ? diff.changes : diff[filter].map((label) => ({ label, changes: [], reasons: [] }))
  return (
    <>
      <SegmentedControl
        className="change-filter"
        aria-label="Change type"
        value={filter}
        onValueChange={(kind) => {
          if (kind) setFilter(kind)
        }}
      >
        {(Object.keys(groups) as ChangeKind[]).map((key) => (
          <SegmentedControlItem key={key} value={key}>
            {groups[key]}
            <span aria-hidden>{diff[key].length}</span>
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <div className="change-feed" key={filter}>
        {!rows.length && <p>No {groups[filter].toLowerCase()} elements.</p>}
        {rows.map(({ label, changes, reasons }, index) => {
          const { type, detail, icon: Symbol } = describe(label)
          const textChanged = changes.some((item) => item.property === 'text')
          const ordered = changes.toSorted(
            (a, b) => Number(b.property === 'text') - Number(a.property === 'text'),
          )
          const summary = changes
            .map((item) => propertyLabel(item.property) + ' from ' + item.from + ' to ' + item.to)
            .join(', ')
          const name = [
            'Locate',
            groups[filter].toLowerCase(),
            type,
            index + 1,
            !textChanged && detail,
            summary,
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <div className="change-row" key={label + index}>
              <Button
                className="locate"
                title={label}
                aria-label={name}
                onClick={() => highlight(filter, index)}
              >
                <Symbol size={18} aria-hidden />
                <strong>{type}</strong>
                {!textChanged && detail && <span>{detail}</span>}
                <CrosshairSimpleIcon size={17} aria-hidden />
              </Button>
              {reasons.map((reason) => (
                <p key={reason}>{reason}</p>
              ))}
              {ordered.map((item) => (
                <div className={'comparison' + (item.property === 'text' ? ' copy' : '')} key={item.property}>
                  {item.property !== 'text' && <span>{propertyLabel(item.property)}</span>}
                  <div>
                    <span aria-label={'Before ' + item.from}>{item.from}</span>
                    <ArrowRightIcon size={14} />
                    <b aria-label={'After ' + item.to}>{item.to}</b>
                  </div>
                </div>
              ))}
            </div>
          )
        })}
      </div>
    </>
  )
}
