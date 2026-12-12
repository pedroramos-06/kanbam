import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ConfirmDialog from './ConfirmDialog'

function renderConfirmDialog(overrides: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) {
  const onConfirm = vi.fn()
  const onOpenChange = vi.fn()

  render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title="Delete card?"
      description="“Write tests” will be deleted from this column. This cannot be undone."
      confirmLabel="Delete card"
      onConfirm={onConfirm}
      {...overrides}
    />,
  )

  return { onConfirm, onOpenChange }
}

describe('ConfirmDialog', () => {
  afterEach(() => {
    cleanup()
  })

  it('asks for confirmation with the title and the consequence', async () => {
    renderConfirmDialog()

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete card?' })
    expect(dialog).toHaveTextContent('This cannot be undone.')
    expect(screen.getByRole('button', { name: 'Delete card' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('returns focus to the control that opened it when cancelled', async () => {
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open delete
          </button>
          <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            title="Delete card?"
            description="Gone."
            confirmLabel="Delete card"
            onConfirm={() => {}}
          />
        </>
      )
    }

    render(<Harness />)

    const trigger = screen.getByRole('button', { name: 'Open delete' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete card?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('runs the action when the confirm button is pressed', async () => {
    const { onConfirm, onOpenChange } = renderConfirmDialog()

    fireEvent.click(await screen.findByRole('button', { name: 'Delete card' }))

    expect(onConfirm).toHaveBeenCalledTimes(1)
    // The parent closes the dialog when the action settles, not the button.
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('stays open with both actions disabled while the work is pending', async () => {
    const { onConfirm, onOpenChange } = renderConfirmDialog({ pending: true })

    const action = await screen.findByRole('button', { name: 'Delete card' })
    expect(action).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()

    fireEvent.click(action)
    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })

    expect(onConfirm).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('closes without running the action when cancelled', async () => {
    const { onConfirm, onOpenChange } = renderConfirmDialog()

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('closes without running the action on Escape', async () => {
    const { onConfirm, onOpenChange } = renderConfirmDialog()

    await screen.findByRole('alertdialog', { name: 'Delete card?' })
    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
