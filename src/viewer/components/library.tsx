import { Button } from '@ui-sdk/react/button'
import { Input } from '@ui-sdk/react/input'
import {
  ArrowLeftIcon,
  CaretRightIcon,
  ChatTextIcon,
  FolderOpenIcon,
  FlowArrowIcon,
  LockSimpleIcon,
  MagnifyingGlassIcon,
} from '../icons.js'
import type { useLibrary } from '../hooks/use-library.js'
import { ThemeButton, Trail } from './common.js'

export const Library = ({
  project,
  theme,
  toggle,
  folder,
  title,
  folders,
  flows,
  filter,
  search,
  empty,
  error,
}: ReturnType<typeof useLibrary>) => (
  <div className="library">
    <header>
      <Trail project={project} folder={folder} />
      <ThemeButton theme={theme} toggle={toggle} />
    </header>
    <main className="shelf">
      {folder && (
        <Button render={<a className="back" href="/" />}>
          <ArrowLeftIcon />
          All prototypes
        </Button>
      )}
      <h1>{title}</h1>
      {error && <p role="alert">{error}</p>}
      <label className="search">
        <MagnifyingGlassIcon size={18} />
        <Input
          type="search"
          placeholder="Search all journeys…"
          aria-label="Search prototypes"
          value={search}
          onValueChange={filter}
        />
      </label>
      {folders.length > 0 && (
        <>
          <h2>Folders</h2>
          <div className="folders">
            {folders.map((item) => (
              <Button key={item.url} aria-label={'Open folder ' + item.title} render={<a href={item.url} />}>
                <FolderOpenIcon size={26} weight="duotone" />
                <strong>{item.title}</strong>
                <p>
                  {item.count} {item.count === 1 ? 'flow' : 'flows'}
                </p>
              </Button>
            ))}
          </div>
        </>
      )}
      {flows.length > 0 && <h2>Journeys</h2>}
      {flows.map((item) =>
        item.error ? (
          <div key={item.url} className="entry">
            {item.title}
            <p>{item.error}</p>
          </div>
        ) : (
          <Button
            key={item.url}
            aria-label={'Open journey ' + item.title}
            render={<a className="entry" href={item.url} />}
          >
            <FlowArrowIcon size={22} />
            <div>
              <strong>{item.title}</strong>
              <p>
                {item.kind} · {item.count} {item.count === 1 ? 'state' : 'states'}
              </p>
            </div>
            <span>
              {item.reviewed} of {item.count} reviewed
            </span>
            {!!item.comments && (
              <small>
                <ChatTextIcon /> {item.comments}
              </small>
            )}
            {!!item.locked && <LockSimpleIcon aria-label="Locked" />}
            <CaretRightIcon />
          </Button>
        ),
      )}
      {empty ? (
        <div className="empty">
          <h2>Create your first journey</h2>
          <code>state-prototyping init .state-prototype/checkout --stack vanilla</code>
        </div>
      ) : (
        !flows.length &&
        !folders.length && <p>No journeys match “{search}”. Clear the search to see all journeys.</p>
      )}
    </main>
  </div>
)
