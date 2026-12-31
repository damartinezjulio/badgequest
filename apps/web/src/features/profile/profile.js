import { apiOrigin, fallbackArt } from '../../shared/paths.js'
import { showAccount } from '../account/index.js'
import { $, escapeText } from '../../shared/dom.js'
import { icon } from '../../shared/icons.js'
import { move, reveal } from '../../shared/motion.js'
import { gh } from '../badges/catalog.js'
import { showGrid } from '../badges/grid.js'
import { dialog, updateViewer } from '../badges/viewer.js'
let profile,
  revision = 0,
  toastTimer
function presentProfile() {
  reveal($('#profile'))
  document.querySelectorAll('.meter .filled').forEach((segment, i) => {
    move(
      segment,
      [
        { opacity: 0.1, transform: 'scaleX(0)' },
        { opacity: 1, transform: 'scaleX(1)' },
      ],
      260,
      90 + i * 55,
    )
  })
  document.querySelectorAll('.card').forEach((card, i) => reveal(card, 16, 45 + i * 24))
}
function render() {
  const total = showGrid(profile)
  updateViewer(profile)
  showAccount(profile)
  const { name, login, avatar, badges } = profile
  const n = Object.keys(badges).length
  $('#profile').innerHTML = `<div class="identity">
    <img src="${avatar ? apiOrigin + '/art/' + avatar : fallbackArt}" alt="">
    <div><a href="${gh + login}" target="_blank" rel="noopener">${escapeText(name || login)} ${icon('up')}</a><span>@${login}</span></div></div>
    <div class="stats"><div class="row"><span><b>${n} of ${total}</b> unlocked</span><em>${Math.round((n / total) * 100)}%</em></div>
    <div class="meter" aria-hidden="true">${Array.from({ length: total }, (_, i) => (i < n ? '<i class="filled"></i>' : '<i></i>')).join('')}</div></div>
    <button id="share" aria-label="Share profile">${icon('share')} Share<span> profile</span></button>`
  $('#share').onclick = share
}
async function share() {
  const link = new URL(location.pathname, location.origin)
  link.searchParams.set('user', profile.login)
  try {
    await navigator.clipboard.writeText(link.href)
    $('#toast').textContent = 'Profile link copied'
    move(
      $('#share svg'),
      [
        { transform: 'scale(.6)' },
        { transform: 'scale(1.35)', offset: 0.45 },
        { transform: 'none' },
      ],
      320,
    )
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => ($('#toast').textContent = ''), 2400)
  } catch {
    dialog(
      'Share profile',
      '<p>Copy this link to share the current collection.</p><input id="link" readonly aria-label="Profile link">',
    )
    $('#link').value = link.href
    $('#link').select()
  }
}
async function load(user, push = false) {
  const id = ++revision
  $('#error').textContent = ''
  $('#loading').hidden = !!profile
  if (profile) $('#results').setAttribute('aria-busy', 'true')
  // The initial GitHub request may be slow. Keep search usable while it runs.
  const originalInput = $('#user').value
  $('#search button').disabled = push
  try {
    const response = await fetch(
      apiOrigin + '/api/profile' + (user ? '?user=' + encodeURIComponent(user) : ''),
    )
    const data = await response.json()
    if (id !== revision) return
    if (!response.ok) {
      $('#error').textContent = data.error
      return
    }
    profile = data
    if ($('#user').value === originalInput) $('#user').value = data.login
    if (push && fromUrl() !== data.login) history.pushState(null, '', '?user=' + data.login)
    document.title = '@' + data.login + ' · BadgeQuest'
    render()
    $('#results').hidden = false
    presentProfile()
    fetch(apiOrigin + '/api/progress/' + data.login)
      .then((r) => r.json())
      .then((result) => {
        if (id === revision) {
          updateViewer(profile, result)
        }
      })
      .catch(() => {})
  } catch {
    if (id === revision) $('#error').textContent = 'Couldn’t reach GitHub. Try again shortly.'
  } finally {
    if (id === revision) {
      $('#loading').hidden = true
      $('#results').removeAttribute('aria-busy')
      $('#results').hidden = !profile
      $('#search button').disabled = false
    }
  }
}
const fromUrl = () => new URLSearchParams(location.search).get('user') || ''
$('#search').onsubmit = (e) => {
  e.preventDefault()
  load($('#user').value.trim(), true)
}
$('#user').onfocus = (e) => e.target.select()
window.onpopstate = () => load(fromUrl())
load(fromUrl())
