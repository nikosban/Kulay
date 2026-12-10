import { useEffect, useRef } from 'react'

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

/**
 * Keeps Tab focus inside `containerRef` while `isOpen`, and returns focus to the
 * previously focused element on close. Focus starts on `initialFocusRef` when
 * given, otherwise on the first focusable element.
 */
export function useFocusTrap(
  containerRef: React.RefObject<HTMLElement | null>,
  isOpen: boolean,
  initialFocusRef?: React.RefObject<HTMLElement | null>,
) {
  const returnFocusRef = useRef<Element | null>(null)

  useEffect(() => {
    if (!isOpen) return

    returnFocusRef.current = document.activeElement
    const container = containerRef.current
    if (!container) return

    const getFocusables = () => Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE))

    const initial = initialFocusRef?.current ?? getFocusables()[0]
    initial?.focus()

    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Tab') return
      const focs = getFocusables()
      if (focs.length === 0) { e.preventDefault(); return }
      const first = focs[0]!
      const last = focs[focs.length - 1]!
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus() }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      const ret = returnFocusRef.current
      if (ret instanceof HTMLElement) ret.focus()
    }
    // initialFocusRef is read once on open; refs are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, containerRef])
}
