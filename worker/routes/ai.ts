import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { audit, dbAll, dbFirst, dbRun, getAllSettings, getSetting, setSetting } from '../lib/db'

const aiRoutes = new Hono<AppEnv>()

async function getAiConfig(env: any) {
  return {
    baseUrl: (await getSetting(env, 'ai_base_url')).trim(),
    model: (await getSetting(env, 'ai_model')).trim(),
    fallbackModel: (await getSetting(env, 'ai_model_fallback')).trim(),
    apiKey: (await getSetting(env, 'ai_api_key')).trim(),
  }
}

/** 兼容 Base URL 末尾是否带 /chat/completions */
function aiRoot(baseUrl: string) {
  return baseUrl.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '')
}

async function chatWithModel(cfg: any, model: string, messages: any[], maxTokens: number) {
  const endpoint = /\/chat\/completions$/.test(cfg.baseUrl)
    ? cfg.baseUrl
    : `${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`
  let res: Response
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: maxTokens }),
    })
  } catch (e: any) {
    const err = new Error(`AI 接口网络异常：${e?.message || '请求失败'}`) as any
    err.status = 502
    throw err
  }
  const text = await res.text()
  let json: any = null
  try {
    json = JSON.parse(text)
  } catch {
    /* ignore */
  }
  if (!res.ok) {
    const raw = String(json?.error?.message || json?.message || '').trim()
    const isHtml = /text\/html/i.test(res.headers.get('content-type') || '') || /^\s*<!doctype html/i.test(text)
    const isRate = res.status === 429 || /tpm|rpm|rate[ -]?limit|too many requests|quota|exceed/i.test(raw)
    const message = isRate
      ? `AI 接口限流（${raw || `HTTP ${res.status}`}）：上游每分钟 Token 或请求配额已用尽，请稍后重试或更换模型`
      : isHtml
        ? `AI 接口返回异常页面（HTTP ${res.status}），请检查 Base URL 是否指向 OpenAI 兼容接口`
        : raw.slice(0, 200) || `AI 接口错误 ${res.status}`
    const err = new Error(message) as any
    err.status = isRate ? 429 : 502
    throw err
  }
  const content = json?.choices?.[0]?.message?.content || ''
  return { content, usage: json?.usage || null, model: json?.model || model }
}

async function aiChat(env: any, messages: any[], maxTokens = 1024) {
  const cfg = await getAiConfig(env)
  if (!cfg.baseUrl || !cfg.model || !cfg.apiKey) {
    const err = new Error('尚未配置 AI 接口（Base URL / Model / API Key）') as any
    err.status = 400
    throw err
  }
  // 主模型优先；主模型失败（限流 / 报错 / 网络异常）时自动切到备用模型重试一次
  const models = Array.from(new Set([cfg.model, cfg.fallbackModel].filter(Boolean))) as string[]
  const errors: any[] = []
  for (let i = 0; i < models.length; i++) {
    try {
      const r = await chatWithModel(cfg, models[i], messages, maxTokens)
      return { ...r, fallback: i > 0 }
    } catch (e: any) {
      errors.push(e)
    }
  }
  if (errors.length === 1) throw errors[0]
  const err = new Error(
    models.map((m, i) => `${i === 0 ? '主模型' : '备用模型'} ${m}：${errors[i]?.message || '失败'}`).join('；'),
  ) as any
  err.status = errors[0]?.status || errors[errors.length - 1]?.status || 502
  throw err
}

/** 读取上游可用模型列表，供后台下拉提示；失败时返回空数组不阻塞页面 */
async function listModels(cfg: any): Promise<string[]> {
  if (!cfg.baseUrl || !cfg.apiKey) return []
  try {
    const res = await fetch(`${aiRoot(cfg.baseUrl)}/models`, {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
    })
    if (!res.ok) return []
    const json: any = await res.json().catch(() => null)
    const rows = Array.isArray(json?.data) ? json.data : []
    return rows.map((m: any) => String(m?.id || '').trim()).filter(Boolean)
  } catch {
    return []
  }
}

// ── AI 配置 ──
aiRoutes.get('/config', async (c) => {
  const all = await getAllSettings(c.env)
  const key = all.ai_api_key || ''
  return c.json({
    code: 0,
    data: {
      baseUrl: all.ai_base_url || '',
      model: all.ai_model || '',
      fallbackModel: all.ai_model_fallback || '',
      apiKeySet: !!key,
      apiKeyMasked: key ? `${key.slice(0, 3)}****${key.slice(-4)}` : '',
    },
  })
})

