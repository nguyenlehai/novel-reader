const encoder = new TextEncoder()
const decoder = new TextDecoder()
const BASE64URL = /^[\w-]*$/

export function utf8(value: string): Uint8Array {
    return encoder.encode(value)
}

export function utf8Decode(bytes: Uint8Array): string {
    return decoder.decode(bytes)
}

export function byteLength(value: string): number {
    return encoder.encode(value).byteLength
}

export function base64UrlEncode(bytes: Uint8Array): string {
    const binary = Array.from(bytes, byte => String.fromCharCode(byte)).join('')
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export function base64UrlDecode(value: string): Uint8Array {
    if (!BASE64URL.test(value)) {
        throw new Error('Invalid base64url value')
    }
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
    return Uint8Array.from(atob(padded), character => character.charCodeAt(0))
}

export function toHex(input: ArrayBuffer | Uint8Array): string {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function sha256Hex(value: string): Promise<string> {
    return toHex(await crypto.subtle.digest('SHA-256', utf8(value)))
}

export async function hmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
    return crypto.subtle.importKey('raw', utf8(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage])
}

export async function hmacSha256(secret: string, message: string): Promise<Uint8Array> {
    const key = await hmacKey(secret, 'sign')
    return new Uint8Array(await crypto.subtle.sign('HMAC', key, utf8(message)))
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
    return toHex(await hmacSha256(secret, message))
}

/** Constant-time comparison for equal-length strings (hex digests, signatures). */
export function timingSafeEqual(left: string, right: string): boolean {
    const a = utf8(left)
    const b = utf8(right)
    if (a.byteLength !== b.byteLength) {
        return false
    }
    const difference = a.reduce((total, byte, index) => total | (byte ^ (b[index] ?? 0)), 0)
    return difference === 0
}

export function randomToken(bytes = 32): string {
    return base64UrlEncode(crypto.getRandomValues(new Uint8Array(bytes)))
}

export function randomId(): string {
    return crypto.randomUUID()
}
