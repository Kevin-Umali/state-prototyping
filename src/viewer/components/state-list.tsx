import type { Ref } from 'react'
import { Input } from '@ui-sdk/react/input'
import { Button } from '@ui-sdk/react/button'
import { Icon } from '../graph/screens.js'
import type { groupStates } from '../lib/group-states.js'
import { ChatTextIcon, CheckIcon, LockSimpleIcon, MagnifyingGlassIcon } from '../icons.js'
import { Meter } from './common.js'

export interface StateListProps {
  verb: 'Select' | 'View'
  groups: ReturnType<typeof groupStates>
  areaCount: number
  states: string[]
  active: string
  reviewed: string[]
  noted: Set<string>
  search: string
  filter: (value: string) => void
  input?: Ref<HTMLInputElement>
  select: (id: string) => void
}
export const StateList = (props: StateListProps) => (
  <>
    <div className="states-head">
      <div className="line">
        <strong>States</strong>
        <span>
          {props.reviewed.length} of {props.states.length} reviewed
        </span>
      </div>
      <Meter states={props.states} reviewed={props.reviewed} />
      <label className="search">
        <MagnifyingGlassIcon size={16} />
        <Input
          ref={props.input}
          aria-label="Search states"
          placeholder="Find a state"
          value={props.search}
          onValueChange={props.filter}
        />
        {props.input && <kbd aria-hidden>/</kbd>}
      </label>
    </div>
    {props.groups.map((group) => (
      <section key={group.id}>
        {(props.areaCount > 1 || group.locked) && (
          <p>
            {group.label} {group.locked && <LockSimpleIcon role="img" aria-label="Locked" />}
          </p>
        )}
        {group.items.map((item) => {
          const reviewed = props.reviewed.includes(item.id)
          const noted = props.noted.has(item.id)
          return (
            <Button
              key={item.id}
              aria-label={props.verb + ' ' + item.label}
              aria-description={
                [reviewed && 'Reviewed', noted && 'Has notes'].filter(Boolean).join(', ') || undefined
              }
              aria-current={item.id === props.active ? 'step' : undefined}
              onClick={() => props.select(item.id)}
            >
              <Icon state={item} />
              <span>{item.label}</span>
              {noted && <ChatTextIcon size={15} />}
              {reviewed && <CheckIcon size={14} weight="bold" />}
            </Button>
          )
        })}
      </section>
    ))}
    {!props.groups.length && <p>No states match “{props.search}”. Clear the search to see all states.</p>}
  </>
)
