export type ThemeMode = 'dark' | 'light' | 'system';

/**
 * Resolves the effective visual theme ('dark' | 'light') based on the current mode.
 * If 'system', queries window.matchMedia('(prefers-color-scheme: dark)').
 */
export function getEffectiveTheme(mode: ThemeMode = 'dark'): 'dark' | 'light' {
  if (mode === 'system') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'dark';
  }
  return mode === 'light' ? 'light' : 'dark';
}

/**
 * Applies the selected theme mode to document.documentElement and meta theme-color.
 * Sets class 'light' or 'dark' and data-theme="light" or "dark".
 * Returns the effective theme applied ('dark' | 'light').
 */
export function applyTheme(mode: ThemeMode = 'dark'): 'dark' | 'light' {
  const effective = getEffectiveTheme(mode);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (effective === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
      root.setAttribute('data-theme', 'light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    }

    // Update <meta name="theme-color"> for macOS window / mobile status bar
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', effective === 'light' ? '#f8fafc' : '#0a0a0a');
    }
  }
  return effective;
}

/**
 * Sets up a listener for OS-level theme changes when in 'system' mode.
 * Returns an unsubscription function.
 */
export function setupSystemThemeListener(onThemeChange: (effective: 'dark' | 'light') => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {};
  }

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const listener = (e: MediaQueryListEvent) => {
    const effective = e.matches ? 'dark' : 'light';
    onThemeChange(effective);
  };

  mediaQuery.addEventListener('change', listener);
  return () => {
    mediaQuery.removeEventListener('change', listener);
  };
}
