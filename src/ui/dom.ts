export type Child = Node | string | number | null | undefined | false
type Children = (Child | Child[])[]

export interface Props {
  readonly class?: string
  readonly onClick?: (event: MouseEvent) => void
  readonly disabled?: boolean
  readonly title?: string
  readonly attrs?: Readonly<Record<string, string>>
  readonly style?: string
}

/**
 * 小さな要素作成ヘルパー。文字列は必ず textContent として入れるので、
 * プレイヤーの名前などがHTMLとして解釈されることはない。
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Children
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (props.class) el.className = props.class
  if (props.title) el.title = props.title
  if (props.style) el.setAttribute('style', props.style)
  if (props.disabled && 'disabled' in el) (el as HTMLButtonElement).disabled = true
  Object.entries(props.attrs ?? {}).forEach(([k, v]) => el.setAttribute(k, v))
  const { onClick } = props
  if (onClick) el.addEventListener('click', (event) => onClick(event as MouseEvent))
  children.flat().forEach((c) => {
    if (c === null || c === undefined || c === false) return
    el.append(c instanceof Node ? c : document.createTextNode(String(c)))
  })
  return el
}

export function button(label: Child, onClick: () => void, opts: { class?: string; disabled?: boolean; title?: string } = {}): HTMLButtonElement {
  return h(
    'button',
    { class: opts.class ?? 'btn', disabled: opts.disabled, title: opts.title, attrs: { type: 'button' }, onClick: () => onClick() },
    label,
  )
}

/** 枠付きの窓（初代ドラクエ風） */
export function windowBox(className: string, ...children: Children): HTMLDivElement {
  return h('div', { class: `window ${className}` }, ...children)
}
