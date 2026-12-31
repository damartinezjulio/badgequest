import './activity.css'
import { escapeText } from '../../shared/dom.js'
import { saveTotal } from './tracking.js'

function sourceList(result) {
  if (!result?.links?.length) return ''
  const links = result.links
    .map((path) => {
      const label = path.slice(1).replace(/\/(pull|discussions)\//, ' #')
      return `<a href="https://github.com${escapeText(path)}" target="_blank" rel="noopener">${escapeText(label)}</a>`
    })
    .join('')
  return `<details><summary>View ${result.count} public ${result.count === 1 ? 'match' : 'matches'}</summary>${links}</details>`
}

function activityMarkup(badge) {
  const {
    target,
    value,
    minimum,
    remaining,
    unknown,
    fromTier,
    personal,
    label,
    total,
    result,
    answers,
    scan,
  } = badge.tracker
  const count = unknown ? '' : value + (fromTier ? '+' : '') + ' / ' + target
  const unit = result?.count === 1 ? badge.unit.slice(0, -1) : badge.unit
  const source =
    answers != null
      ? `${answers} accepted across accessible repositories. GitHub decides badge eligibility.`
      : scan
        ? `${scan.count} matches in ${scan.checked} of ${scan.total} authored PRs checked, including ${scan.private} private PRs. This is an estimate.`
        : result?.error
          ? 'Public check failed.'
          : !result || result.pending
            ? 'Checking public activity…'
            : `${result.count} public ${unit} found${result.partial ? ' in a partial check' : ''}. GitHub may count other activity.`
  const saved = total != null
  return `<div class="row"><strong>${count}</strong><span>${remaining}</span></div>
 ${unknown ? '' : `<progress aria-label="${label}" value="${Math.min(value, target)}" max="${target}"></progress>`}
 <div class="source" role="status">${unknown ? '' : label + ' · '}${source}
 ${result?.error && answers == null && !scan ? '<button data-retry>Retry</button>' : ''}</div>
 ${sourceList(result)}
 <details class="personal"><summary>${saved ? 'Edit saved total' : 'Track your own total'}</summary>
 <label for="total">Total ${badge.unit}, including private work</label>
 <form><input type="number" id="total" min="${minimum}" max="9999999" required value="${total ?? ''}" placeholder="${minimum}"><button type="submit">Save</button>${saved ? '<button type="button" data-reset>Clear</button>' : ''}</form>
 <small>${saved && !personal ? 'Saved count is below the current minimum. ' : ''}Stored only in this browser. GitHub controls the badge.</small>
 </details>`
}

export function renderActivity(container, badge, login, update, retry) {
  const editor = container.querySelector('.personal[open]')
  const html = activityMarkup(badge)
  if (editor) {
    // A slow GitHub response should never discard a count being typed.
    const content = document.createElement('div')
    content.innerHTML = html
    content.querySelector('.personal').remove()
    while (container.firstChild !== editor) container.firstChild.remove()
    editor.before(...content.childNodes)
    editor.querySelector('input').min = badge.tracker.minimum
  } else container.innerHTML = html
  const form = container.querySelector('form')
  function save(value) {
    try {
      saveTotal(login, badge.key, value)
    } catch {
      container.querySelector('small').textContent = 'This browser blocked storage.'
      return
    }
    form.closest('details').open = false
    update()
    container.querySelector('.personal summary').focus({ preventScroll: true })
  }
  form.onsubmit = (event) => {
    event.preventDefault()
    save(form.querySelector('input').valueAsNumber)
  }
  const clear = container.querySelector('[data-reset]')
  if (clear) clear.onclick = () => save(null)
  const button = container.querySelector('[data-retry]')
  if (button) button.onclick = retry
}
