<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { KeyRound, ShieldCheck, ArrowRight, AlertCircle, LogIn } from 'lucide-vue-next'
import { useAuthStore } from '../stores/auth'
import { api } from '../lib/api'
import { toast, toastError } from '../lib/toast'
import { useSiteStore } from '../stores/site'
import { useI18n } from '../lib/i18n'

const auth = useAuthStore()
const site = useSiteStore()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const password = ref('')
const submitting = ref(false)
const imuEnabled = ref(false)
const inuEnabled = ref(false)

onMounted(async () => {
  site.load()
  if (route.query.error) toast(String(route.query.error), 'error')
  if (auth.user) {
    router.replace(String(route.query.redirect || '/admin'))
    return
  }
  const [imu, inu] = await Promise.all([
    api<{ enabled: boolean }>('/api/auth/imu/enabled').catch(() => ({ enabled: false })),
    api<{ enabled: boolean }>('/api/auth/inu/enabled').catch(() => ({ enabled: false })),
  ])
  imuEnabled.value = !!imu.enabled
  inuEnabled.value = !!inu.enabled
})

async function submit() {
  if (!password.value) return toast(t('请输入密码'), 'error')
  submitting.value = true
  try {
    await auth.login(password.value)
    toast(t('登录成功'), 'success')
    router.replace(String(route.query.redirect || '/admin'))
  } catch (e) {
    toastError(e, t('登录失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex max-w-sm flex-col px-4 pt-16 sm:pt-24">
    <div class="mono flex items-center justify-between border-b border-[var(--border)] pb-3 text-[11px] uppercase tracking-[0.16em] text-[var(--muted)]">
      <span class="text-[var(--accent)]">Admin</span>
      <span>{{ t('仅站长可访问') }}</span>
    </div>

    <h1 class="display mt-7 text-[30px]">{{ t('登录后台') }}</h1>
    <p class="mt-2 text-[13px] leading-relaxed text-[var(--muted)]">{{ t('用于管理项目、GitHub 与 Cloudflare 资源。') }}</p>

    <form class="mt-8" @submit.prevent="submit">
      <div class="field">
        <label class="label" for="pw">{{ t('管理密码') }}</label>
        <div class="relative">
          <KeyRound :size="14" class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <input id="pw" v-model="password" type="password" class="input !py-2.5 !pl-9" :placeholder="t('输入 ADMIN_PASSWORD')" autocomplete="current-password" />
        </div>
      </div>
      <button type="submit" class="btn btn-primary w-full !py-2.5" :disabled="submitting">
        {{ submitting ? t('登录中…') : t('登录') }}
        <ArrowRight v-if="!submitting" :size="14" />
      </button>
    </form>

    <template v-if="inuEnabled || imuEnabled">
      <div class="my-5 flex items-center gap-3 text-[11px] text-[var(--muted)]">
        <span class="h-px flex-1 bg-[var(--border)]" /> {{ t('或') }} <span class="h-px flex-1 bg-[var(--border)]" />
      </div>
      <div class="space-y-2">
        <a v-if="inuEnabled" href="/api/auth/inu/start" class="btn btn-primary w-full !py-2.5">
          <LogIn :size="14" /> {{ t('使用 INU 账号登录') }}
        </a>
        <a v-if="imuEnabled" href="/api/auth/imu/start" class="btn w-full !py-2.5">
          <ShieldCheck :size="14" /> {{ t('使用 IMU 通行证登录') }}
        </a>
      </div>
      <p v-if="inuEnabled" class="mono mt-2 text-center text-[10px] leading-relaxed text-[var(--muted)]">{{ t('仅限管理员白名单内的 INU 账号') }}</p>
    </template>

    <div v-else class="mt-6 flex items-start gap-2 border border-[var(--border)] px-3 py-2.5 text-[12px] leading-relaxed text-[var(--muted)]">
      <AlertCircle :size="13" class="mt-0.5 shrink-0" />
      <span>
        {{ t('INU 账号 / IMU 通行证均未配置，当前使用密码登录。') }} <code class="mono text-[var(--accent)]">INU_CLIENT_ID / INU_CLIENT_SECRET</code> / <code class="mono text-[var(--accent)]">IMU_*</code>
      </span>
    </div>

    <RouterLink to="/" class="mono mt-8 text-center text-[11px] uppercase tracking-[0.1em] text-[var(--muted)] transition-colors hover:text-[var(--text)]">← {{ t('返回前台') }}</RouterLink>
  </div>
</template>
