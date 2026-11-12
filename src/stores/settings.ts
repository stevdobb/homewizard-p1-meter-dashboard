import { defineStore } from 'pinia'
import { ref } from 'vue'
import { DEFAULT_SETTINGS, type Settings } from '../../shared/types'
import { get, put } from '@/lib/api'

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<Settings>({ ...DEFAULT_SETTINGS })
  const loaded = ref(false)

  async function load(force = false) {
    if (loaded.value && !force) return
    settings.value = await get<Settings>('/settings')
    loaded.value = true
  }

  async function save(next: Settings) {
    settings.value = await put<Settings>('/settings', next)
  }

  return { settings, loaded, load, save }
})
