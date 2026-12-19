export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(options.headers as Record<string, string>) }
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }
  let res: Response
  try {
    res = await fetch(path, {
      credentials: 'same-origin',
      ...options,
      headers,
    })
  } catch {
    throw new ApiError('网络异常，请检查连接', 0)
  }
  let json: any = null
  try {
    json = await res.json()
  } catch {
    json = null
  }
  if (!res.ok || (json && typeof json.code === 'number' && json.code !== 0)) {
    throw new ApiError(json?.message || `请求失败 (${res.status})`, res.status)
  }
  return (json?.data ?? json) as T
}

export function uploadImage(file: File): Promise<{ key: string; url: string }> {
  const form = new FormData()
  form.append('file', file)
  return api('/api/admin/upload', { method: 'POST', body: form })
}