aiRoutes.put('/config', async (c) => {
  const body = await c.req.json<any>().catch(() => ({}))
  const user = c.get('user') as any
  if (body.baseUrl !== undefined) await setSetting(c.env, 'ai_base_url', String(body.baseUrl || '').trim())
  if (body.model !== undefined) await setSetting(c.env, 'ai_model', String(body.model || '').trim())
  if (body.fallbackModel !== undefined) await setSetting(c.env, 'ai_model_fallback', String(body.fallbackModel || '').trim())
  if (body.apiKey && !String(body.apiKey).includes('****')) await setSetting(c.env, 'ai_api_key', String(body.apiKey).trim())
  await audit(c.env, user?.name || 'admin', 'ai.config.update', 'settings', '', { keys: Object.keys(body) })
  const all = await getAllSettings(c.env)
  const key = all.ai_api_key || ''
  return c.json({
    code: 0,
    data: {
      baseUrl: all.ai_base_url || '',
      model: all.ai_model || '',
      fallbackModel: all.ai_model_fallback || '',
      apiKeySet: !!key,
      apiKeyMasked: key ? `${key.slice(0, 3)}****${key.slice(-4)}` : '',
    },
  })
})

/** 上游可用模型列表，供后台主/备用模型下拉选择 */
aiRoutes.get('/models', async (c) => {
  const list = await listModels(await getAiConfig(c.env))
  return c.json({ code: 0, data: { list } })
})

aiRoutes.post('/generate', async (c) => {
  const body = await c.req.json<any>().catch(() => ({}))
  const task = String(body.task || 'summary')
  const name = String(body.name || '未命名项目')
  const content = String(body.content || '')
  if (!content.trim()) return c.json({ code: 400, message: '请先填写仓库描述或笔记内容' }, 400)

  const system =
    task === 'changelog'
      ? '你是一位严谨的开源项目维护者。请把用户给的零散改动整理成 Markdown 更新日志：按「新增 / 修复 / 优化 / 移除」分类，使用列表，措辞简洁客观，用中文，不要编造用户没提到的功能。'
      : '你是一位技术文案编辑。请根据用户提供的项目信息写一段 60-110 字的中文项目简介，突出它解决什么问题、技术亮点，风格克制专业，不要使用感叹号和营销腔，直接输出简介正文。'

  try {
    const r = await aiChat(c.env, [
      { role: 'system', content: system },
      { role: 'user', content: `项目名称：${name}\n\n${content}` },
    ], 800)
    return c.json({ code: 0, data: { text: r.content, usage: r.usage, model: r.model, fallback: r.fallback } })
  } catch (e: any) {
    return c.json({ code: e.status || 500, message: e.message }, e.status || 500)
  }
})

aiRoutes.post('/chat', async (c) => {
  const body = await c.req.json<any>().catch(() => ({}))
  const history = Array.isArray(body.messages) ? body.messages.slice(-10) : []
  if (!history.length) return c.json({ code: 400, message: '缺少消息内容' }, 400)

  // 给 AI 一份项目清单作为上下文，让它能回答“我有哪些私有项目”这类问题
  const projects = await dbAll<any>(
    c.env,
    'SELECT name, slug, summary, status, visibility, tech_stack, stars, updated_at FROM projects ORDER BY updated_at DESC LIMIT 200',
  )
  const brief = projects.map((p) => ({
    name: p.name,
    summary: p.summary,
    status: p.status,
    visibility: p.visibility,
    tech_stack: p.tech_stack,
    stars: p.stars,
    updated_at: p.updated_at,
  }))
  const system = `你是这个开发者作品集后台的 AI 助手，负责帮站长管理项目数据。只依据下面提供的项目清单回答，不确定的就说不知道；回答简洁，用中文。项目清单（JSON）：\n${JSON.stringify(brief)}`

  try {
    const r = await aiChat(c.env, [{ role: 'system', content: system }, ...history], 1024)
    return c.json({ code: 0, data: { text: r.content, usage: r.usage, model: r.model, fallback: r.fallback } })
  } catch (e: any) {
    return c.json({ code: e.status || 500, message: e.message }, e.status || 500)
  }
})

// ── MCP Server 管理 ──
aiRoutes.get('/mcp/servers', async (c) => {
  const rows = await dbAll<any>(c.env, 'SELECT * FROM mcp_servers ORDER BY id DESC')
  return c.json({
    code: 0,
    data: {
      list: rows.map((r) => ({
        id: r.id,
        name: r.name,
        url: r.url,
        authHeader: r.auth_header || '',
        authSet: !!r.auth_value,
        enabled: !!r.enabled,
        created_at: r.created_at,
      })),
    },
  })
})

