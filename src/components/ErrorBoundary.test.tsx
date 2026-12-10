// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('shows its children when nothing fails', () => {
  render(<ErrorBoundary>All good</ErrorBoundary>)
  expect(screen.getByText('All good')).toBeTruthy()
})

it('shows a recovery screen and leaves saved data alone when rendering fails', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  localStorage.setItem('kulay_project_1', 'saved')
  function Broken(): never {
    throw new Error('boom')
  }

  render(<ErrorBoundary><Broken /></ErrorBoundary>)

  expect(screen.getByRole('alert').textContent).toContain('Something went wrong')
  expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
  expect(localStorage.getItem('kulay_project_1')).toBe('saved')
})
