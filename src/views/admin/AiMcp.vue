<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Sparkles, Save, Send, Plug, Plus, Trash2, CheckCircle2, XCircle, Loader2, MessageSquare, Wand2 } from 'lucide-vue-next'
import { api } from '../../lib/api'
import { toast, toastError } from '../../lib/toast'
import { useI18n } from '../../lib/i18n'

// ── AI 配置 ──
const { t } = useI18n()
const cfg = ref({ baseUrl: '', model: '', fallbackModel: '', apiKey: '', apiKeySet: false, apiKeyMasked: '' })
const cfgLoading = ref(true)
const savingCfg = ref(false)
const modelOptions = ref<string[]>([])

async function loadModels() {
  try {
    const d = await api<{ list: string[] }>('/api/admin/ai/models')
    modelOptions.value = d.list || []
  } catch {
    modelOptions.value = []
  }
}

async function loadCfg() {
  cfgLoading.value = true
  try {
    const d = await api('/api/admin/ai/config')
    cfg.value = { ...d, apiKey: '' }
  } catch (e) {
    toastError(e)
  } finally {
    cfgLoading.value = false
  }
  loadModels()
}

async function saveCfg() {
  savingCfg.value = true
  try {
    const d = await api('/api/admin/ai/config', {
      method: 'PUT',
      body: JSON.stringify({
        baseUrl: cfg.value.baseUrl,
        model: cfg.value.model,
        fallbackModel: cfg.value.fallbackModel,
        apiKey: cfg.value.apiKey,
      }),
    })
    cfg.value = { ...d, apiKey: '' }
    toast(t('AI 配置已保存'), 'success')
    loadModels()
  } catch (e) {
    toastError(e, t('保存失败'))
  } finally {
    savingCfg.value = false
  }
}

// ── 生成工具 ──
const genTask = ref<'summary' | 'changelog'>('summary')
const genName = ref('')
const genContent = ref('')
const genResult = ref('')
const genBusy = ref(false)
const genUsage = ref<any>(null)

async function runGenerate() {
  if (!genContent.value.trim()) return toast(t('先输入一些素材'), 'error')
  genBusy.value = true
  genResult.value = ''
  try {
    const d = await api<{ text: string; usage: any; model?: string; fallback?: boolean }>('/api/admin/ai/generate', {
      method: 'POST',
      body: JSON.stringify({ task: genTask.value, name: genName.value, content: genContent.value }),
    })
    genResult.value = d.text
    genUsage.value = d.usage
    if (d.fallback && d.model) toast(t('主模型繁忙，已自动切换 {model} 生成', { model: d.model }), 'info')
  } catch (e) {
    toastError(e, t('生成失败'))
  } finally {
    genBusy.value = false
  }
}

// ── 对话 ──
const chatInput = ref('')
const chatBusy = ref(false)
const chatUsage = ref<any>(null)
const messages = ref<{ role: 'user' | 'assistant'; content: string }[]>([])

async function sendChat() {
  const text = chatInput.value.trim()
  if (!text || chatBusy.value) return
  messages.value.push({ role: 'user', content: text })
  chatInput.value = ''
  chatBusy.value = true
  try {
    const d = await api<{ text: string; usage: any; model?: string; fallback?: boolean }>('/api/admin/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ messages: messages.value }),
    })
    messages.value.push({ role: 'assistant', content: d.text })
    chatUsage.value = d.usage
    if (d.fallback && d.model) toast(t('主模型繁忙，已自动切换 {model} 回复', { model: d.model }), 'info')
  } catch (e) {
    messages.value.pop()
    chatInput.value = text
    toastError(e, t('AI 请求失败'))
  } finally {
    chatBusy.value = false
  }
}

function resetChat() {
  messages.value = []
  chatUsage.value = null
}

// ── MCP ──
const servers = ref<any[]>([])
const serversLoading = ref(false)
const newServer = ref({ name: '', url: '', authHeader: '', authValue: '' })
const adding = ref(false)
const mcpResults = ref<Record<number, { loading?: boolean; ok?: boolean; message?: string; data?: any }>>({})

