// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Button } from './Button'

afterEach(cleanup)

describe('Button', () => {
  it('defaults to type="button" so it never submits a form by accident', () => {
    render(<Button>Save</Button>)
    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('type')).toBe('button')
  })

  it('uses the title as the accessible name for icon-only buttons', () => {
    render(<Button iconOnly title="Rename"><svg /></Button>)
    expect(screen.getByRole('button', { name: 'Rename' })).toBeTruthy()
  })

  it('does not fire onClick when disabled', () => {
    const onClick = vi.fn()
    render(<Button disabled onClick={onClick}>Go</Button>)
    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    expect(onClick).not.toHaveBeenCalled()
  })

  it('merges extra classes', () => {
    render(<Button className="mt-2">Go</Button>)
    expect(screen.getByRole('button', { name: 'Go' }).className).toContain('mt-2')
  })
})
