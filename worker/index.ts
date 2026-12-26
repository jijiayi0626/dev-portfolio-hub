import { Hono } from 'hono'
import type { AppEnv } from './env'
import authRoutes from './routes/auth'
import publicRoutes from './routes/public'
import assetsRoutes from './routes/assets'
import projectsRoutes from './routes/projects'
import cfRoutes from './routes/cf'
import githubRoutes from './routes/github'
import aiRoutes from './routes/ai'
import feedRoutes from './routes/feed'
import opsRoutes from './routes/ops'
import cronRoutes from './routes/cron'
import { runDueJobs } from './lib/cron-runner'
import { requireAuth, sameOriginGuard } from './lib/auth'

const app = new Hono<AppEnv>()

app.use('/api/*', sameOriginGuard)

app.get('/api/health', (c) => c.json({ code: 0, data: { ok: true, ts: Date.now() } }))

app.route('/api/auth', authRoutes)
app.route('/api/public', publicRoutes)
app.route('/api/assets', assetsRoutes)
// RSS / sitemap / robots：非 /api 路径，需要 wrangler.jsonc 里 run_worker_first 覆盖
app.route('/', feedRoutes)

const admin = new Hono<AppEnv>()
admin.use('*', requireAuth)
admin.route('/', projectsRoutes)
admin.route('/', opsRoutes)
admin.route('/cf', cfRoutes)
admin.route('/github', githubRoutes)
admin.route('/ai', aiRoutes)
admin.route('/cron', cronRoutes)
app.route('/api/admin', admin)

app.notFound((c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({ code: 404, message: '接口不存在' }, 404)
  }
  // 非 /api 路径在正常配置下由 Static Assets 处理，这里只是兜底
  return c.env.ASSETS.fetch(c.req.raw)
})

app.onError((err, c) => {
  console.error('[error]', err)
  const status = 500
  return c.json({ code: status, message: err?.message || '服务器内部错误' }, status)
})

/**
 * 统一 Cron 入口：wrangler.jsonc 里只配了一个 每 5 分钟一次的 Cron 触发器。
 * 同一分钟内按分钟对齐分派各任务（本站内置巡检 + 外部项目回调），
 * 其他项目不用各自再占账号的 Cron 配额。
 */
async function handleScheduled(event: any, env: any, ctx: any) {
  const now = event?.scheduledTime ? new Date(event.scheduledTime) : new Date()
  ctx.waitUntil(
    runDueJobs(env, now)
      .then((r) => {
        if (r.ran) console.log('[cron]', JSON.stringify({ at: r.at, due: r.due, ran: r.ran }))
      })
      .catch((e) => console.error('[cron] failed', e)),
  )
}

// 注意：不能直接写 fetch: app.fetch（会丢失 Hono 实例的 this 绑定），用箭头函数转发
export default {
  fetch: (request: Request, env: any, ctx: any) => app.fetch(request, env, ctx),
  scheduled: handleScheduled,
}
