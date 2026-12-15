import type { ReviewProps } from '../hooks/use-review.js'
import { GitDiffIcon, ChatTextIcon, XIcon } from '../../icons.js'
import { Tool, Note } from '../../components/common.js'
import { Changes } from './changes.js'
import { Pins } from './pins.js'
type Props = ReviewProps['panel']
export const Panel = (props: Props) => (
  <div className="review-side" hidden={!props.panel}>
    <div className="line">
      <strong>
        {props.panel === 'changes' ? (
          <>
            <GitDiffIcon size={19} /> Changes <span>{props.count}</span>
          </>
        ) : (
          <>
            <ChatTextIcon size={19} /> Notes
          </>
        )}
      </strong>
      <Tool
        label="Close panel"
        icon={XIcon}
        onClick={props.panel === 'changes' ? props.changes : props.notes}
      />
    </div>
    <div hidden={props.panel !== 'notes'}>
      <Pins key={props.active} {...props.pins} />
      <Note {...props.note} />
    </div>
    {props.panel === 'changes' && <Changes {...props.comparison} />}
  </div>
)
