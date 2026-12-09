import { Component } from 'react'
import type { ReactNode } from 'react'

interface Props {
  children: ReactNode
}

/**
 * Shows a recovery screen instead of a blank page when rendering fails.
 * It deliberately doesn't save: the latest edit may be what broke rendering,
 * and saving it would overwrite the last good copy.
 */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <main role="alert" className="min-h-screen flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h1 className="text-base font-semibold text-fg-base dark:text-fg-base-dark mb-2">Something went wrong</h1>
          <p className="text-sm text-fg-muted dark:text-fg-muted-dark mb-6">
            Your saved projects are still in this browser. Reload to return to your library. Changes from the last few seconds may be lost.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="w-full rounded-lg border border-bd-base dark:border-bd-base-dark text-fg-subtle dark:text-fg-subtle-dark text-sm font-medium py-2 hover:bg-surface-neutral-subtle-hover dark:hover:bg-surface-neutral-subtle-hover-dark transition-colors"
          >
            Reload
          </button>
        </div>
      </main>
    )
  }
}
