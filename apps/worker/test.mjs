import test from 'node:test'
import assert from 'node:assert/strict'
import worker from './dist/server/index.js'
import { artURL, hasCredit } from './public.mjs'

const env = {
  BQ_ORIGIN: 'https://api.example',
  BQ_PAGES: 'https://demo.github.io/badgequest/',
  BQ_ENCRYPTION_KEY: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'),
  GITHUB_APP_CLIENT_ID: 'client',
  GITHUB_APP_CLIENT_SECRET: 'server-secret',
  GITHUB_APP_SLUG: 'demo-app',
}
const origin = new URL(env.BQ_PAGES).origin
const call = (path, data, from = origin) =>
  worker.fetch(
    new Request(env.BQ_ORIGIN + '/api/auth/' + path, {
      method: data ? 'POST' : 'GET',
      headers: { Origin: from, 'X-BadgeQuest': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
    env,
    {},
  )

test('public artwork and co-author matching use GitHub identifiers', () => {
  assert.equal(artURL('1234'), 'https://avatars.githubusercontent.com/u/1234?s=160')
  assert.equal(artURL('no-such-badge'), undefined)
  assert.ok(
    hasCredit('demo', {
      commit: { message: 'Co-authored-by: Demo <123+demo@users.noreply.github.com>' },
    }),
  )
})
test('Pages preflight allows the configured origin and private calls require a session', async () => {
  const res = await worker.fetch(
    new Request(env.BQ_ORIGIN + '/api/auth/counts', { method: 'OPTIONS' }),
    env,
    {},
  )
  assert.equal(res.status, 204)
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin)
  assert.equal((await call('start', {}, 'https://other.example')).status, 403)
  assert.equal((await call('counts', {})).status, 401)
  const info = await call('session')
  assert.match(info.headers.get('cache-control'), /no-store/)
  assert.equal((await info.json()).install, 'https://github.com/apps/demo-app/installations/new')
})
test('Pages sign-in uses PKCE, keeps the GitHub token private and binds data to the viewer', async (t) => {
  const { url, flow } = await (await call('start', {})).json()
  const params = new URL(url).searchParams
  const state = params.get('state')
  assert.equal(params.get('redirect_uri'), env.BQ_PAGES)
  assert.equal(params.get('code_challenge_method'), 'S256')
  assert.equal((await call('exchange', { state: 'wrong', flow, code: 'sample' })).status, 401)
  let viewer = 'demo'
  let revoked = false
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('/access_token')) {
      const proof = init.body.get('code_verifier')
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof))
      assert.equal(Buffer.from(digest).toString('base64url'), params.get('code_challenge'))
      assert.equal(init.body.get('client_secret'), env.GITHUB_APP_CLIENT_SECRET)
      return Response.json({ access_token: 'test-grant', expires_in: 7200 })
    }
    if (url.endsWith('/client/token')) {
      assert.equal(init.method, 'DELETE')
      revoked = true
      return new Response(null, { status: 204 })
    }
    assert.equal(init.headers.Authorization, 'Bearer test-grant')
    if (url.endsWith('/user')) return Response.json({ login: viewer })
    assert.ok(url.endsWith('/graphql'))
    if (revoked) return new Response(null, { status: 401 })
    const { query, variables } = JSON.parse(init.body)
    if (query.includes('PairPage')) {
      const first = !variables.cursor
      const commit = {
        authors: { totalCount: 2, nodes: [{ user: { id: 1 } }, { user: { id: 2 } }] },
      }
      const node = {
        repository: { isPrivate: first },
        mergeCommit: first ? commit : null,
        commits: { totalCount: 0, nodes: [] },
      }
      return Response.json({
        data: {
          viewer: {
            login: viewer,
            id: 1,
            merged: {
              nodes: [node],
              totalCount: 2,
              pageInfo: { hasNextPage: first, endCursor: 'page-2' },
            },
          },
        },
      })
    }
    return Response.json({
      data: {
        viewer: {
          login: viewer,
          merged: { totalCount: 86 },
          answers: { totalCount: 1 },
          privateRepos: { totalCount: 4 },
          contributionsCollection: { contributionCalendar: { totalContributions: 180 } },
        },
      },
    })
  })
  const result = await (await call('exchange', { state, flow, code: 'sample' })).json()
  assert.equal(result.expiresIn, 3600)
  assert.doesNotMatch(JSON.stringify(result), /test-grant|server-secret/)
  const { grant } = result
  assert.deepEqual(await (await call('counts', { grant })).json(), {
    merges: 86,
    answers: 1,
    privateRepos: 4,
    year: 180,
    login: 'demo',
  })
  const page = await (await call('pairs', { grant })).json()
  assert.equal(page.done, false)
  const end = await (await call('pairs', { grant, next: page.next })).json()
  assert.deepEqual(end, {
    count: 1,
    checked: 2,
    private: 1,
    incomplete: 0,
    done: true,
    total: 2,
    login: 'demo',
  })
  viewer = 'other'
  assert.equal((await call('counts', { grant })).status, 503)
  assert.equal((await call('logout', { grant })).status, 200)
  assert.equal((await call('counts', { grant })).status, 401)
})
