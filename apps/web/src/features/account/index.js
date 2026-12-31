import { base, apiOrigin } from '../../shared/paths.js'
import './style.css'
import { $, escapeText } from '../../shared/dom.js'
import { icon } from '../../shared/icons.js'
import { dialog, updateViewer } from '../badges/viewer.js'
import { renderContributions } from './contributions.js'

const button = $('#account')
const panel = $('#personal-stats')
const channel =
  typeof BroadcastChannel === 'function' ? new BroadcastChannel('badgequest-account') : null
let session, view, requests
// A Pages tab holds its opaque session only in memory. The temporary flow
// survives the GitHub redirect and is removed before requesting private data.
const flowKey = 'badgequest:oauth:' + base

async function api(path, signal, fields = {}) {
  const crossOriginPost = apiOrigin && path !== 'session'
  const response = await fetch(apiOrigin + '/api/auth/' + path, {
    method: path === 'session' ? 'GET' : 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'X-BadgeQuest': '1',
      ...(crossOriginPost ? { 'Content-Type': 'application/json' } : {}),
    },
    body: crossOriginPost ? JSON.stringify({ grant: session?.grant, ...fields }) : undefined,
    signal,
  })
  if (response.status === 401 && path !== 'exchange') location.reload()
  if (!response.ok) throw new Error('GitHub connection unavailable')
  return response.json()
}

function connect() {
  const signedIn = !!session?.login
  const setup = session?.canSetup
  const unavailable = !session?.install && !setup
  const message = new URLSearchParams(location.search).get('connect')
  const alert =
    message === 'setup-error'
      ? 'Registration failed. Check the app owner and try again.'
      : message === 'error'
        ? 'Sign-in was canceled or expired. You can try again.'
        : message === 'installed'
          ? 'Sign in to finish connecting your repositories.'
          : ''
  let body
  if (signedIn) {
    body = `<p>Signed in as <strong>@${escapeText(session.login)}</strong>. Private counts appear only on your own profile. Shared links show public data.</p>
   <a class="primary" href="${base}?user=${encodeURIComponent(session.login)}">View my profile</a>
   <a href="${escapeText(session.install)}" target="_blank" rel="noopener">Manage repository access ↗</a>
   <button id="logout">Sign out</button>`
  } else if (unavailable) {
    body = session
      ? '<p>This server needs a GitHub App before it can sign you in. See the GitHub sign-in section of the project README for setup.</p>'
      : '<p>Couldn’t connect your account. Reload the page and try signing in again.</p>'
  } else {
    body = `${alert ? `<p role="alert">${alert}</p>` : ''}
    <p>${setup ? 'One-time setup. Create a private BadgeQuest app on GitHub, then install it on the repositories you choose.' : 'Include work from private repositories you’ve granted BadgeQuest access to.'}</p>
    <ul><li>Read-only access to repository contents, pull requests and discussions.</li>
    <li>Counts stay in your session. Shared links stay public.${apiOrigin ? ' Reloading this page ends your session.' : ''}</li>
    <li>GitHub controls badge eligibility. Some progress is estimated.</li></ul>
    <button class="primary" id="connect-github">${icon('github')}${setup ? 'Set up on GitHub' : 'Continue with GitHub'}</button>
    ${setup ? '<small>This server saves the app’s client credentials outside the project.</small>' : `<a href="${escapeText(session.install)}">Choose repositories on GitHub ↗</a>`}`
  }
  dialog(
    signedIn ? 'Your GitHub account' : 'Sign in with GitHub',
    `<div class="account-dialog">${body}<div id="account-error" role="alert"></div></div>`,
  )
  if ($('#logout')) {
    $('#logout').onclick = () => submit('logout')
    if (apiOrigin)
      $('.account-dialog .primary').onclick = (event) => {
        event.preventDefault()
        $('#modal').close()
        showMyProfile()
      }
  }
  if ($('#connect-github')) $('#connect-github').onclick = () => submit('start')
}

async function submit(path) {
  const control = $('.account-dialog button')
  control.disabled = true
  try {
    const result = await api(path)
    if (path === 'logout') {
      channel?.postMessage('logout')
      location.reload()
    } else if (result.manifest) {
      const form = document.createElement('form')
      form.method = 'post'
      form.action = result.url
      form.hidden = true
      const field = document.createElement('input')
      field.type = 'hidden'
      field.name = 'manifest'
      field.value = JSON.stringify(result.manifest)
      form.append(field)
      document.body.append(form)
      form.submit()
    } else {
      if (result.flow) sessionStorage.setItem(flowKey, result.flow)
      location.assign(result.url)
    }
  } catch {
    control.disabled = false
    if ($('#account-error'))
      $('#account-error').textContent = 'Couldn’t connect to GitHub. Please try again.'
  }
}

export function showAccount(profile) {
  view = profile
  requests?.abort()
  panel.hidden = true
  panel.replaceChildren()
  if (!session?.login || session.login.toLowerCase() !== profile.login.toLowerCase()) return
  requests = new AbortController()
  const { signal } = requests
  let next
  const load = async (path) => {
    const result = await api(path, signal, { next })
    if (path === 'pairs') next = result.next
    if (result.login !== session.login || signal.aborted) throw new Error('Account changed')
    return result
  }
  renderContributions(panel, session.install, load, signal, (data) => {
    if (!signal.aborted && profile === view) updateViewer(profile, { authorized: data })
  })
}

function showMyProfile() {
  history.pushState(null, '', base + '?user=' + encodeURIComponent(session.login))
  window.dispatchEvent(new PopStateEvent('popstate'))
}

async function init() {
  const params = new URLSearchParams(location.search)
  const returning = apiOrigin && (params.has('code') || params.has('error'))
  try {
    if (returning) {
      history.replaceState(null, '', base)
      const flow = sessionStorage.getItem(flowKey)
      sessionStorage.removeItem(flowKey)
      if (!flow || !params.has('code')) throw new Error('Canceled')
      session = await api('exchange', undefined, {
        flow,
        code: params.get('code'),
        state: params.get('state'),
      })
      showMyProfile()
    } else session = await api('session')
    if (apiOrigin && !session.install) button.hidden = true
    if (session.login) {
      button.setAttribute('aria-label', 'GitHub account @' + session.login)
      button.innerHTML = icon('github') + '<span>@' + escapeText(session.login) + '</span>'
      setTimeout(() => location.reload(), (session.expiresIn + 1) * 1000)
      if (view && !returning) showAccount(view)
    }
  } catch {
    session = null
    if (returning) history.replaceState(null, '', base + '?connect=error')
  }
  button.onclick = connect
  if (new URLSearchParams(location.search).has('connect')) {
    connect()
    history.replaceState(null, '', base)
  }
}
if (channel) channel.onmessage = () => location.reload()
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload()
})
const initialized = init()
button.onclick = () => initialized.then(connect)
