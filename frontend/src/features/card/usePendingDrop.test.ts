import type { DropAnimationFunctionArguments } from '@dnd-kit/core'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cardDropId } from '../../lib/dropTarget'
import { usePendingDrop } from './usePendingDrop'

function makeArgs(cardId = 1) {
  const activeNode = document.createElement('article')
  const overlayNode = document.createElement('div')
  let finish: (() => void) | undefined
  const animate = vi.fn().mockImplementation(() => {
    const animation = { onfinish: null as null | (() => void) }
    finish = () => animation.onfinish?.()
    return animation
  })
  overlayNode.animate = animate as unknown as Element['animate']

  return {
    args: {
      active: { id: cardDropId(cardId), node: activeNode },
      dragOverlay: {
        node: overlayNode,
        rect: { top: 100, left: 50, width: 200, height: 100 },
      },
      transform: { x: 10, y: 20, scaleX: 1, scaleY: 1 },
    } as unknown as DropAnimationFunctionArguments,
    activeNode,
    animate,
    finish: () => finish?.(),
  }
}

const slots = {
  source: { top: 400, left: 20 },
  target: { top: 200, left: 30 },
}

describe('usePendingDrop', () => {
  afterEach(() => {
    vi.mocked(window.matchMedia).mockClear()
  })

  it('releases the overlay immediately when no move was sent', () => {
    const { result } = renderHook(() => usePendingDrop())
    const { args, animate } = makeArgs()

    expect(result.current.dropAnimation(args)).toBeUndefined()
    expect(animate).not.toHaveBeenCalled()
  })

  it('returns the promise it tracks', () => {
    const { result } = renderHook(() => usePendingDrop())
    const settled = Promise.resolve(true)

    expect(result.current.track(settled, slots)).toBe(settled)
  })

  it('settles the overlay into the target slot when the server accepts', async () => {
    const { result } = renderHook(() => usePendingDrop())
    const { args, activeNode, animate, finish } = makeArgs(7)
    let accept!: (accepted: boolean) => void
    const settled = new Promise<boolean>((resolve) => {
      accept = resolve
    })

    act(() => {
      result.current.track(settled, slots)
    })
    let animation: Promise<void> | void = undefined
    act(() => {
      animation = result.current.dropAnimation(args)
    })

    // The card is held and concealed while the server decides.
    expect(result.current.heldCardId).toBe(7)
    expect(activeNode.style.opacity).toBe('0')

    await act(async () => {
      accept(true)
    })

    expect(animate).toHaveBeenCalledTimes(1)
    const [keyframes] = animate.mock.calls[0] as [Keyframe[], KeyframeAnimationOptions]
    // Overlay top-left is (50, 100); the target slot is (30, 200).
    expect(keyframes[1].transform).toBe('translate3d(-10px, 120px, 0) scaleX(1) scaleY(1)')

    await act(async () => {
      finish()
      await animation
    })

    expect(result.current.heldCardId).toBeNull()
    expect(activeNode.style.opacity).toBe('')
  })

  it('settles back into the source slot when the server refuses', async () => {
    const { result } = renderHook(() => usePendingDrop())
    const { args, animate, finish } = makeArgs(3)
    let accept!: (accepted: boolean) => void
    const settled = new Promise<boolean>((resolve) => {
      accept = resolve
    })

    act(() => {
      result.current.track(settled, slots)
    })
    let animation: Promise<void> | void = undefined
    act(() => {
      animation = result.current.dropAnimation(args)
    })

    await act(async () => {
      accept(false)
    })

    const [keyframes] = animate.mock.calls[0] as [Keyframe[], KeyframeAnimationOptions]
    // Overlay top-left is (50, 100); the source slot is (20, 400).
    expect(keyframes[1].transform).toBe('translate3d(-20px, 320px, 0) scaleX(1) scaleY(1)')

    await act(async () => {
      finish()
      await animation
    })
  })

  it('does not animate when reduced motion is requested', async () => {
    vi.mocked(window.matchMedia).mockReturnValueOnce({ matches: true } as MediaQueryList)
    const { result } = renderHook(() => usePendingDrop())
    const { args, animate, finish } = makeArgs(5)

    act(() => {
      result.current.track(Promise.resolve(true), slots)
    })
    let animation: Promise<void> | void = undefined
    act(() => {
      animation = result.current.dropAnimation(args)
    })

    await act(async () => {
      finish()
      await animation
    })

    expect(animate).not.toHaveBeenCalled()
  })

  it('releases without animating when a slot could not be measured', async () => {
    const { result } = renderHook(() => usePendingDrop())
    const { args, animate } = makeArgs(9)

    act(() => {
      result.current.track(Promise.resolve(true), { source: null, target: null })
    })
    let animation: Promise<void> | void = undefined
    act(() => {
      animation = result.current.dropAnimation(args)
    })

    await act(async () => {
      await animation
    })

    expect(animate).not.toHaveBeenCalled()
    expect(result.current.heldCardId).toBeNull()
  })

  it('holds only the drop that was tracked', () => {
    const { result } = renderHook(() => usePendingDrop())
    const { args } = makeArgs()

    act(() => {
      result.current.track(Promise.resolve(true), slots)
    })

    expect(result.current.dropAnimation(args)).toBeInstanceOf(Promise)
    expect(result.current.dropAnimation(args)).toBeUndefined()
  })
})
