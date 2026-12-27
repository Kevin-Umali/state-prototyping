import { Button } from '@ui-sdk/react/button'
import { Input } from '@ui-sdk/react/input'
import {
  CaretRightIcon,
  ChatTextIcon,
  LockSimpleIcon,
  MagnifyingGlassIcon,
  WarningCircleIcon,
} from '../icons.js'
import type { useLibrary } from '../hooks/use-library.js'
import { Meter, ThemeButton, Trail } from './common.js'

type LibraryProps = ReturnType<typeof useLibrary>
type Journey = LibraryProps['sections'][number]['journeys'][number]

const Entry = (item: Journey) =>
  'error' in item ? (
    <div className="entry broken">
      <WarningCircleIcon size={18} aria-hidden />
      <div>
        <strong>{item.title}</strong>
        <p>{item.error}</p>
      </div>
    </div>
  ) : (
    <Button aria-label={'Open journey ' + item.title} render={<a className="entry" href={item.url} />}>
      <div>
        <strong>{item.title}</strong>
        <p>
          {item.kind} · {item.states.length} {item.states.length === 1 ? 'state' : 'states'}
        </p>
      </div>
      <div className="marks">
        {!!item.comments && (
          <span>
            <ChatTextIcon size={15} /> {item.comments}
          </span>
        )}
        {item.locked && <LockSimpleIcon size={15} role="img" aria-label="Locked" />}
      </div>
      <div className="progress">
        <span>
          {item.reviewed.length === item.states.length
            ? 'Reviewed'
            : item.reviewed.length + ' of ' + item.states.length}
        </span>
        <Meter states={item.states} reviewed={item.reviewed} />
      </div>
      <CaretRightIcon size={12} />
    </Button>
  )

export const Library = ({
  project,
  theme,
  toggle,
  folder,
  title,
  summary,
  sections,
  filter,
  search,
  empty,
  error,
}: LibraryProps) => (
  <div className="library">
    <header>
      <Trail project={project} folder={folder} />
      <ThemeButton theme={theme} toggle={toggle} />
    </header>
    <main className="shelf">
      <h1>{title}</h1>
      <p>{summary}</p>
      {error && <p role="alert">{error}</p>}
      {empty ? (
        <div className="empty">
          <h2>Create your first journey</h2>
          <p>Run this in your project, then reload this page.</p>
          <code>state-prototyping init .state-prototype/checkout --stack vanilla</code>
        </div>
      ) : (
        <label className="search">
          <MagnifyingGlassIcon size={16} />
          <Input
            type="search"
            placeholder={folder ? 'Search this folder' : 'Search all journeys'}
            aria-label="Search prototypes"
            value={search}
            onValueChange={filter}
          />
        </label>
      )}
      {sections.map((section) => (
        <section key={section.folder}>
          {section.title && (
            <h2>
              {section.folder ? (
                <Button
                  aria-label={'Open folder ' + section.title}
                  render={<a href={'/?folder=' + encodeURIComponent(section.folder)} />}
                >
                  {section.title}
                  <CaretRightIcon size={12} />
                </Button>
              ) : (
                section.title
              )}
            </h2>
          )}
          <div className="journeys">
            {section.journeys.map((item) => (
              <Entry key={item.url} {...item} />
            ))}
          </div>
        </section>
      ))}
      {!empty && !sections.length && (
        <p className="none">No journeys match “{search}”. Clear the search to see all journeys.</p>
      )}
    </main>
  </div>
)
