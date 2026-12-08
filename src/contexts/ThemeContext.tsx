import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

export type AppearanceMode = 'light' | 'dark' | 'system'

interface ThemeContextType {
  appearance: AppearanceMode
  isDark: boolean
  setAppearance: (appearance: AppearanceMode) => void
}

const ThemeContext = createContext<ThemeContextType>({
  appearance: 'system',
  isDark: false,
  setAppearance: () => {},
})

function storedAppearance(): AppearanceMode {
  const stored = localStorage.getItem('kulay-theme')
  return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<AppearanceMode>(storedAppearance)
  const [systemIsDark, setSystemIsDark] = useState(() =>
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  )
  const isDark = appearance === 'dark' || (appearance === 'system' && systemIsDark)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const update = (event: MediaQueryListEvent | MediaQueryList) => setSystemIsDark(event.matches)
    update(query)
    query.addEventListener?.('change', update)
    return () => query.removeEventListener?.('change', update)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
    localStorage.setItem('kulay-theme', appearance)
  }, [appearance, isDark])

  return (
    <ThemeContext.Provider value={{ appearance, isDark, setAppearance }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
