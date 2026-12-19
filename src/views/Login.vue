<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { KeyRound, ShieldCheck, ArrowRight, AlertCircle } from 'lucide-vue-next'
import { useAuthStore } from '../stores/auth'
import { api } from '../lib/api'
import { toast, toastError } from '../lib/toast'
import { useSiteStore } from '../stores/site'

const auth = useAuthStore()
const site = useSiteStore()
const route = useRoute()
const router = useRouter()

const password = ref('')
const submitting = ref(false)
const imuEnabled = ref(false)

onMounted(async () => {
  site.load()
  if (route.query.error) toast(String(route.query.error), 'error')
  if (auth.user) {
    router.replace(String(route.query.redirect || '/admin'))
    return
  }
  try {
    const d = await api<{ enabled: boolean }>('/api/auth/imu/enabled')
    imuEnabled.value = d.enabled
  } catch {
    imuEnabled.value = false
  }
})

async function submit() {
  if (!password.value) return toast('请输入密码', 'error')
  submitting.value = true
  try {
    await auth.login(password.value)
    toast('登录成功', 'success')
    router.replace(String(route.query.redirect || '/admin'))
  } catch (e) {
    toastError(e, '登录失败')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex max-w-md flex-col px-4 pt-16 sm:pt-24">
    <div class="card p-7">
      <div class="mb-6 flex items-center gap-3">
        <div class="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)]">
          <ShieldCheck :size="18" class="text-[var(--accent)]" />
        </div>
        <div>
          <h1 class="text-[17px] font-semibold">登录后台</h1>
          <p class="text-[12px] text-[var(--muted)]">仅站长可访问，用于管理项目与资源</p>
        </div>
      </div>

      <form @submit.prevent="submit">
        <div class="field">
          <label class="label" for="pw">管理密码</label>
          <div class="relative">
            <KeyRound :size="14" class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input id="pw" v-model="password" type="password" class="input !pl-9" placeholder="输入 ADMIN_PASSWORD" autocomplete="current-password" />
          </div>
        </div>
        <button type="submit" class="btn btn-primary w-full" :disabled="submitting">
          {{ submitting ? '登录中…' : '登录' }}
          <ArrowRight v-if="!submitting" :size="14" />
        </button>
      </form>

      <template v-if="imuEnabled">
        <div class="my-5 flex items-center gap-3 text-[11px] text-[var(--muted)]">
          <span class="h-px flex-1 bg-[var(--border)]" /> 或 <span class="h-px flex-1 bg-[var(--border)]" />
        </div>
        <a href="/api/auth/imu/start" class="btn w-full">
          <ShieldCheck :size="14" /> 使用 IMU 通行证登录
        </a>
      </template>

      <div v-else class="mt-5 flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-[12px] leading-relaxed text-[var(--muted)]">
        <AlertCircle :size="13" class="mt-0.5 shrink-0" />
        <span>
          IMU 通行证尚未配置（需要在 Worker 里设置 <code class="mono text-[var(--accent)]">IMU_CLIENT_ID / IMU_AUTH_URL / IMU_TOKEN_URL / IMU_USERINFO_URL</code>），当前使用密码登录。
        </span>
      </div>
    </div>

    <RouterLink to="/" class="mt-6 text-center text-[12px] text-[var(--muted)] hover:text-[var(--text)]">← 返回前台</RouterLink>
  </div>
</template>
