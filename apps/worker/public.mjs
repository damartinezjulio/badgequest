// Only send unauthenticated requests to fixed GitHub hosts from public routes.
const github = 'https://github.com'
const api = 'https://api.github.com'
const badge = /^([a-z0-9-]+?)-(default|bronze|silver|gold)(?:--[a-z-]+)?-[a-f0-9]{12}\.png$/
const extra = {
  'proxima-pioneer': 'proxima-pioneer-default-51cd4e4969d5.png',
  'proxima-staffshipper': 'proxima-staffshipper-default-84f658288021.png',
  'proxima-staffuser': 'proxima-staffuser-default-02bf6163ea31.png',
  'finishing-touch': 'finishing-touch-default-764b3a996d62.png',
}
const standard = new Set([
  'pull-shark',
  'pair-extraordinaire',
  'quickdraw',
  'yolo',
  'starstruck',
  'public-sponsor',
  'galaxy-brain',
  'arctic-code-vault-contributor',
  'mars-2020-contributor',
  'heart-on-your-sleeve',
  'open-sourcerer',
])

export function artURL(id) {
  if (/^\d{1,12}$/.test(id)) return 'https://avatars.githubusercontent.com/u/' + id + '?s=160'
  if (badge.test(id)) return 'https://github.githubassets.com/assets/' + id
  if (standard.has(id) || Object.hasOwn(extra, id))
    return (
      'https://raw.githubusercontent.com/Schweinepriester/github-profile-achievements/main/images/' +
      (extra[id] || id + '-default.png')
    )
}

async function read(url) {
  const r = await fetch(url, {
    headers: { 'user-agent': 'BadgeQuest/1.0 (public achievement viewer)' },
    redirect: 'manual',
    signal: AbortSignal.timeout(9500),
  })
  if (!r.ok) throw new Error(String(r.status))
  return r
}
async function search(kind, q, per_page = 1) {
  const params = new URLSearchParams({ q, per_page })
  if (kind === 'repositories') params.set('sort', 'stars')
  return (await read(api + '/search/' + kind + '?' + params)).json()
}

