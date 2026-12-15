import { Input } from '@ui-sdk/react/input'
import { Icon } from '../graph/screens.js'
import { Button } from '@ui-sdk/react/button'
import type { WorkspaceProps } from '../hooks/use-workspace.js'
import { ChatTextIcon, MagnifyingGlassIcon, CheckCircleIcon, LockSimpleIcon } from '../icons.js'
export const States = ({
  active,
  search,
  reviewed,
  groups,
  stateCount,
  noted,
  input,
  filter,
  inspect,
  focus,
}: WorkspaceProps['sidebar']) => (
  <aside className="list" aria-label="States">
    <div className="line">
      <strong>States</strong>
      <small>{stateCount}</small>
    </div>
    <label className="search">
      <MagnifyingGlassIcon size={16} />
      <Input
        ref={input}
        aria-label="Search states"
        placeholder="Find a state"
        value={search}
        onValueChange={filter}
      />
      <kbd>/</kbd>
    </label>
    {groups.map((group) => (
      <section key={group.id}>
        <p>
          {group.label} {group.locked && <LockSimpleIcon aria-label="Locked" />}
        </p>
        {group.items.map((item) => (
          <Button
            key={item.id}
            aria-label={'Select ' + item.label}
            aria-current={item.id === active ? 'step' : undefined}
            onClick={() => {
              inspect(item.id)
              focus(item.id)
            }}
          >
            <Icon state={item} />
            {item.label}
            {noted.has(item.id) && <ChatTextIcon size={14} />}
            {reviewed.includes(item.id) && <CheckCircleIcon size={16} aria-label="Reviewed" weight="fill" />}
          </Button>
        ))}
      </section>
    ))}
    {!groups.length && <p>No states match “{search}”. Clear the search to see all states.</p>}
    <footer>
      {reviewed.length} of {stateCount} reviewed
      <progress value={reviewed.length} max={stateCount} aria-label="Review progress" />
    </footer>
  </aside>
)
