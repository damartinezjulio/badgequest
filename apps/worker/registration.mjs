import { open, seal } from './seal.mjs'
const permissions = { contents: 'read', pull_requests: 'read', discussions: 'read' }
const keyName = 'badgequest/github-app-v1'
export async function keys(env) {
  if (env.GITHUB_APP_CLIENT_ID && env.GITHUB_APP_CLIENT_SECRET && env.GITHUB_APP_SLUG)
    return {
      id: env.GITHUB_APP_CLIENT_ID,
      secret: env.GITHUB_APP_CLIENT_SECRET,
      slug: env.GITHUB_APP_SLUG,
    }
  const saved = await env.BUCKET.get(keyName)
  return saved ? open(env, 'app', await saved.text()) : null
}

export async function setup(req, env, url) {
  if (!env.BQ_OWNER_ID || (await keys(env)))
    return new Response('Setup unavailable.', { status: 404 })
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy':
      "default-src 'none'; form-action https://github.com; frame-ancestors 'none'; base-uri 'none'",
  })
  if (url.pathname === '/setup') {
    const state = crypto.randomUUID()
    const manifest = {
      name: 'BadgeQuest-' + crypto.randomUUID().slice(0, 8),
      url: env.BQ_PAGES,
      redirect_url: env.BQ_ORIGIN + '/registered',
      callback_urls: [env.BQ_PAGES],
      setup_url: env.BQ_PAGES + '?connect=installed',
      public: true,
      hook_attributes: { url: env.BQ_ORIGIN + '/', active: false },
      default_events: [],
      default_permissions: permissions,
      request_oauth_on_install: false,
    }
    headers.set('Content-Type', 'text/html; charset=utf-8')
    headers.set(
      'Set-Cookie',
      '__Host-bq-registration=' + state + '; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=600',
    )
    return new Response(
      `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>BadgeQuest setup</title>
    <h1>Connect BadgeQuest to GitHub</h1><p>For the site owner only. Register a public GitHub App so visitors can choose their own repositories. GitHub will ask for read-only access to contents, pull requests, discussions and metadata.</p>
    <form action="https://github.com/settings/apps/new?state=${state}" method="post">
    <input type="hidden" name="manifest" value='${JSON.stringify(manifest).replaceAll("'", '&#39;')}'><button>Register on GitHub</button></form>`,
      { headers },
    )
  }
  const state = url.searchParams.get('state')
  const code = url.searchParams.get('code')
  if (
    !state ||
    !req.headers
      .get('cookie')
      ?.split(/; */)
      .includes('__Host-bq-registration=' + state) ||
    !code ||
    !/^[a-zA-Z0-9_-]{8,256}$/.test(code)
  )
    return new Response('Restart setup.', { status: 400 })
  const res = await fetch('https://api.github.com/app-manifests/' + code + '/conversions', {
    method: 'POST',
    headers: { 'User-Agent': 'BadgeQuest', Accept: 'application/vnd.github+json' },
    redirect: 'error',
  })
  if (!res.ok) throw new Error('Registration failed')
  const app = await res.json()
  const allowed = { ...permissions, metadata: 'read' }
  if (
    String(app.owner?.id) !== env.BQ_OWNER_ID ||
    !app.client_id ||
    !app.client_secret ||
    !app.slug ||
    !/^[a-z0-9-]+$/.test(app.slug) ||
    !Object.keys(permissions).every((k) => app.permissions[k] === 'read') ||
    Object.entries(app.permissions).some(([k, v]) => allowed[k] !== v)
  )
    return new Response(
      'The app must belong to the configured owner and use read-only permissions.',
      { status: 403 },
    )
  const saved = await seal(env, 'app', {
    id: app.client_id,
    secret: app.client_secret,
    slug: app.slug,
  })
  if (!(await env.BUCKET.put(keyName, saved, { onlyIf: { etagDoesNotMatch: '*' } })))
    return new Response('Already configured.', { status: 409 })
  headers.set(
    'Set-Cookie',
    '__Host-bq-registration=; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=0',
  )
  headers.set('Location', 'https://github.com/apps/' + app.slug + '/installations/new')
  return new Response(null, { status: 303, headers })
}