// Use the platform's streaming HTML parser. Only read the expected profile fields.
async function parse(response, rules) {
  const parser = new HTMLRewriter()
  for (const [selector, handler] of Object.entries(rules))
    for (const rule of selector.split(', ')) parser.on(rule, handler)
  await parser.transform(response).arrayBuffer()
}
const collect = (append) => ({
  text(chunk) {
    append(chunk.text)
  },
})
export async function profile(user) {
  const data = {
    login: '',
    name: '',
    avatar: null,
    badges: {},
    checked: Math.floor(Date.now() / 1000),
  }
  await parse(await read(github + '/' + user + '?tab=achievements'), {
    '.p-nickname': collect((t) => (data.login += t)),
    '.p-name': collect((t) => (data.name += t)),
    'img.avatar-user': {
      element(el) {
        data.avatar ??=
          el
            .getAttribute('src')
            ?.match(/^https:\/\/avatars\.githubusercontent\.com\/u\/(\d+)/)?.[1] || null
      },
    },
    '.achievement-card img, img[alt^="Achievement:"]': {
      element(el) {
        const art = el.getAttribute('src')?.split('/').pop()
        const match = badge.exec(art)
        if (match)
          data.badges[match[1]] = {
            level: match[2],
            art,
            name: el.getAttribute('alt')?.replace(/^Achievement:\s*/, '') || match[1],
          }
      },
    },
  })
  data.login = data.login.trim()
  data.name = data.name.trim().replaceAll('&amp;', '&').replaceAll('&#39;', "'")
  if (data.login.toLowerCase() !== user) throw new Error('Profile unavailable')
  return data
}
async function stars(user) {
  const result = await search('repositories', 'user:' + user + ' fork:false')
  const repo = result.items[0]
  return result.incomplete_results
    ? null
    : { count: repo?.stargazers_count || 0, repo: repo?.name || null }
}
async function merges(user) {
  const result = await search('issues', 'author:' + user + ' is:pr is:merged is:public')
  return result.incomplete_results ? null : { count: result.total_count }
}
const limit = 12
async function answers(user) {
  let raw = ''
  const params = new URLSearchParams({ type: 'discussions', q: 'is:answered commenter:' + user })
  await parse(await read(github + '/search?' + params), {
    'script[data-target="react-app.embeddedData"]': collect((t) => (raw += t)),
  })
  const { payload } = JSON.parse(raw)
  const data = payload.blackbirdSearchRoute || payload
  if (data.type !== 'discussions' || data.errors?.length || data.warnings?.length)
    throw new Error('Unavailable')
  const paths = data.results
    .map((d) => d.url)
    .filter((p) => /^\/[\w.-]+\/[\w.-]+\/discussions\/\d+$/.test(p))
    .slice(0, limit)
  return verify(paths, data.result_count > paths.length, async (path) => {
    let who
    await parse(await read(github + path), {
      '.timeline-chosen-answer a.author': {
        element(el) {
          who ??= el.getAttribute('href')
        },
      },
    })
    if (!who) throw new Error('Missing answer')
    return who.toLowerCase() === '/' + user ? [path] : []
  })
}
export function hasCredit(user, item) {
  const emails = Array.from(
    item.commit.message.matchAll(/^Co-authored-by:\s*[^<>\n]+<([^<>\s]+@[^<>\s]+)>\s*$/gim),
    (m) => m[1].toLowerCase(),
  )
  if (item.author?.login?.toLowerCase() === user)
    return emails.some((e) => e !== item.commit.author.email.toLowerCase())
  return emails.some((e) => e.replace(/^\d+\+/, '') === user + '@users.noreply.github.com')
}
async function pairs(user) {
  const matches = new Set()
  let partial = false
  for (const query of [
    'author:' + user + ' "Co-authored-by"',
    '"Co-authored-by" "' + user + '@users.noreply.github.com"',
  ]) {
    const result = await search('commits', query, limit)
    partial ||= result.incomplete_results || result.total_count > result.items.length
    for (const item of result.items) {
      const repo = item.repository.full_name
      if (
        /^[\w.-]+\/[\w.-]+$/.test(repo) &&
        /^[a-f0-9]{40}$/.test(item.sha) &&
        hasCredit(user, item)
      )
        matches.add(repo + '/commits/' + item.sha)
    }
  }
  return verify([...matches].slice(0, limit), partial || matches.size > limit, async (path) => {
    const repo = path.split('/commits/')[0]
    const rows = await (await read(api + '/repos/' + path + '/pulls')).json()
    return rows
      .filter((r) => r.merged_at && r.base.repo?.full_name === repo && Number.isInteger(r.number))
      .map((r) => '/' + repo + '/pull/' + r.number)
  })
}
async function verify(paths, partial, check) {
  const results = await Promise.allSettled(paths.map(check))
  const good = results.filter((r) => r.status === 'fulfilled')
  if (paths.length && !good.length) throw new Error('No results')
  const links = [...new Set(good.flatMap((r) => r.value))]
  return { links, count: links.length, partial: partial || good.length < paths.length }
}
export async function publicRoute(url) {
  const path = url.pathname
  if (path.startsWith('/art/')) {
    const src = artURL(path.slice(5))
    if (!src) return new Response(null, { status: 404 })
    const r = await read(src)
    const type = r.headers.get('content-type')?.split(';')[0]
    if (!/^image\/(jpeg|webp|gif|png)$/.test(type)) throw new Error('Unsupported art')
    return new Response(r.body, {
      headers: { 'Content-Type': type, 'Cache-Control': 'public,max-age=86400' },
    })
  }
  const params = path.match(
    /^\/api\/(progress|activity)\/([^/]+)(?:\/(pair-extraordinaire|galaxy-brain))?$/,
  )
  const lookup = path === '/api/profile'
  if (!lookup && !params) return Response.json({ error: 'Not found' }, { status: 404 })
  const user = (lookup ? (url.searchParams.get('user') ?? 'damartinezjulio') : params[2])
    .trim()
    .replace(/^@/, '')
    .toLowerCase()
  if (!/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/.test(user) || user.includes('--'))
    return Response.json({ error: 'Enter a GitHub username.' }, { status: 400 })
  let result
  if (lookup) result = await profile(user)
  else if (params[1] === 'progress') {
    const metrics = await Promise.all([
      stars(user).catch(() => null),
      merges(user).catch(() => null),
    ])
    result = { stars: metrics[0], merges: metrics[1] }
  } else if (params[3]) result = await (params[3] === 'galaxy-brain' ? answers : pairs)(user)
  else return new Response(null, { status: 404 })
  return Response.json(result, {
    headers: { 'Cache-Control': 'public,max-age=' + (lookup ? 300 : 900) },
  })
}