async function loadServers() {
  serversLoading.value = true
  try {
    servers.value = (await api('/api/admin/ai/mcp/servers')).list || []
  } catch (e) {
    toastError(e)
  } finally {
    serversLoading.value = false
  }
}

async function addServer() {
  if (!newServer.value.name.trim() || !newServer.value.url.trim()) return toast(t('名称和 URL 必填'), 'error')
  adding.value = true
  try {
    await api('/api/admin/ai/mcp/servers', { method: 'POST', body: JSON.stringify(newServer.value) })
    newServer.value = { name: '', url: '', authHeader: '', authValue: '' }
    toast(t('MCP 服务已添加'), 'success')
    await loadServers()
  } catch (e) {
    toastError(e, t('添加失败'))
  } finally {
    adding.value = false
  }
}

async function testServer(s: any) {
  mcpResults.value[s.id] = { loading: true }
  try {
    const data = await api(`/api/admin/ai/mcp/servers/${s.id}/test`, { method: 'POST' })
    mcpResults.value[s.id] = { ok: true, data }
  } catch (e: any) {
    mcpResults.value[s.id] = { ok: false, message: e.message || t('连接失败') }
  }
}

async function removeServer(s: any) {
  if (!confirm(t('删除 MCP 服务「{name}」？', { name: s.name }))) return
  try {
    await api(`/api/admin/ai/mcp/servers/${s.id}`, { method: 'DELETE' })
    toast(t('已删除'), 'success')
    await loadServers()
  } catch (e) {
    toastError(e)
  }
}

onMounted(() => {
  loadCfg()
  loadServers()
})

