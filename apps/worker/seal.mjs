// Only the server can open session envelopes. Separate purposes with GCM additional data.
const encoder = new TextEncoder()
const from64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const to64 = (bytes) => btoa(String.fromCharCode(...bytes))
const key = (env) =>
  crypto.subtle.importKey('raw', from64(env.BQ_ENCRYPTION_KEY), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ])
export async function seal(env, purpose, record) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const params = { name: 'AES-GCM', iv, additionalData: encoder.encode(purpose) }
  const body = await crypto.subtle.encrypt(
    params,
    await key(env),
    encoder.encode(JSON.stringify(record)),
  )
  return to64([...iv, ...new Uint8Array(body)])
}
export async function open(env, purpose, message) {
  const bytes = from64(message)
  const params = {
    name: 'AES-GCM',
    iv: bytes.slice(0, 12),
    additionalData: encoder.encode(purpose),
  }
  const body = await crypto.subtle.decrypt(params, await key(env), bytes.slice(12))
  return JSON.parse(new TextDecoder().decode(body))
}
