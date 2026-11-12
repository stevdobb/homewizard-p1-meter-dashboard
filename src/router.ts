import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import DashboardLayout from '@/layouts/DashboardLayout.vue'
import { useAuthStore } from '@/stores/auth'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    public?: boolean
    admin?: boolean
  }
}

const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { public: true, title: 'Aanmelden' } },
  {
    path: '/',
    component: DashboardLayout,
    children: [
      { path: '', name: 'overview', component: () => import('@/views/OverviewView.vue'), meta: { title: 'Overzicht' } },
      { path: 'live', name: 'live', component: () => import('@/views/LiveView.vue'), meta: { title: 'Live' } },
      { path: 'verbruik', name: 'energy', component: () => import('@/views/EnergyView.vue'), meta: { title: 'Elektriciteit' } },
      { path: 'gas-water', name: 'gas-water', component: () => import('@/views/GasWaterView.vue'), meta: { title: 'Gas & water' } },
      { path: 'capaciteit', name: 'capacity', component: () => import('@/views/CapacityView.vue'), meta: { title: 'Capaciteitstarief' } },
      { path: 'netkwaliteit', name: 'quality', component: () => import('@/views/QualityView.vue'), meta: { title: 'Netkwaliteit' } },
      { path: 'telegram', name: 'telegram', component: () => import('@/views/TelegramView.vue'), meta: { title: 'P1-telegram' } },
      { path: 'apparaat', name: 'device', component: () => import('@/views/DeviceView.vue'), meta: { title: 'Apparaat' } },
      { path: 'instellingen', name: 'settings', component: () => import('@/views/SettingsView.vue'), meta: { title: 'Instellingen' } },
    ],
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue'), meta: { public: true, title: 'Niet gevonden' } },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (!auth.checked) await auth.fetchMe()
  if (to.meta.public) {
    if (to.name === 'login' && auth.user) return { path: (to.query.redirect as string) || '/' }
    return true
  }
  if (!auth.user) return { name: 'login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : {} }
  return true
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · P1 Energie` : 'P1 Energie'
})
