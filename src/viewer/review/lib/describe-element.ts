import {
  TextHIcon,
  TextAlignLeftIcon,
  TextTIcon,
  TextboxIcon,
  RowsIcon,
  RectangleIcon,
  StackIcon,
  FrameCornersIcon,
} from '../../icons.js'
const elements = {
  heading: ['Heading', TextHIcon],
  p: ['Paragraph', TextAlignLeftIcon],
  input: ['Input', TextboxIcon],
  textarea: ['Text area', TextboxIcon],
  button: ['Button', RectangleIcon],
  div: ['Group', StackIcon],
  section: ['Section', FrameCornersIcon],
  row: ['Row', RowsIcon],
  strong: ['Text', TextTIcon],
  small: ['Caption', TextTIcon],
} as const
export function describe(label: string) {
  const [tag, selector] = label.split(' ')
  const key = /^h[1-6]$/.test(tag) ? 'heading' : selector === '.row' ? 'row' : tag
  const [type, icon] = Object.hasOwn(elements, key)
    ? elements[key as keyof typeof elements]
    : [tag, StackIcon]
  const detail =
    label.match(/“(.+)”/)?.[1] ?? (selector?.match(/^[.#]/) ? selector.slice(1).replaceAll('-', ' ') : '')
  return { type, icon, detail: type.toLowerCase() === detail.toLowerCase() ? '' : detail }
}
export const propertyLabel = (value: string) =>
  value.replace('border-top-left-radius', 'Top left radius').replaceAll('-', ' ')
