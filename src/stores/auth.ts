import { defineStore } from 'pinia'
import { api } from '../lib/api'

export interface User {
  sub: string
  name: string
  email?: string
  avatar?: string
  provider: 'password' | 'imu' | 'inu'
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as User | null,
    loaded: false,
  }),
  actions: {
    async fetchMe(force = false) {
      if (this.loaded && !force) return this.user
      try {
        const data = await api<{ user: User | null }>('/api/auth/me')
        this.user = data.user
      } catch {
        this.user = null
      }
      this.loaded = true
      return this.user
    },
    async login(password: string) {
      const data = await api<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ password }),
      })
      this.user = data.user
      this.loaded = true
      return data.user
    },
    async logout() {
      await api('/api/auth/logout', { method: 'POST' })
      this.user = null
      this.loaded = true
    },
  },
})
