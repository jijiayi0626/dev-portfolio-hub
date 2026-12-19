import { defineStore } from 'pinia'
import { api } from '../lib/api'

export interface SiteSettings {
  site_name: string
  site_tagline: string
  site_bio: string
  site_avatar: string
  social_github: string
  social_email: string
  social_x: string
  site_footer: string
}

export const useSiteStore = defineStore('site', {
  state: () => ({
    settings: {
      site_name: 'Dev Portfolio',
      site_tagline: '',
      site_bio: '',
      site_avatar: '',
      social_github: '',
      social_email: '',
      social_x: '',
      site_footer: '',
    } as SiteSettings,
    github: '',
    loaded: false,
  }),
  actions: {
    async load(force = false) {
      if (this.loaded && !force) return
      try {
        const data = await api<{ settings: SiteSettings; github: string }>('/api/public/site')
        this.settings = { ...this.settings, ...data.settings }
        this.github = data.github
        this.loaded = true
        const name = this.settings.site_name || 'Dev Portfolio'
        document.title = name
      } catch {
        /* 保持默认值 */
      }
    },
  },
})
