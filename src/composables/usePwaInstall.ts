import { computed, ref } from 'vue'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const deferred = ref<BeforeInstallPromptEvent | null>(null)
const installed = ref(
  typeof window !== 'undefined' &&
    (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true),
)

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred.value = e as BeforeInstallPromptEvent
})
window.addEventListener('appinstalled', () => {
  deferred.value = null
  installed.value = true
})

/** "Installeer app"-knop (Android/Chrome/Edge). */
export function usePwaInstall() {
  const canInstall = computed(() => !!deferred.value && !installed.value)
  async function install() {
    const e = deferred.value
    if (!e) return false
    await e.prompt()
    const { outcome } = await e.userChoice
    deferred.value = null
    return outcome === 'accepted'
  }
  return { canInstall, installed, install }
}
