import { apiOrigin } from '../../shared/paths.js'
import { renderActivity } from './activity.js'
import { savedTotals } from './tracking.js'
import { updateSummaries } from './grid.js'
import { $, escapeText } from '../../shared/dom.js'
import { icon } from '../../shared/icons.js'
import { move, reveal, swipe } from '../../shared/motion.js'
import { archive, highlights, catalog, gh, guideUrl, cap, tiers } from './catalog.js'
import { getBadge, art } from './model.js'
let profile,
  progress = {},
  openedKey
const badgeFor = (key) => getBadge(key, profile, progress)
export function updateViewer(data, metrics = {}) {
  if (profile !== data && $('#modal').open && openedKey) $('#modal').close()
  if (profile !== data) progress = { totals: savedTotals(data.login) }
  profile = data
  const previousMerges = progress.authorized?.merges
  Object.assign(progress, metrics)
  updateSummaries(profile, progress)
  if (
    metrics.authorized &&
    ['galaxy-brain', 'pair-extraordinaire'].includes(openedKey) &&
    $('#modal').open
  )
    refreshActivity(openedKey)
  if (
    ['starstruck', 'pull-shark'].includes(openedKey) &&
    (!metrics.authorized || metrics.authorized.merges !== previousMerges) &&
    $('#modal').open &&
    !document.activeElement.closest('a')
  )
    details(openedKey)
}
// Activity checks fan out to individual public commits or discussions. Only
// request them when the user opens that badge, and ignore stale profile results.
async function checkActivity(key) {
  const current = profile
  progress[key] = { pending: true }
  refreshActivity(key)
  try {
    const response = await fetch(apiOrigin + '/api/activity/' + current.login + '/' + key)
    if (!response.ok) throw new Error('Activity unavailable')
    const data = await response.json()
    if (current !== profile) return
    progress[key] = data
  } catch {
    if (current !== profile) return
    progress[key] = { error: true }
  }
  refreshActivity(key)
}
function refreshActivity(key) {
  updateSummaries(profile, progress)
  if (openedKey !== key || !$('#modal').open) return
  renderActivity(
    $('.activity'),
    badgeFor(key),
    profile.login,
    () => {
      progress.totals = savedTotals(profile.login)
      refreshActivity(key)
    },
    () => checkActivity(key),
  )
}
let sequence = []
function step(direction) {
  const next = sequence[sequence.indexOf(openedKey) + direction]
  if (!next || !$('#modal').open) return false
  const label = document.activeElement.dataset.step
  details(next, direction)
  if (label) {
    const same = $('[data-step="' + label + '"]')
    const focus = !same || same.disabled ? $('.pager button:not(:disabled)') : same
    focus?.focus({ preventScroll: true })
  }
  return true
}
swipe($('#modal'), true, step, () => !!openedKey)
$('#modal').addEventListener('keydown', (e) => {
  if (e.target.matches('input') || !openedKey || e.altKey || e.metaKey || e.ctrlKey) return
  if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault()
    step(e.key === 'ArrowDown' ? 1 : -1)
  }
})

export function dialog(title, body, paging = false) {
  const modal = $('#modal')
  const open = modal.open
  const index = sequence.indexOf(openedKey)
  const showPager = openedKey && index >= 0 && sequence.length > 1
  const pager = showPager
    ? `<div class="pager"><button data-step="-1" aria-label="Previous badge" ${index === 0 ? 'disabled' : ''}>${icon('chevron')}</button><span>${index + 1} / ${sequence.length}</span><button data-step="1" aria-label="Next badge" ${index === sequence.length - 1 ? 'disabled' : ''}>${icon('chevron')}</button></div>`
    : ''
  modal.classList.toggle('viewer', !!openedKey)
  modal.querySelector('.pager')?.remove()
  if (pager) modal.insertAdjacentHTML('afterbegin', pager)
  for (const btn of modal.querySelectorAll('[data-step]'))
    btn.onclick = () => step(Number(btn.dataset.step))
  $('#content')
    .getAnimations()
    .forEach((a) => a.cancel())
  $('#content').innerHTML = '<h2 id="modal-title">' + escapeText(title) + '</h2>' + body
  if (!$('#modal').open) $('#modal').showModal()
  $('#modal').scrollTop = 0
  if (!paging || !modal.contains(document.activeElement)) $('.close').focus({ preventScroll: true })
  if (!open)
    move(
      modal,
      [
        {
          opacity: 0,
          transform: innerWidth < 650 ? 'translateY(54px)' : 'scale(.93) translateY(10px)',
        },
        { opacity: 1, transform: 'none' },
      ],
      250,
    )
  else if (!paging) reveal($('#content'))
  modal.classList.toggle('scroll', modal.scrollHeight > modal.clientHeight + 1)
}
function details(key, direction = 0) {
  openedKey = key
  const modal = $('#modal')
  const prevHeight = modal.offsetHeight
  modal
    .getAnimations()
    .filter((a) => a.id === 'resize')
    .forEach((a) => a.cancel())
  const b = badgeFor(key)
  let url = b.url,
    action = b.action
  if (key === 'starstruck' && progress.stars?.repo) {
    url = profile.login + '/' + encodeURIComponent(progress.stars.repo)
    action = 'See top repository'
  }
  const original = profile
    ? gh + profile.login + '?achievement=' + key + '&tab=achievements'
    : guideUrl
  const ladder =
    b.goals.length < 2
      ? ''
      : '<div class="ladder">' +
        b.goals
          .map(
            (goal, i) =>
              `<div class="${b.rank > i ? 'done' : ''}"><b>${i ? cap(tiers[i]) : 'Base'}</b> ${goal.toLocaleString()}</div>`,
          )
          .join('') +
        '</div>'
  dialog(
    b.name,
    `<div class="detail">${art(b)}
  <b>${profile ? (b.rank ? 'Unlocked' + (b.rank > 1 ? ' · ' + cap(tiers[b.rank - 1]) : '') : b.status || 'Locked') : b.status || 'Badge guide'}</b>
  <p>${b.hint}</p>${ladder ? '<h3>' + cap(b.unit) + '</h3>' + ladder : ''}
  ${profile && b.tracker ? '<section class="activity" aria-label="Badge progress"></section>' : ''}
  ${b.evidence && profile ? '<p>' + b.evidence + '</p>' : ''}
  <a class="primary" rel="noopener" target="_blank" href="${url ? (url.startsWith('https:') ? url : gh + url) : original}">${action || (profile && b.rank ? 'View on GitHub' : 'View criteria on GitHub')}${icon('up')}</a>
  <button id="back">${icon('book')} Browse badge guide</button></div>`,
    true,
  )
  if (profile && b.tracker) {
    if (progress[key] || (key === 'galaxy-brain' && progress.authorized)) refreshActivity(key)
    else checkActivity(key)
  }
  if (!url && !b.rank) $('.detail a').href = guideUrl
  $('#back').onclick = guide
  if (direction) {
    const height = modal.offsetHeight
    if (prevHeight !== height) {
      const resize = move(
        modal,
        [
          { height: prevHeight + 'px', overflow: 'hidden' },
          { height: height + 'px', overflow: 'hidden' },
        ],
        285,
      )
      if (resize) resize.id = 'resize'
    }
    reveal($('#content'), direction * 135)
    move(
      $('.detail .badge'),
      [{ transform: 'scale(.84) rotate(' + direction * 7 + 'deg)' }, { transform: 'none' }],
      340,
    )
  } else {
    move(
      $('.detail .badge'),
      [
        { transform: 'scale(.76)' },
        { transform: 'scale(1.05)', offset: 0.68 },
        { transform: 'none' },
      ],
      365,
    )
  }
}
function guideRows(entries) {
  return Object.keys(entries)
    .map((key) => {
      const badge = badgeFor(key)
      const status = badge.status ? `<small>${badge.status}</small>` : ''
      return `<button class="guideRow" data-key="${key}">${art(badge)}<span>${badge.name}${status}</span>${icon('arrow')}</button>`
    })
    .join('')
}

