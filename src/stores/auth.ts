import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { MeResponse } from '../../shared/types'
import { ApiError, get, post, setUnauthorizedHandler } from '@/lib/api'
import { router } from '@/router'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<MeResponse['user'] | null>(null)
  const checked = ref(false)
  const isAdmin = computed(() => user.value?.role === 'admin')

  async function fetchMe() {
    try {
      user.value = (await get<MeResponse>('/auth/me')).user
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 401) console.warn(e)
      user.value = null
    } finally {
      checked.value = true
    }
  }

  async function login(username: string, password: string, remember: boolean) {
    const res = await post<MeResponse>('/auth/login', { username, password, remember })
    user.value = res.user
    checked.value = true
  }

  async function logout() {
    try {
      await post('/auth/logout')
    } finally {
      user.value = null
      await router.push({ name: 'login' })
    }
  }

  setUnauthorizedHandler(() => {
    if (!user.value) return
    user.value = null
    const current = router.currentRoute.value
    if (!current.meta.public) router.push({ name: 'login', query: { redirect: current.fullPath } })
  })

  return { user, checked, isAdmin, fetchMe, login, logout }
})
