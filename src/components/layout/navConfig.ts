import type { Component } from 'vue'
import {
  ActivityIcon,
  BoltIcon,
  CpuIcon,
  DropletsIcon,
  FileTextIcon,
  GaugeIcon,
  LayoutDashboardIcon,
  SettingsIcon,
  WavesIcon,
} from '@lucide/vue'

export interface NavItem {
  label: string
  to: string
  icon: Component
  badge?: string
}

export interface NavGroup {
  label?: string
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    label: 'Dashboard',
    items: [
      { label: 'Overzicht', to: '/', icon: LayoutDashboardIcon },
      { label: 'Live', to: '/live', icon: ActivityIcon, badge: 'Live' },
    ],
  },
  {
    label: 'Verbruik',
    items: [
      { label: 'Elektriciteit', to: '/verbruik', icon: BoltIcon },
      { label: 'Gas & water', to: '/gas-water', icon: DropletsIcon },
      { label: 'Capaciteitstarief', to: '/capaciteit', icon: GaugeIcon },
      { label: 'Netkwaliteit', to: '/netkwaliteit', icon: WavesIcon },
    ],
  },
  {
    label: 'Systeem',
    items: [
      { label: 'P1-telegram', to: '/telegram', icon: FileTextIcon },
      { label: 'Apparaat', to: '/apparaat', icon: CpuIcon },
      { label: 'Instellingen', to: '/instellingen', icon: SettingsIcon },
    ],
  },
]