function guide() {
  openedKey = null
  const programs = highlights.map(([name, info]) => `<dt>${name}</dt><dd>${info}</dd>`).join('')
  dialog(
    'Badge guide',
    `
    <p>Choose a badge to explore its requirements and tiers.</p>
    <h3>Achievements</h3>${guideRows(catalog)}
    <h3>Archive</h3>${guideRows(archive)}
    <details class="programs"><summary>Profile highlights · ${highlights.length}</summary>
      <p>GitHub lists these program badges separately from achievements. They don’t affect your progress.</p>
      <dl>${programs}</dl>
      <a href="https://docs.github.com/en/account-and-profile/reference/profile-reference#displaying-badges-on-your-profile" target="_blank" rel="noopener">GitHub’s profile reference ↗</a>
    </details>`,
  )
}
function info() {
  openedKey = null
  dialog(
    'How it works',
    `<p>BadgeQuest reads visible badges from a public GitHub profile. No sign-in is needed. Hidden achievements can look locked.</p>
  <h3>What counts as progress?</h3><p>GitHub’s public search supplies merged PRs and the top original repo’s stars. Private contributions, repo transfers and indexing delays can affect these estimates. Open Pair Extraordinaire or Galaxy Brain to check a sample of public commits or answered discussions. Counts can miss private work and older contributions. A plus sign marks the minimum confirmed by a tier. Saved totals stay in this browser. When you sign in, GitHub reports merged PRs and accepted answers for accessible repositories. The co-author scan checks your own merged PRs and may miss credits.</p>
  <p>Your goals include eight tracked achievements and any other badges visible on your profile. The archive lists retired, disabled and staff-only badges. Finishing Touch has limited availability.</p>
  <h3>Data &amp; sources</h3><p>Badge tiers and goals follow the <a href="${guideUrl}" target="_blank" rel="noopener">community achievement guide</a>. GitHub can change its criteria. Badge artwork belongs to GitHub.</p>
  <p>Profiles refresh within five minutes and activity estimates within 15. GitHub rate limits may temporarily hide estimates.</p>
  ${profile ? '<a href="' + gh + profile.login + '?tab=achievements" target="_blank" rel="noopener">Check this profile on GitHub ↗</a>' : ''}`,
  )
}
$('#guide').onclick = guide
$('#about').onclick = $('#sources').onclick = info
$('#modal').onclose = () => {
  openedKey = null
}
function dismiss() {
  const modal = $('#modal')
  if (modal.classList.contains('leaving')) return
  const transition = move(
    modal,
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: innerWidth < 650 ? 'translateY(48px)' : 'scale(.96)' },
    ],
    155,
  )
  if (!transition) {
    modal.close()
    return
  }
  modal.classList.add('leaving')
  transition.onfinish = () => {
    modal.classList.remove('leaving')
    modal.close()
  }
}
$('.close').onclick = dismiss
$('#modal').oncancel = (e) => {
  e.preventDefault()
  dismiss()
}
$('#modal').onclick = (e) => {
  if (e.target === $('#modal')) dismiss()
}
new ResizeObserver(() => {
  const modal = $('#modal')
  modal.classList.toggle('scroll', modal.scrollHeight > modal.clientHeight + 1)
}).observe($('#modal'))
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-key]')
  if (btn) {
    sequence = Array.from(btn.parentElement.querySelectorAll('[data-key]'), (el) => el.dataset.key)
    details(btn.dataset.key)
  }
})
