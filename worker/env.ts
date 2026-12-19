export interface Env {
  DB: any
  BUCKET: any
  KV: any
  ASSETS: { fetch: (req: Request) => Promise<Response> }

  CF_API_TOKEN: string
  CF_ACCOUNT_ID: string

  GITHUB_TOKEN: string
  GITHUB_LOGIN: string

  ADMIN_PASSWORD?: string
  JWT_SECRET?: string

  // IMU 通行证（OAuth2 / OIDC），未配置时仅支持密码登录
  IMU_CLIENT_ID?: string
  IMU_CLIENT_SECRET?: string
  IMU_AUTH_URL?: string
  IMU_TOKEN_URL?: string
  IMU_USERINFO_URL?: string
  IMU_SCOPE?: string
  IMU_REDIRECT_URI?: string
  ADMIN_EMAILS?: string

  SITE_URL?: string
}

export type AppEnv = { Bindings: Env; Variables: { user: SessionUser } }

export interface SessionUser {
  sub: string
  name: string
  email?: string
  avatar?: string
  provider: 'password' | 'imu'
}
