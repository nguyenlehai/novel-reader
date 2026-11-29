import { base64UrlEncode, utf8 } from '../../src/lib/crypto.ts'

export const GOOGLE_KID = 'test-google-kid'

type GoogleKeys = {
    privateKey: CryptoKey
    publicJwk: JsonWebKey
}

const ALGORITHM = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }

async function generateKeys(): Promise<GoogleKeys> {
    const pair = await crypto.subtle.generateKey(ALGORITHM, true, ['sign', 'verify']) as CryptoKeyPair
    const exported = await crypto.subtle.exportKey('jwk', pair.publicKey) as JsonWebKey
    return { privateKey: pair.privateKey, publicJwk: { ...exported, kid: GOOGLE_KID, alg: 'RS256', use: 'sig' } as JsonWebKey }
}

const keysPromise = generateKeys()
const otherKeysPromise = generateKeys()

export async function googlePublicKeys(): Promise<readonly JsonWebKey[]> {
    return [(await keysPromise).publicJwk]
}

function segment(value: unknown): string {
    return base64UrlEncode(utf8(JSON.stringify(value)))
}

/** Signs a Google-style RS256 ID token; `foreignKey` signs with a key Google never published. */
export async function signGoogleToken(
    claims: Record<string, unknown>,
    options: { kid?: string, foreignKey?: boolean } = {},
): Promise<string> {
    const keys = options.foreignKey ? await otherKeysPromise : await keysPromise
    const input = `${segment({ alg: 'RS256', kid: options.kid ?? GOOGLE_KID, typ: 'JWT' })}.${segment(claims)}`
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, utf8(input))
    return `${input}.${base64UrlEncode(new Uint8Array(signature))}`
}
