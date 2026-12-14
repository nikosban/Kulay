import { Component } from 'react'
import { Button } from '../ui'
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
          <h1 className="text-base font-semibold text-fg-base mb-2">Something went wrong</h1>
          <p className="text-sm text-fg-muted mb-6">
            Your saved projects are still in this browser. Reload to return to your library. Changes from the last few seconds may be lost.
          </p>
          <Button
            onClick={() => window.location.reload()}
            variant="secondary" fullWidth
          >
            Reload
          </Button>
        </div>
      </main>
    )
  }
}
