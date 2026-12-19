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

export default app
