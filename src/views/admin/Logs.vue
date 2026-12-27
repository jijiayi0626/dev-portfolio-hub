<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ScrollText, RefreshCw, Loader2, Filter } from 'lucide-vue-next'
import { api } from '../../lib/api'
import { formatDate, relativeTime } from '../../lib/format'
import { toastError } from '../../lib/toast'
import { useI18n } from '../../lib/i18n'

const { t } = useI18n()

const logs = ref<any[]>([])
const total = ref(0)
const actions = ref<{ action: string; count: number }[]>([])
const action = ref('')
const loading = ref(true)
const loadingMore = ref(false)
const PAGE = 30

async function load(append = false) {
  if (append) loadingMore.value = true
  else loading.value = true
  try {
    const d = await api<{ list: any[]; total: number; actions: { action: string; count: number }[] }>(
      `/api/admin/audit?limit=${PAGE}&offset=${append ? logs.value.length : 0}${action.value ? `&action=${encodeURIComponent(action.value)}` : ''}`,
    )
    logs.value = append ? [...logs.value, ...d.list] : d.list
    total.value = d.total
    actions.value = d.actions || []
  } catch (e) {
    toastError(e, t('读取操作日志失败'))
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}
onMounted(() => load())

function changeAction() {
  load()
}

function prettyDetail(raw: string) {
  if (!raw) return ''
  try {
    return JSON.stringify(JSON.parse(raw))
  } catch {
    return raw
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[22px] font-semibold tracking-tight">{{ t('操作日志') }}</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">{{ t('记录后台的登录、编辑、导入与删除操作，便于回溯变更') }}</p>
      </div>
      <button class="btn" :disabled="loading" @click="load()"><RefreshCw :size="14" :class="{ 'animate-spin': loading }" /> {{ t('刷新') }}</button>
    </div>

    <div class="flex flex-col gap-2.5 sm:flex-row sm:items-center">
      <div class="relative sm:w-[280px]">
        <Filter :size="13" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
        <select v-model="action" class="select !pl-9" @change="changeAction">
          <option value="">{{ t('全部操作类型（{n}）', { n: actions.reduce((s, a) => s + a.count, 0) }) }}</option>
          <option v-for="a in actions" :key="a.action" :value="a.action">{{ a.action }}（{{ a.count }}）</option>
        </select>
      </div>
      <span class="ml-auto text-[12px] text-[var(--muted)]">{{ t('共 {n} 条记录', { n: total }) }}</span>
    </div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table min-w-[680px]">
          <thead>
            <tr>
              <th>{{ t('时间') }}</th>
              <th>{{ t('操作') }}</th>
              <th>{{ t('对象') }}</th>
              <th>{{ t('操作者') }}</th>
              <th>{{ t('详情') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in logs" :key="l.id">
              <td class="whitespace-nowrap">
                <div class="text-[12px]">{{ relativeTime(l.created_at) }}</div>
                <div class="mono text-[11px] text-[var(--muted)]">{{ formatDate(l.created_at) }}</div>
              </td>
              <td><span class="tag">{{ l.action }}</span></td>
              <td class="whitespace-nowrap text-[12px] text-[var(--text-2)]">
                {{ l.target_type || '—' }}
                <span v-if="l.target_id" class="mono text-[11px] text-[var(--muted)]">#{{ l.target_id }}</span>
              </td>
              <td class="text-[12px] text-[var(--text-2)]">{{ l.actor || '—' }}</td>
              <td class="max-w-[280px]">
                <div v-if="l.detail" class="mono truncate text-[11px] text-[var(--muted)]" :title="prettyDetail(l.detail)">{{ prettyDetail(l.detail) }}</div>
                <span v-else class="text-[12px] text-[var(--muted)]">—</span>
              </td>
            </tr>
            <tr v-if="loading"><td colspan="5" class="py-12 text-center text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</td></tr>
            <tr v-else-if="!logs.length">
              <td colspan="5" class="py-12 text-center text-[13px] text-[var(--muted)]">
                <ScrollText :size="20" class="mx-auto mb-2 opacity-40" />
                {{ t('还没有匹配的操作记录') }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="logs.length < total" class="flex justify-center">
      <button class="btn" :disabled="loadingMore" @click="load(true)">
        <Loader2 v-if="loadingMore" :size="14" class="animate-spin" />
        {{ loadingMore ? t('加载中…') : t('加载更多（已显示 {a} / {b}）', { a: logs.length, b: total }) }}
      </button>
    </div>
  </div>
</template>
