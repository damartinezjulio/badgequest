import { keys } from './registration.mjs'
import { seal, open } from './seal.mjs'
import counts from '../api/features/counts.graphql?raw'
import pairs from '../api/features/pairs.graphql?raw'
const json = Response.json.bind(Response)
const denied = () => json({ error: 'Please sign in again.' }, { status: 401 })
const toUrl = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
const install = (app) => 'https://github.com/apps/' + app.slug + '/installations/new'
const ghHeaders = (token) => ({
  'User-Agent': 'BadgeQuest',
  Authorization: 'Bearer ' + token,
  'Content-Type': 'application/json',
})

async function start(env, app) {
  const state = crypto.randomUUID()
  const verifier = toUrl(crypto.getRandomValues(new Uint8Array(32)))
  const challenge = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  const query = new URLSearchParams({
    state,
    client_id: app.id,
    redirect_uri: env.BQ_PAGES,
    code_challenge: toUrl(new Uint8Array(challenge)),
    code_challenge_method: 'S256',
  })
  return json({
    url: 'https://github.com/login/oauth/authorize?' + query,
    flow: await seal(env, 'flow', { state, verifier, until: Date.now() + 600000 }),
  })
}

async function exchange(env, app, { flow, code, state }) {
  const check = await open(env, 'flow', flow)
  if (!code || !state || state !== check.state || Date.now() >= check.until) return denied()
  const result = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'User-Agent': 'BadgeQuest' },
    redirect: 'error',
    body: new URLSearchParams({
      client_id: app.id,
      client_secret: app.secret,
      code,
      code_verifier: check.verifier,
      redirect_uri: env.BQ_PAGES,
    }),
  })
  if (!result.ok) return denied()
  const { access_token: token, expires_in } = await result.json()
  if (!token) return denied()
  const user = await fetch('https://api.github.com/user', {
    headers: ghHeaders(token),
    redirect: 'error',
  })
  if (!user.ok) return denied()
  const { login } = await user.json()
  if (!login || !/^[a-zA-Z0-9-]{1,39}$/.test(login)) return denied()
  const expiresIn = Math.min(expires_in || 3600, 3600)
  const grant = await seal(env, 'viewer', { token, login, until: Date.now() + expiresIn * 1000 })
  return json({ grant, login, expiresIn, install: install(app) })
}

function inspect(pr, id) {
  let incomplete = pr.commits.totalCount > pr.commits.nodes.length
  const commits = pr.commits.nodes.map((n) => n.commit)
  if (pr.mergeCommit) commits.push(pr.mergeCommit)
  for (const { authors } of commits) {
    const users = new Set(authors.nodes.map((n) => n.user?.id).filter(Boolean))
    if (users.has(id) && users.size > 1) return { count: 1, incomplete: 0 }
    incomplete ||=
      authors.totalCount > authors.nodes.length ||
      (authors.totalCount > 1 && authors.nodes.some((n) => !n.user))
  }
  return { count: 0, incomplete: Number(incomplete) }
}

async function query(env, account, scan, continuation) {
  const { login, token } = account
  const previous =
    scan && continuation
      ? await open(env, 'scan', continuation)
      : { count: 0, incomplete: 0, checked: 0, private: 0, cursor: null }
  if (previous.login && previous.login !== login) return denied()
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: ghHeaders(token),
    redirect: 'error',
    body: JSON.stringify({
      query: scan ? pairs : counts,
      variables: scan ? { cursor: previous.cursor } : {},
    }),
  })
  if (r.status === 401) return denied()
  if (!r.ok) throw new Error('GitHub unavailable')
  const { data, errors } = await r.json()
  if (errors?.length || data.viewer.login !== login) throw new Error('Unconfirmed results')
  const viewer = data.viewer
  const page = viewer.merged
  if (!scan)
    return json({
      login,
      merges: page.totalCount,
      answers: viewer.answers.totalCount,
      privateRepos: viewer.privateRepos.totalCount,
      year: viewer.contributionsCollection.contributionCalendar.totalContributions,
    })
  if (previous.total != null && page.totalCount !== previous.total)
    return json({ error: 'PR list changed. Restart the scan.' }, { status: 409 })
  const { count, checked, incomplete, private: privateCount } = previous
  const progress = {
    login,
    count,
    checked,
    incomplete,
    private: privateCount,
    total: page.totalCount,
    done: !page.pageInfo.hasNextPage,
  }
  for (const pr of page.nodes) {
    const match = inspect(pr, viewer.id)
    progress.count += match.count
    progress.incomplete += match.incomplete
    progress.private += Number(pr.repository.isPrivate)
    progress.checked++
  }
  if (!progress.done) {
    const cursor = page.pageInfo.endCursor
    if (!cursor || cursor === previous.cursor) throw new Error('Missing cursor')
    progress.next = await seal(env, 'scan', { ...progress, cursor })
  }
  return json(progress)
}

export async function auth(request, env, path) {
  const app = await keys(env)
  if (path === 'session')
    return json({ login: null, install: app ? install(app) : null, canSetup: false })
  if (!app) return json({ error: 'Awaiting GitHub App registration.' }, { status: 503 })
  if (path === 'start') return start(env, app)
  const body = await request.json()
  if (path === 'exchange') return exchange(env, app, body)
  if (!body.grant) return denied()
  const account = await open(env, 'viewer', body.grant)
  if (Date.now() >= account.until) return denied()
  if (path === 'logout') {
    const revoked = await fetch('https://api.github.com/applications/' + app.id + '/token', {
      method: 'DELETE',
      headers: {
        'User-Agent': 'BadgeQuest',
        Authorization: 'Basic ' + btoa(app.id + ':' + app.secret),
        'Content-Type': 'application/json',
      },
      redirect: 'error',
      body: JSON.stringify({ access_token: account.token }),
    })
    if (![204, 404].includes(revoked.status)) throw new Error('Sign-out unavailable')
    return json({ ok: true })
  }
  if (path === 'counts' || path === 'pairs') return query(env, account, path === 'pairs', body.next)
  return new Response(null, { status: 404 })
}
