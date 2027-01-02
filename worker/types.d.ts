/**
 * 只声明本项目用到的 Workers 运行时内置模块（未引入 @cloudflare/workers-types）。
 * wrangler 打包时会把 `cloudflare:sockets` 当作运行时内置模块处理。
 */
declare module 'cloudflare:sockets' {
  export interface SocketOptions {
    secureTransport?: 'off' | 'on' | 'starttls'
    allowHalfOpen?: boolean
  }
  export interface Socket {
    readable: ReadableStream<Uint8Array>
    writable: WritableStream<Uint8Array>
    closed: Promise<void>
    close(): Promise<void>
  }
  export function connect(address: string | { hostname: string; port: number }, options?: SocketOptions): Socket
}
