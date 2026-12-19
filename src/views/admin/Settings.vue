<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Save, Globe, History } from 'lucide-vue-next'
import { api } from '../../lib/api'
import { relativeTime } from '../../lib/format'
import { toast, toastError } from '../../lib/toast'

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
const logs = ref<any[]>([])

async function load() {
  loading.value = true
  try {
    const [s, a] = await Promise.all([api('/api/admin/settings'), api('/api/admin/audit?limit=20')])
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
    toast('站点设置已保存', 'success')
  } catch (e) {
    toastError(e, '保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[20px] font-semibold tracking-tight">站点设置</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">修改前台展示的名称、简介与社交链接</p>
      </div>
      <button class="btn btn-primary" :disabled="saving" @click="save"><Save :size="14" /> {{ saving ? '保存中…' : '保存设置' }}</button>
    </div>

    <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div class="card p-5">
        <div v-if="loading" class="py-10 text-center text-[13px] text-[var(--muted)]">加载中…</div>
        <template v-else>
          <div class="mb-4 flex items-center gap-2">
            <Globe :size="15" class="text-[var(--accent)]" />
            <h2 class="text-[13px] font-semibold">前台内容</h2>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="field !mb-0">
              <label class="label">站点名称</label>
              <input v-model="form.site_name" class="input" />
            </div>
            <div class="field !mb-0">
              <label class="label">头像地址（可选）</label>
              <input v-model="form.site_avatar" class="input mono" placeholder="https://…" />
            </div>
          </div>
          <div class="field mt-4">
            <label class="label">首页大标题</label>
            <input v-model="form.site_tagline" class="input" />
          </div>
          <div class="field">
            <label class="label">个人 / 站点简介</label>
            <textarea v-model="form.site_bio" class="textarea" />
          </div>

          <div class="divider my-5" />

          <h2 class="mb-4 text-[13px] font-semibold">社交链接</h2>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="field !mb-0">
              <label class="label">GitHub</label>
              <input v-model="form.social_github" class="input mono" placeholder="https://github.com/…" />
            </div>
            <div class="field !mb-0">
              <label class="label">邮箱</label>
              <input v-model="form.social_email" class="input mono" placeholder="you@example.com" />
            </div>
            <div class="field !mb-0">
              <label class="label">X / Twitter（可选）</label>
              <input v-model="form.social_x" class="input mono" placeholder="https://x.com/…" />
            </div>
            <div class="field !mb-0">
              <label class="label">页脚文字</label>
              <input v-model="form.site_footer" class="input" />
            </div>
          </div>
        </template>
      </div>

      <div class="card overflow-hidden">
        <div class="flex items-center gap-1.5 border-b border-[var(--border)] px-4 py-3">
          <History :size="13" class="text-[var(--muted)]" />
          <h2 class="text-[13px] font-semibold">操作审计</h2>
        </div>
        <ul class="max-h-[520px] divide-y divide-[var(--border)] overflow-auto">
          <li v-for="l in logs" :key="l.id" class="px-4 py-2.5">
            <div class="mono text-[12px]">{{ l.action }} <span class="text-[var(--muted)]">#{{ l.target_id }}</span></div>
            <div class="mt-0.5 truncate text-[11px] text-[var(--muted)]">{{ l.actor }} · {{ relativeTime(l.created_at) }}</div>
          </li>
          <li v-if="!logs.length" class="px-4 py-8 text-center text-[13px] text-[var(--muted)]">暂无记录</li>
        </ul>
      </div>
    </div>
  </div>
</template>
