import type { ReviewProps } from '../hooks/use-review.js'
import { DEFAULT_SPLIT } from '../../constants/preview.js'
type Props = ReviewProps['stage']
export const Stage = (props: Props) => (
  <section className="artboard-scroll" tabIndex={0} aria-label="Preview viewport">
    <div className="artboard-space" ref={props.viewport}>
      <div className="artboard" style={{ width: props.stageWidth }}>
        <div className="artboard-meta">
          <span>{props.view === 'after' ? 'After' : 'Before'}</span>
          <span>{props.previewWidth || '…'} px</span>
          {(props.view === 'slider' || props.view === 'split') && <span>After</span>}
        </div>
        <div
          className={'stage-body ' + props.view}
          style={{ '--position': props.split + '%' } as React.CSSProperties}
        >
          <iframe src={props.url} title="Expanded preview" ref={props.frame} />
          {props.view === 'slider' && (
            <input
              type="range"
              ref={props.divider}
              aria-label="Before and After divider"
              min={0}
              max={100}
              defaultValue={props.split}
              onInput={(event) => props.drag(event.currentTarget.valueAsNumber)}
              onPointerUp={(event) => props.commit(event.currentTarget.valueAsNumber)}
              onPointerCancel={(event) => props.commit(event.currentTarget.valueAsNumber)}
              onKeyUp={(event) => props.commit(event.currentTarget.valueAsNumber)}
              onDoubleClick={(event) => {
                event.currentTarget.value = String(DEFAULT_SPLIT)
                props.drag(DEFAULT_SPLIT)
                props.commit(DEFAULT_SPLIT)
              }}
            />
          )}
        </div>
      </div>
    </div>
  </section>
)
