<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Save, Globe, History, Sun, Moon, Monitor, Check, ArrowRight, Palette, Download } from 'lucide-vue-next'
import { api } from '../../lib/api'
import { relativeTime } from '../../lib/format'
import { toast, toastError } from '../../lib/toast'
import { useI18n } from '../../lib/i18n'
import { originFromEvent, useTheme, type ThemeMode } from '../../lib/theme'

const { mode: themeMode, setTheme } = useTheme()
const { t } = useI18n()

const form = ref({
  site_name: '',
  site_tagline: '',
  site_bio: '',
  site_avatar: '',
  social_github: '',
  social_email: '',
  social_x: '',
  site_footer: '',
})
const loading = ref(true)
const saving = ref(false)
const exporting = ref(false)
const logs = ref<any[]>([])

async function exportBackup() {
  exporting.value = true
  try {
    const res = await fetch('/api/admin/export', { credentials: 'same-origin' })
    if (!res.ok) throw new Error(t('导出失败 ({n})', { n: res.status }))
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const now = new Date()
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
    a.href = url
    a.download = `dev-portfolio-backup-${stamp}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast(t('备份文件已开始下载'), 'success')
  } catch (e) {
    toastError(e, t('导出失败'))
  } finally {
    exporting.value = false
  }
}

const themeOptions: { value: ThemeMode; label: string; desc: string; icon: any }[] = [
  { value: 'light', label: t('浅色'), desc: t('白色卡片与浅灰底'), icon: Sun },
  { value: 'dark', label: t('深色'), desc: t('低光环境更舒适'), icon: Moon },
  { value: 'system', label: t('跟随系统'), desc: t('随系统外观自动切换'), icon: Monitor },
]

async function load() {
  loading.value = true
  try {
    const [s, a] = await Promise.all([api('/api/admin/settings'), api('/api/admin/audit?limit=12')])
    for (const k of Object.keys(form.value) as (keyof typeof form.value)[]) {
      form.value[k] = s.settings[k] || ''
    }
    logs.value = a.list
  } catch (e) {
    toastError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

async function save() {
  saving.value = true
  try {
    await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify(form.value) })
    toast(t('站点设置已保存'), 'success')
  } catch (e) {
    toastError(e, t('保存失败'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[22px] font-semibold tracking-tight">{{ t('站点设置') }}</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">{{ t('修改前台展示的名称、简介、社交链接与后台外观') }}</p>
      </div>
      <button class="btn btn-primary" :disabled="saving" @click="save"><Save :size="14" /> {{ saving ? t('保存中…') : t('保存设置') }}</button>
    </div>

    <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div class="space-y-5">
        <!-- 外观 -->
        <div class="card p-5">
          <div class="mb-4 flex items-center gap-2">
            <Palette :size="15" class="text-[var(--accent)]" />
            <h2 class="text-[13px] font-semibold">{{ t('后台外观') }}</h2>
          </div>
          <div class="grid gap-3 sm:grid-cols-3">
            <button
              v-for="opt in themeOptions"
              :key="opt.value"
              class="card-sub relative flex flex-col items-start gap-2 p-3.5 text-left transition-all"
              :class="themeMode === opt.value ? '!border-[var(--accent)] !bg-[var(--accent-soft)]' : 'hover:!border-[var(--border-strong)]'"
              :aria-pressed="themeMode === opt.value"
              @click="setTheme(opt.value, originFromEvent($event))"
            >
              <span class="flex items-center gap-2 text-[13px] font-medium" :class="themeMode === opt.value ? 'text-[var(--accent)]' : ''">
                <component :is="opt.icon" :size="15" /> {{ opt.label }}
              </span>
              <span class="text-[11.5px] text-[var(--muted)]">{{ opt.desc }}</span>
              <span v-if="themeMode === opt.value" class="absolute right-3 top-3 text-[var(--accent)]"><Check :size="14" /></span>
            </button>
          </div>
          <p class="mt-3 text-[11.5px] text-[var(--muted)]">{{ t('主题保存在当前浏览器，并同样作用于前台页面。') }}</p>
        </div>

        <div class="card p-5">
          <div v-if="loading" class="py-10 text-center text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</div>
          <template v-else>
            <div class="mb-4 flex items-center gap-2">
              <Globe :size="15" class="text-[var(--accent)]" />
              <h2 class="text-[13px] font-semibold">{{ t('前台内容') }}</h2>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <div class="field !mb-0">
                <label class="label">{{ t('站点名称') }}</label>
                <input v-model="form.site_name" class="input" />
              </div>
              <div class="field !mb-0">
                <label class="label">{{ t('头像地址（可选）') }}</label>
                <input v-model="form.site_avatar" class="input mono" placeholder="https://…" />
              </div>
            </div>
            <div class="field mt-4">
              <label class="label">{{ t('首页大标题') }}</label>
              <input v-model="form.site_tagline" class="input" />
            </div>
            <div class="field">
              <label class="label">{{ t('个人 / 站点简介') }}</label>
              <textarea v-model="form.site_bio" class="textarea" />
            </div>

            <div class="divider my-5" />

            <h2 class="mb-4 text-[13px] font-semibold">{{ t('社交链接') }}</h2>
            <div class="grid gap-4 sm:grid-cols-2">
              <div class="field !mb-0">
                <label class="label">GitHub</label>
                <input v-model="form.social_github" class="input mono" placeholder="https://github.com/…" />
              </div>
              <div class="field !mb-0">
                <label class="label">{{ t('邮箱') }}</label>
                <input v-model="form.social_email" class="input mono" placeholder="you@example.com" />
              </div>
              <div class="field !mb-0">
                <label class="label">{{ t('X / Twitter（可选）') }}</label>
                <input v-model="form.social_x" class="input mono" placeholder="https://x.com/…" />
              </div>
              <div class="field !mb-0">
                <label class="label">{{ t('页脚文字') }}</label>
                <input v-model="form.site_footer" class="input" />
              </div>
            </div>
          </template>
        </div>
      </div>

      <div class="space-y-5">
        <div class="card overflow-hidden">
          <div class="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <div class="flex items-center gap-1.5">
              <History :size="13" class="text-[var(--muted)]" />
              <h2 class="text-[13px] font-semibold">{{ t('最近操作') }}</h2>
            </div>
            <RouterLink to="/admin/logs" class="inline-flex items-center gap-1 text-[12px] text-[var(--accent)] hover:underline">
              {{ t('全部日志') }} <ArrowRight :size="12" />
            </RouterLink>
          </div>
          <ul class="max-h-[300px] divide-y divide-[var(--border)] overflow-auto">
            <li v-for="l in logs" :key="l.id" class="px-4 py-2.5">
              <div class="mono text-[12px]">{{ l.action }} <span class="text-[var(--muted)]">#{{ l.target_id }}</span></div>
              <div class="mt-0.5 truncate text-[11px] text-[var(--muted)]">{{ l.actor }} · {{ relativeTime(l.created_at) }}</div>
            </li>
            <li v-if="!logs.length" class="px-4 py-8 text-center text-[13px] text-[var(--muted)]">{{ t('暂无记录') }}</li>
          </ul>
        </div>

        <div class="card p-5">
          <h2 class="mb-1.5 text-[13px] font-semibold">{{ t('数据备份') }}</h2>
          <p class="text-[12px] leading-relaxed text-[var(--muted)]">
            {{ t('导出全部项目、更新日志与站点公开设置为 JSON 文件，方便本地留存或迁移；不包含 AI Key 等敏感配置。') }}
          </p>
          <button class="btn mt-3 w-full" :disabled="exporting" @click="exportBackup">
            <Download :size="13" /> {{ exporting ? t('正在导出…') : t('导出 JSON 备份') }}
          </button>
        </div>

        <div class="card p-5">
          <h2 class="mb-3 text-[13px] font-semibold">{{ t('运行环境') }}</h2>
          <dl class="space-y-2.5 text-[12px]">
            <div class="flex items-center justify-between gap-3">
              <dt class="text-[var(--muted)]">{{ t('前端') }}</dt>
              <dd class="mono">Vue 3 + Vite</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-[var(--muted)]">{{ t('后端') }}</dt>
              <dd class="mono">Hono on Workers</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-[var(--muted)]">{{ t('存储') }}</dt>
              <dd class="mono">D1 · KV · R2</dd>
            </div>
            <div class="flex items-center justify-between gap-3">
              <dt class="text-[var(--muted)]">{{ t('登录方式') }}</dt>
              <dd class="text-[var(--text-2)]">{{ t('密码 / INU 账号 / IMU 通行证') }}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  </div>
</template>