aiRoutes.post('/mcp/servers', async (c) => {
  const body = await c.req.json<any>().catch(() => ({}))
  const name = String(body.name || '').trim()
  const url = String(body.url || '').trim()
  if (!name || !url) return c.json({ code: 400, message: '名称和 URL 必填' }, 400)
  if (!/^https?:\/\//.test(url)) return c.json({ code: 400, message: 'URL 必须以 http(s):// 开头' }, 400)
  const res = await dbRun(
    c.env,
    'INSERT INTO mcp_servers (name, url, auth_header, auth_value, enabled) VALUES (?, ?, ?, ?, ?)',
    [name, url, String(body.authHeader || '').trim(), String(body.authValue || '').trim(), body.enabled === false ? 0 : 1],
  )
  const user = c.get('user') as any
  await audit(c.env, user?.name || 'admin', 'mcp.create', 'mcp', res.meta?.last_row_id, { name, url })
  return c.json({ code: 0, data: { id: res.meta?.last_row_id } })
})

aiRoutes.delete('/mcp/servers/:id', async (c) => {
  const id = Number(c.req.param('id'))
  const row = await dbFirst<any>(c.env, 'SELECT * FROM mcp_servers WHERE id = ?', [id])
  if (!row) return c.json({ code: 404, message: '不存在' }, 404)
  await dbRun(c.env, 'DELETE FROM mcp_servers WHERE id = ?', [id])
  const user = c.get('user') as any
  await audit(c.env, user?.name || 'admin', 'mcp.delete', 'mcp', id, { name: row.name })
  return c.json({ code: 0, data: true })
})

/** 测试 MCP Server 连通性：initialize → tools/list（Streamable HTTP） */
aiRoutes.post('/mcp/servers/:id/test', async (c) => {
  const id = Number(c.req.param('id'))
  const row = await dbFirst<any>(c.env, 'SELECT * FROM mcp_servers WHERE id = ?', [id])
  if (!row) return c.json({ code: 404, message: '不存在' }, 404)

  const baseHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  }
  if (row.auth_header && row.auth_value) baseHeaders[row.auth_header] = row.auth_value

  const parse = async (res: Response) => {
    const ctype = res.headers.get('content-type') || ''
    if (ctype.includes('text/event-stream')) {
      const text = await res.text()
      for (const rawLine of text.split('\n')) {
        const line = rawLine.trim()
        if (!line.startsWith('data:')) continue
        try {
          const j = JSON.parse(line.slice(5).trim())
          if (j.result !== undefined || j.error !== undefined) return j
        } catch {
          /* skip */
        }
      }
      throw new Error('SSE 响应无法解析')
    }
    return res.json()
  }

  try {
    const initRes = await fetch(row.url, {
      method: 'POST',
      headers: baseHeaders,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'dev-portfolio-hub', version: '1.0.0' },
        },
      }),
    })
    const sessionId = initRes.headers.get('mcp-session-id')
    const initJson: any = await parse(initRes)
    if (initJson?.error) return c.json({ code: 502, message: `initialize 失败: ${initJson.error.message}` }, 502)
    // 注意：initJson 可能是 SSE 已消费完的情况，下面 tools/list 用独立请求，不强依赖通知
    const headers2 = { ...baseHeaders }
    if (sessionId) headers2['Mcp-Session-Id'] = sessionId

    await fetch(row.url, {
      method: 'POST',
      headers: headers2,
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    }).catch(() => null)

    const toolsRes = await fetch(row.url, {
      method: 'POST',
      headers: headers2,
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
    })
    const toolsJson: any = await parse(toolsRes)
    if (toolsJson?.error) return c.json({ code: 502, message: `tools/list 失败: ${toolsJson.error.message}` }, 502)

    const info = initJson?.result?.serverInfo || {}
    const tools = (toolsJson?.result?.tools || []).map((t: any) => ({
      name: t.name,
      description: t.description || '',
    }))
    return c.json({
      code: 0,
      data: {
        serverInfo: { name: info.name || row.name, version: info.version || '' },
        protocolVersion: initJson?.result?.protocolVersion || '',
        tools,
      },
    })
  } catch (e: any) {
    return c.json({ code: 502, message: `连接失败: ${e.message}` }, 502)
  }
})

export default aiRoutes
