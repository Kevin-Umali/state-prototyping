import type { ReviewProps } from './hooks/use-review.js'
import './studio.css'
import { Toolbar } from './components/toolbar.js'
import { Journey } from './components/journey.js'
import { Stage } from './components/stage.js'
import { Panel } from './components/panel.js'
import { Dock } from './components/dock.js'
export const ReviewStudio = (props: ReviewProps) => (
  <>
    <Toolbar {...props.toolbar} />
    <div className="studio-body">
      <Journey {...props.journey} />
      <Stage {...props.stage} />
      <Panel {...props.panel} />
    </div>
    <Dock {...props.dock} />
  </>
)