const aiReady = computed(() => cfg.value.apiKeySet || !!cfg.value.apiKey)
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="text-[20px] font-semibold tracking-tight">{{ t('MCP 与 AI') }}</h1>
      <p class="mt-1 text-[13px] text-[var(--muted)]">{{ t('配置模型接口用于生成简介与对话查询，接入外部 MCP Server 扩展能力') }}</p>
    </div>

    <div class="grid items-start gap-5 xl:grid-cols-2">
      <!-- AI 配置 + 生成 -->
      <div class="space-y-5">
        <div class="card p-5">
          <div class="mb-4 flex items-center gap-2">
            <Sparkles :size="15" class="text-[var(--accent)]" />
            <h2 class="text-[13px] font-semibold">{{ t('AI 接口配置') }}</h2>
            <span v-if="aiReady" class="pill pill-active ml-auto !text-[10px]"><span class="pill-dot" />{{ t('已配置') }}</span>
            <span v-else class="pill ml-auto !text-[10px]">{{ t('未配置') }}</span>
          </div>
          <div v-if="cfgLoading" class="py-6 text-center text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</div>
          <template v-else>
            <div class="field">
              <label class="label">{{ t('Base URL（OpenAI 兼容）') }}</label>
              <input v-model="cfg.baseUrl" class="input mono" placeholder="https://api.openai.com/v1" />
              <p class="mt-1.5 text-[11px] text-[var(--muted)]">{{ t('会自动拼接 /chat/completions') }}</p>
            </div>
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="field">
                <label class="label">{{ t('主模型') }}</label>
                <input v-model="cfg.model" class="input mono" list="ai-model-options" placeholder="deepseek-flash" />
              </div>
              <div class="field">
                <label class="label">{{ t('备用模型（可选）') }}</label>
                <input v-model="cfg.fallbackModel" class="input mono" list="ai-model-options" placeholder="glm-5.3" />
              </div>
            </div>
            <datalist id="ai-model-options">
              <option v-for="m in modelOptions" :key="m" :value="m" />
            </datalist>
            <p class="mt-1.5 text-[11px] leading-relaxed text-[var(--muted)]">
              {{ t('主模型限流（TPM / RPM）或报错时，自动换备用模型重试一次。') }}<span v-if="modelOptions.length">{{ t('接口可用模型 {n} 个，可从下拉选择。', { n: modelOptions.length }) }}</span>
            </p>
            <div class="field">
              <label class="label">API Key</label>
              <input v-model="cfg.apiKey" type="password" class="input mono" :placeholder="cfg.apiKeySet ? t('已设置（{mask}），留空不修改', { mask: cfg.apiKeyMasked }) : 'sk-…'" />
            </div>
            <button class="btn btn-primary btn-sm" :disabled="savingCfg" @click="saveCfg"><Save :size="13" /> {{ savingCfg ? t('保存中…') : t('保存配置') }}</button>
          </template>
        </div>

        <div class="card p-5">
          <div class="mb-4 flex items-center gap-2">
            <Wand2 :size="15" class="text-[var(--accent)]" />
            <h2 class="text-[13px] font-semibold">{{ t('生成工具') }}</h2>
          </div>
          <div class="flex gap-1.5">
            <button class="btn btn-sm" :class="{ '!border-[var(--accent)] !text-[var(--accent)]': genTask === 'summary' }" @click="genTask = 'summary'">{{ t('生成项目简介') }}</button>
            <button class="btn btn-sm" :class="{ '!border-[var(--accent)] !text-[var(--accent)]': genTask === 'changelog' }" @click="genTask = 'changelog'">{{ t('整理更新日志') }}</button>
          </div>
          <div class="field mt-3">
            <label class="label">{{ t('项目名称') }}</label>
            <input v-model="genName" class="input" placeholder="例如：INU Space" />
          </div>
          <div class="field">
            <label class="label">{{ genTask === 'summary' ? t('项目描述 / README 片段') : t('零散的改动记录') }}</label>
            <textarea v-model="genContent" class="textarea !min-h-[120px]" :placeholder="genTask === 'summary' ? t('贴一段仓库描述或 README 内容') : 'feat: 支持多图上传\nfix: 修复登录回调 404'" />
          </div>
          <button class="btn btn-primary btn-sm" :disabled="genBusy" @click="runGenerate">
            <Sparkles :size="13" /> {{ genBusy ? t('生成中…') : t('开始生成') }}
          </button>
          <div v-if="genResult" class="mt-4 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
            <div class="mb-1.5 text-[11px] text-[var(--muted)]">{{ t('结果') }}</div>
            <p class="whitespace-pre-wrap text-[13px] leading-relaxed">{{ genResult }}</p>
            <div v-if="genUsage" class="mono mt-2 text-[11px] text-[var(--muted)]">tokens: {{ genUsage.total_tokens }}</div>
          </div>
        </div>
      </div>

      <!-- 对话 + MCP -->
      <div class="space-y-5">
        <div class="card flex flex-col p-5">
          <div class="mb-3 flex items-center gap-2">
            <MessageSquare :size="15" class="text-[var(--accent)]" />
            <h2 class="text-[13px] font-semibold">{{ t('用自然语言查项目') }}</h2>
            <button v-if="messages.length" class="ml-auto text-[12px] text-[var(--muted)] hover:text-[var(--text)]" @click="resetChat">{{ t('清空') }}</button>
          </div>
          <div class="mb-3 flex h-[300px] flex-col gap-2.5 overflow-auto rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] p-3">
            <div v-if="!messages.length" class="m-auto max-w-[260px] text-center text-[12px] leading-relaxed text-[var(--muted)]">
              {{ t('试试问：「我有哪些私有项目？」') }}<br />{{ t('「最近更新过哪些项目？」') }}
            </div>
            <div
              v-for="(m, i) in messages"
              :key="i"
              class="max-w-[85%] rounded-[8px] px-3.5 py-2.5 text-[13px] leading-relaxed"
              :class="m.role === 'user' ? 'self-end bg-[var(--accent)] text-[var(--accent-ink)]' : 'self-start border border-[var(--border)] bg-[var(--surface)]'"
            >
              <span class="whitespace-pre-wrap">{{ m.content }}</span>
            </div>
            <div v-if="chatBusy" class="self-start rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[12px] text-[var(--muted)]">{{ t('思考中…') }}</div>
          </div>
          <div class="flex gap-2">
            <input v-model="chatInput" class="input" :placeholder="t('问点什么…')" @keydown.enter="sendChat" />
            <button class="btn btn-primary shrink-0" :disabled="chatBusy" @click="sendChat"><Send :size="14" /></button>
          </div>
          <div v-if="chatUsage" class="mono mt-2 text-[11px] text-[var(--muted)]">{{ t('上一次调用 tokens: {n}', { n: chatUsage.total_tokens }) }}</div>
        </div>

        <div class="card p-5">
          <div class="mb-4 flex items-center gap-2">
            <Plug :size="15" class="text-[var(--accent)]" />
            <h2 class="text-[13px] font-semibold">MCP Server</h2>
            <span class="ml-auto text-[11px] text-[var(--muted)]">{{ t('{n} 个', { n: servers.length }) }}</span>
          </div>

          <div class="mb-4 grid gap-2.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 sm:grid-cols-2">
            <div>
              <label class="label">{{ t('名称') }}</label>
              <input v-model="newServer.name" class="input" :placeholder="t('例如：Filesystem MCP')" />
            </div>
            <div>
              <label class="label">URL</label>
              <input v-model="newServer.url" class="input mono" placeholder="https://mcp.example.com/mcp" />
            </div>
            <div>
              <label class="label">{{ t('认证 Header（可选）') }}</label>
              <input v-model="newServer.authHeader" class="input mono" placeholder="Authorization" />
            </div>
            <div>
              <label class="label">{{ t('认证值（可选）') }}</label>
              <input v-model="newServer.authValue" type="password" class="input mono" placeholder="Bearer xxx" />
            </div>
            <div class="sm:col-span-2">
              <button class="btn btn-primary btn-sm" :disabled="adding" @click="addServer"><Plus :size="12" /> {{ adding ? t('添加中…') : t('添加 MCP 服务') }}</button>
            </div>
          </div>

          <div class="space-y-3">
            <div v-for="s in servers" :key="s.id" class="rounded-[8px] border border-[var(--border)] p-3.5">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-[13px] font-medium">{{ s.name }}</div>
                  <div class="mono mt-0.5 truncate text-[11px] text-[var(--muted)]">{{ s.url }}</div>
                </div>
                <div class="flex shrink-0 gap-1.5">
                  <button class="btn btn-sm" :disabled="mcpResults[s.id]?.loading" @click="testServer(s)">
                    <Loader2 v-if="mcpResults[s.id]?.loading" :size="12" class="animate-spin" />
                    <Plug v-else :size="12" />
                    {{ t('测试连接') }}
                  </button>
                  <button class="btn btn-sm btn-danger" @click="removeServer(s)"><Trash2 :size="12" /></button>
                </div>
              </div>

              <div v-if="mcpResults[s.id] && !mcpResults[s.id].loading" class="mt-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <template v-if="mcpResults[s.id].ok">
                  <div class="flex items-center gap-1.5 text-[12px] text-[var(--ok)]">
                    <CheckCircle2 :size="13" /> {{ t('已连接') }} {{ mcpResults[s.id].data?.serverInfo?.name }}
                    <span v-if="mcpResults[s.id].data?.serverInfo?.version" class="mono text-[11px] text-[var(--muted)]">v{{ mcpResults[s.id].data.serverInfo.version }}</span>
                  </div>
                  <div class="mt-2 flex flex-wrap gap-1.5">
                    <span v-for="t in mcpResults[s.id].data?.tools || []" :key="t.name" class="tag" :title="t.description">{{ t.name }}</span>
                    <span v-if="!(mcpResults[s.id].data?.tools || []).length" class="text-[12px] text-[var(--muted)]">{{ t('该服务未暴露工具') }}</span>
                  </div>
                </template>
                <div v-else class="flex items-start gap-1.5 text-[12px] text-[var(--danger)]">
                  <XCircle :size="13" class="mt-0.5 shrink-0" /> {{ mcpResults[s.id].message }}
                </div>
              </div>
            </div>
            <div v-if="!servers.length && !serversLoading" class="py-6 text-center text-[13px] text-[var(--muted)]">{{ t('还没有配置 MCP Server') }}</div>
          </div>
          <p class="mt-4 text-[11px] leading-relaxed text-[var(--muted)]">
            {{ t('说明：MCP 在这里是「AI 调工具」的扩展层，而不是数据同步方式；Cloudflare 与 GitHub 的数据一律通过各自官方 API 读取。') }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
