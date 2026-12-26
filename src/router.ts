import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from './stores/auth'

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: () => import('./views/Home.vue') },
  { path: '/project/:slug', name: 'project', component: () => import('./views/ProjectDetail.vue') },
  { path: '/updates', name: 'updates', component: () => import('./views/Updates.vue') },
  { path: '/about', name: 'about', component: () => import('./views/About.vue') },
  { path: '/login', name: 'login', component: () => import('./views/Login.vue') },
  {
    path: '/admin',
    component: () => import('./views/admin/AdminLayout.vue'),
    meta: { requiresAuth: true, admin: true },
    children: [
      { path: '', name: 'admin-dashboard', component: () => import('./views/admin/Dashboard.vue') },
      { path: 'projects', name: 'admin-projects', component: () => import('./views/admin/Projects.vue') },
      { path: 'projects/new', name: 'admin-project-new', component: () => import('./views/admin/ProjectEdit.vue') },
      { path: 'projects/:id/edit', name: 'admin-project-edit', component: () => import('./views/admin/ProjectEdit.vue') },
      { path: 'changelogs', name: 'admin-changelogs', component: () => import('./views/admin/Changelogs.vue') },
      { path: 'assets', name: 'admin-assets', component: () => import('./views/admin/Assets.vue') },
      { path: 'health', name: 'admin-health', component: () => import('./views/admin/Health.vue') },
      { path: 'cron', name: 'admin-cron', component: () => import('./views/admin/Cron.vue') },
      { path: 'logs', name: 'admin-logs', component: () => import('./views/admin/Logs.vue') },
      { path: 'github', name: 'admin-github', component: () => import('./views/admin/GithubManage.vue') },
      { path: 'cloudflare', name: 'admin-cf', component: () => import('./views/admin/CloudflareManage.vue') },
      { path: 'ai', name: 'admin-ai', component: () => import('./views/admin/AiMcp.vue') },
      { path: 'settings', name: 'admin-settings', component: () => import('./views/admin/Settings.vue') },
    ],
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('./views/NotFound.vue') },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 80, behavior: 'smooth' }
    return { top: 0 }
  },
})

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth) return true
  const auth = useAuthStore()
  const user = await auth.fetchMe()
  if (!user) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  return true
})

export default router
