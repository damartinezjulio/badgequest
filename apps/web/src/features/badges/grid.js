import { $, escapeText } from '../../shared/dom.js'
import { icon } from '../../shared/icons.js'
import { move, swipe } from '../../shared/motion.js'
import { tiers } from './catalog.js'
import { art, collection, archivedBadges } from './model.js'
let cards = [],
  archived = [],
  notice,
  filter = 0
function setFilter(next) {
  const selected = $('[data-filter="' + next + '"]')
  if (!selected || filter === next) return
  const indicator = $('#indicator')
  const old = indicator.getBoundingClientRect()
  indicator.getAnimations().forEach((a) => a.cancel())
  const dir = Math.sign(next - filter)
  filter = next
  for (const btn of $('#filters').children) btn.setAttribute('aria-pressed', btn === selected)
  selected.append($('#indicator'))
  const current = indicator.getBoundingClientRect()
  move(
    $('#indicator'),
    [
      {
        transform:
          'translateX(' +
          (old.left - current.left) +
          'px) scaleX(' +
          old.width / current.width +
          ')',
      },
      { transform: 'none' },
    ],
    330,
  )
  renderGrid()
  const grid = $('#grid')
  grid.getAnimations().forEach((a) => a.cancel())
  move(
    grid,
    [
      { transform: 'translateX(' + dir * 54 + 'px)', opacity: 0.1 },
      { transform: 'none', opacity: 1 },
    ],
    295,
  )
}
function sortCards() {
  const before = new Map(
    Array.from(document.querySelectorAll('.card'), (el) => [
      el.dataset.key,
      el.getBoundingClientRect(),
    ]),
  )
  renderGrid()
  for (const el of document.querySelectorAll('.card')) {
    const old = before.get(el.dataset.key)
    if (!old) continue
    const end = el.getBoundingClientRect()
    move(
      el,
      [
        { transform: 'translate(' + (old.left - end.left) + 'px,' + (old.top - end.top) + 'px)' },
        { transform: 'none' },
      ],
      365,
    )
  }
}
swipe($('#grid'), false, (direction) => {
  const next = filter + direction
  if (next < 0 || next >= $('#filters').childElementCount) return false
  setFilter(next)
})
function renderGrid() {
  const isArchive = filter === 3
  $('#notice').textContent = isArchive
    ? 'These badges are retired, disabled or reserved for GitHub staff. Only badges visible on the profile count toward its total.'
    : notice
  const visible = isArchive
    ? [...archived]
    : cards.filter((b) => filter === 0 || Boolean(b.rank) === (filter === 1))
  const sort = $('#sort')
  if (sort.selectedIndex === 1) visible.sort((a, b) => a.name.localeCompare(b.name))
  if (sort.selectedIndex === 2) visible.sort((a, b) => b.rank - a.rank)
  if (sort.selectedIndex === 3) visible.sort((a, b) => !b.rank - !a.rank)
  $('#order').textContent = sort.value
  $('#grid').innerHTML =
    visible
      .map(
        (
          b,
        ) => `<button class="card ${b.rank ? 'earned' : b.status ? 'archived' : 'locked'}" data-key="${b.key}">
   ${b.rank > 1 ? '<span class="tier ' + tiers[b.rank - 1] + '">×' + b.rank + '</span>' : ''}
   ${b.status && !b.rank ? '' : `<span class="state" aria-label="${b.rank ? 'Unlocked' : 'Locked'}">${icon(b.rank ? 'check' : 'lock')}</span>`}
   ${art(b)}<strong>${escapeText(b.name)}</strong><small>${escapeText(b.summary)}</small>
  </button>`,
      )
      .join('') ||
    '<p class="empty">' +
      (filter === 1 ? 'No public badges to show.' : 'You’ve unlocked all tracked badges!') +
      '</p>'
}

export function showGrid(profile) {
  filter = 0
  cards = collection(profile)
  archived = archivedBadges(profile)
  const n = Object.keys(profile.badges).length,
    total = cards.length
  $('#filters').innerHTML = ['All badges', 'Unlocked', 'Locked', 'Archive']
    .map(
      (t, i) =>
        `<button aria-pressed="${filter === i}" data-filter="${i}">${t}<span>${[total, n, total - n, archived.length][i]}</span></button>`,
    )
    .join('')
  $('#filters [aria-pressed=true]').insertAdjacentHTML('beforeend', '<i id="indicator"></i>')
  notice = n
    ? 'Only public achievements are visible. Hidden badges may appear locked.'
    : 'No visible achievements. This profile may have hidden them.'
  renderGrid()
  return total
}
$('#filters').onclick = (e) => {
  const el = e.target.closest('[data-filter]')
  if (!el) return
  setFilter(Number(el.dataset.filter))
}
$('#sort').onchange = sortCards

export function updateSummaries(profile, progress) {
  cards = collection(profile, progress)
  for (const b of cards) {
    const summary = $('#grid [data-key="' + b.key + '"] small')
    if (summary) summary.textContent = b.summary
  }
}
