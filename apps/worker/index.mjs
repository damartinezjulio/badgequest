import { auth } from './auth.mjs'
import { publicRoute } from './public.mjs'
import { setup } from './registration.mjs'

async function handle(request, env, ctx, url) {
  if (url.pathname === '/') return Response.json({ name: 'BadgeQuest API', site: env.BQ_PAGES })
  if (request.method === 'GET' && ['/setup', '/registered'].includes(url.pathname))
    return setup(request, env, url)
  if (url.pathname.startsWith('/api/auth/')) {
    const path = url.pathname.slice(10)
    if (
      request.method !== (path === 'session' ? 'GET' : 'POST') ||
      request.headers.get('X-BadgeQuest') !== '1' ||
      request.headers.get('origin') !== new URL(env.BQ_PAGES).origin
    )
      return new Response(null, { status: 403 })
    return auth(request, env, path)
  }
  if (request.method !== 'GET') return new Response(null, { status: 405 })
  let cache
  try {
    cache = globalThis.caches?.default
  } catch {
    /* Cache API is optional on hosted workers. */
  }
  const cacheKey = new URL(url.pathname, env.BQ_ORIGIN)
  if (url.pathname === '/api/profile' && url.searchParams.has('user'))
    cacheKey.searchParams.set('user', url.searchParams.get('user'))
  const cached = await cache?.match(cacheKey.href).catch(() => null)
  if (cached) return cached
  const response = await publicRoute(url)
  if (cache && response.ok)
    ctx.waitUntil(cache.put(cacheKey.href, response.clone()).catch(() => {}))
  return response
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    let result
    try {
      result =
        request.method === 'OPTIONS'
          ? new Response(null, { status: 204 })
          : await handle(request, env, ctx, url)
    } catch (e) {
      result =
        e.message === '404'
          ? Response.json({ error: 'No public profile found.' }, { status: 404 })
          : Response.json(
              { error: 'GitHub could not confirm this data. Please try again shortly.' },
              { status: 503 },
            )
    }
    const response = new Response(result.body, result)
    const headers = response.headers
    headers.set('X-Content-Type-Options', 'nosniff')
    headers.set('Referrer-Policy', 'no-referrer')
    if (url.pathname.startsWith('/api/auth/') || !response.ok)
      headers.set('Cache-Control', 'private,no-store')
    headers.set('Access-Control-Allow-Origin', new URL(env.BQ_PAGES).origin)
    headers.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'Content-Type,X-BadgeQuest')
    return response
  },
}
