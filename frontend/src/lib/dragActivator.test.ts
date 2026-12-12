import { describe, expect, it } from 'vitest'
import { startsBodyDrag } from './dragActivator'

function element(html: string): HTMLElement {
  const host = document.createElement('div')
  host.innerHTML = html
  return host.firstElementChild as HTMLElement
}

describe('startsBodyDrag', () => {
  it('starts a drag from a mouse press on the card itself', () => {
    expect(startsBodyDrag('mouse', element('<article><p>Title</p></article>'))).toBe(true)
  })

  it('leaves a press that lands on a control to that control', () => {
    const button = element('<article><button>Edit</button></article>').querySelector('button')

    expect(startsBodyDrag('mouse', button)).toBe(false)
  })

  it('does not drag from touch, so the lane still scrolls', () => {
    expect(startsBodyDrag('touch', element('<article><p>Title</p></article>'))).toBe(false)
  })

  it('ignores a press with no element behind it', () => {
    expect(startsBodyDrag('mouse', null)).toBe(false)
  })
})
