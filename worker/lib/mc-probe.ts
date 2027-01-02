/**
 * Minecraft Java 版 Server List Ping（SLP）直连探测。
 * 通过 TCP（cloudflare:sockets）直接与 MC 服务器握手读取 status JSON，数据来自服务器本身。
 * 仅供统一 Cron 的 mcprobe 任务使用（探测后把结果上报给外部监控）；任意失败返回 null。
 */

import { connect } from 'cloudflare:sockets'

export interface SlpResult {
  status: 'online' | 'offline'
  players_online: number
  max_players: number
  version: string
  motd: string
  players: string[]
  latency_ms: number
}

function encodeVarInt(value: number): Uint8Array {
  let v = value >>> 0
  const out: number[] = []
  do {
    let b = v & 0x7f
    v >>>= 7
    if (v) b |= 0x80
    out.push(b)
  } while (v)
  return new Uint8Array(out)
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0)
  const out = new Uint8Array(total)
  let off = 0
  for (const p of parts) {
    out.set(p, off)
    off += p.length
  }
  return out
}

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

function encodeString(text: string): Uint8Array {
  const bytes = textEncoder.encode(text)
  return concat([encodeVarInt(bytes.length), bytes])
}

function packet(id: number, payload: Uint8Array[]): Uint8Array {
  const body = concat([encodeVarInt(id), ...payload])
  return concat([encodeVarInt(body.length), body])
}

function readVarInt(buf: Uint8Array, pos: number): { value: number; next: number } | null {
  let result = 0
  let shift = 0
  for (let i = 0; i < 5; i++) {
    if (pos + i >= buf.length) return null
    const b = buf[pos + i]
    result |= (b & 0x7f) << shift
    if ((b & 0x80) === 0) return { value: result >>> 0, next: pos + i + 1 }
    shift += 7
  }
  return null
}

/** 把 MC 聊天组件（string 或 { text, extra }）压成纯文本 */
function flattenDescription(desc: unknown): string {
  if (typeof desc === 'string') return desc
  if (!desc || typeof desc !== 'object') return ''
  const node = desc as { text?: unknown; extra?: unknown }
  let out = typeof node.text === 'string' ? node.text : ''
  if (Array.isArray(node.extra)) {
    for (const child of node.extra) out += flattenDescription(child)
  }
  return out
}

function normalizeMotd(text: string): string {
  // 去掉 § 颜色/格式代码与连续空白，保留段落换行
  return text
    .replace(/§[0-9a-fk-or]/gi, '')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, idx, arr) => line || (idx > 0 && idx < arr.length - 1))
    .join('\n')
    .trim()
    .slice(0, 300)
}

/**
 * 直接连接 host:port 完成 SLP 握手并读取 status。
 * 超时、连接失败、协议异常一律返回 null（不抛错）。
 */
export async function probeMinecraftJava(host: string, port: number, timeoutMs = 5500): Promise<SlpResult | null> {
  if (!host || !Number.isFinite(port) || port <= 0 || port > 65535) return null

  let socket: ReturnType<typeof connect> | null = null
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('slp timeout')), timeoutMs)
  })

  try {
    socket = connect({ hostname: host, port })
    const handshake = packet(0, [
      encodeVarInt(-1), // 协议版本 -1：通用 status 查询约定
      encodeString(host),
      new Uint8Array([(port >> 8) & 0xff, port & 0xff]),
      encodeVarInt(1), // 下一步：status
    ])
    const statusRequest = packet(0, [])

    reader = socket.readable.getReader()
    const writer = socket.writable.getWriter()
    const started = Date.now()
    await Promise.race([writer.write(handshake), timeout])
    await Promise.race([writer.write(statusRequest), timeout])
    writer.releaseLock()

    let buf: Uint8Array = new Uint8Array(0)
    let packetData: Uint8Array | null = null
    let latency = 0

    const extract = (): Uint8Array | null => {
      const len = readVarInt(buf, 0)
      if (!len) return null
      if (buf.length < len.next + len.value) return null
      const body = buf.slice(len.next, len.next + len.value)
      buf = buf.slice(len.next + len.value)
      return body
    }

    while (!packetData) {
      const { value, done } = (await Promise.race([reader.read(), timeout])) as ReadableStreamReadResult<Uint8Array>
      if (value && value.length) {
        if (Date.now() - started > 0) latency = latency || Date.now() - started
        buf = buf.length ? concat([buf, value]) : new Uint8Array(value)
        packetData = extract()
      }
      if (done) break
    }
    if (!packetData) return null

    const id = readVarInt(packetData, 0)
    if (!id || id.value !== 0) return null
    const jsonLen = readVarInt(packetData, id.next)
    if (!jsonLen) return null
    const jsonText = textDecoder.decode(packetData.slice(jsonLen.next, jsonLen.next + jsonLen.value))
    const data = JSON.parse(jsonText) as {
      version?: { name?: string }
      players?: { online?: number; max?: number; sample?: { name?: string }[] }
      description?: unknown
    }

    const sample = Array.isArray(data.players?.sample) ? data.players!.sample! : []
    const players = sample
      .map((p) => String(p?.name || '').trim())
      .filter(Boolean)
      .slice(0, 60)

    return {
      status: 'online',
      players_online: Math.max(0, Number(data.players?.online) || 0),
      max_players: Math.max(0, Number(data.players?.max) || 0),
      version: String(data.version?.name || '').slice(0, 50),
      motd: normalizeMotd(flattenDescription(data.description)),
      players,
      latency_ms: Math.min(60000, Math.max(0, latency)),
    }
  } catch {
    return null
  } finally {
    if (timer) clearTimeout(timer)
    try {
      reader?.cancel()
    } catch {
      /* 已关闭 */
    }
    try {
      await socket?.close()
    } catch {
      /* 忽略关闭异常 */
    }
  }
}
