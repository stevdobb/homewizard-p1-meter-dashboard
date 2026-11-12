import { ref } from 'vue'

const isDark = ref(document.documentElement.classList.contains('dark'))

function apply(dark: boolean) {
  isDark.value = dark
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

// Systeemvoorkeur volgen zolang de gebruiker niets koos
try {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let stored: string | null = null
    try {
      stored = localStorage.getItem('theme')
    } catch {
      /* geen storage */
    }
    if (!stored) apply(e.matches)
  })
} catch {
  /* oude browser */
}

export function useTheme() {
  function setTheme(mode: 'light' | 'dark' | 'system') {
    try {
      if (mode === 'system') localStorage.removeItem('theme')
      else localStorage.setItem('theme', mode)
    } catch {
      /* geen storage */
    }
    apply(mode === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : mode === 'dark')
  }
  const toggle = () => setTheme(isDark.value ? 'light' : 'dark')
  return { isDark, setTheme, toggle }
}
