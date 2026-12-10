import { useEffect, useId, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import { IconX } from '@tabler/icons-react'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { cx } from '../cx'

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl'
/**
 * `dialog`: compact confirmation box — title, description, stacked actions.
 * `panel`: header / scrolling body / footer sections for richer content.
 */
export type ModalLayout = 'dialog' | 'panel'

export interface ModalProps {
  title: ReactNode
  description?: ReactNode
  onClose: () => void
  children?: ReactNode
  footer?: ReactNode
  size?: ModalSize
  layout?: ModalLayout
  /** Rendered before the title in the panel header, e.g. a Back button. */
  headerStart?: ReactNode
  /** Panel layout only. Defaults to true. */
  showCloseButton?: boolean
  closeLabel?: string
  /** Element focused when the modal opens; defaults to the first focusable. */
  initialFocusRef?: RefObject<HTMLElement | null>
  closeOnOverlayClick?: boolean
  bodyClassName?: string
}

const widths: Record<ModalSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
}

export function Modal({
  title,
  description,
  onClose,
  children,
  footer,
  size = 'md',
  layout = 'panel',
  headerStart,
  showCloseButton = true,
  closeLabel = 'Close',
  initialFocusRef,
  closeOnOverlayClick = true,
  bodyClassName,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose }, [onClose])

  useFocusTrap(dialogRef, true, initialFocusRef)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onCloseRef.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const describedBy = description ? descriptionId : undefined

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (closeOnOverlayClick && event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        className={cx(
          'w-full rounded-xl bg-surface-base shadow-xl',
          widths[size],
          layout === 'panel' && 'flex max-h-[90vh] flex-col overflow-hidden border border-bd-base',
          layout === 'dialog' && 'p-6',
        )}
      >
        {layout === 'dialog' ? (
          <>
            <h2 id={titleId} className="mb-2 text-base font-semibold text-fg-base">{title}</h2>
            {description && (
              <p id={descriptionId} className="mb-6 break-words text-sm text-fg-muted">{description}</p>
            )}
            {children}
            {footer && <div className="flex flex-col gap-2">{footer}</div>}
          </>
        ) : (
          <>
            <header className="flex items-start gap-2 border-b border-bd-base px-5 py-4">
              {headerStart}
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="break-words text-sm font-semibold text-fg-base">{title}</h2>
                {description && (
                  <p id={descriptionId} className="mt-1 text-xs text-fg-muted">{description}</p>
                )}
              </div>
              {showCloseButton && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={closeLabel}
                  className="-m-1 flex-shrink-0 rounded p-1 text-fg-placeholder transition-colors hover:text-fg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bd-strong"
                >
                  <IconX size={16} />
                </button>
              )}
            </header>
            <div className={cx('overflow-y-auto p-5', bodyClassName)}>{children}</div>
            {footer && (
              <footer className="flex flex-wrap justify-end gap-2 border-t border-bd-base px-5 py-3">{footer}</footer>
            )}
          </>
        )}
      </div>
    </div>
  )
}
