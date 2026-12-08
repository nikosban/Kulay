// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeProvider, useTheme } from './ThemeContext'

function ThemeProbe() {
  const { appearance, isDark, setAppearance } = useTheme()
  return (
    <div>
      <span data-testid="appearance">{appearance}</span>
      <span data-testid="resolved">{isDark ? 'dark' : 'light'}</span>
      <button onClick={() => setAppearance('light')}>Light appearance</button>
      <button onClick={() => setAppearance('dark')}>Dark appearance</button>
      <button onClick={() => setAppearance('system')}>System appearance</button>
    </div>
  )
}

describe('ThemeProvider', () => {
  let systemIsDark = false
  let listeners: Array<(event: MediaQueryListEvent) => void> = []

  beforeEach(() => {
    systemIsDark = false
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    listeners = []
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: systemIsDark,
        media: '(prefers-color-scheme: dark)',
        onchange: null,
        addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.push(listener),
        removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
          listeners = listeners.filter((candidate) => candidate !== listener)
        },
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
  })

  afterEach(() => {
    cleanup()
    document.documentElement.classList.remove('dark')
  })

  it('stores appearance independently and resolves System changes', () => {
    render(<ThemeProvider><ThemeProbe /></ThemeProvider>)

    expect(screen.getByTestId('appearance').textContent).toBe('system')
    expect(screen.getByTestId('resolved').textContent).toBe('light')

    fireEvent.click(screen.getByRole('button', { name: 'Dark appearance' }))
    expect(localStorage.getItem('kulay-theme')).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'System appearance' }))
    systemIsDark = true
    act(() => listeners.forEach((listener) => listener({ matches: true } as MediaQueryListEvent)))

    expect(screen.getByTestId('appearance').textContent).toBe('system')
    expect(screen.getByTestId('resolved').textContent).toBe('dark')
    expect(localStorage.getItem('kulay-theme')).toBe('system')
  })

  it('preserves a stored explicit appearance', () => {
    localStorage.setItem('kulay-theme', 'light')
    systemIsDark = true
    render(<ThemeProvider><ThemeProbe /></ThemeProvider>)

    expect(screen.getByTestId('appearance').textContent).toBe('light')
    expect(screen.getByTestId('resolved').textContent).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
})
