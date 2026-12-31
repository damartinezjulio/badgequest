import { escapeText } from '../../shared/dom.js'
import { icon } from '../../shared/icons.js'

const format = (n) => n.toLocaleString()
const stat = (n, label) => `<div><strong>${format(n)}</strong><span>${label}</span></div>`

export async function renderContributions(panel, install, load, signal, update) {
  panel.hidden = false
  panel.innerHTML = '<p role="status">Checking your GitHub activity…</p>'
  let counts
  try {
    counts = await load('counts')
  } catch {
    if (signal.aborted) return
    panel.innerHTML =
      '<p>Couldn’t check your private counts. Public tracking is still available.</p><button>Retry</button>'
    panel.querySelector('button').onclick = () =>
      renderContributions(panel, install, load, signal, update)
    return
  }
  update(counts)
  panel.innerHTML = `<div class="row"><b>${icon('lock')} Only you</b>
 <a href="${escapeText(install)}" target="_blank" rel="noopener">Manage access ${icon('up')}</a></div>
 <div class="counts">${stat(counts.year, 'Contributions this past year')}${stat(counts.merges, 'Merged PRs')}${stat(counts.answers, 'Accepted answers')}${stat(counts.privateRepos, 'Private repos visible')}</div>
 <div class="pair-scan"><span role="status">Totals cover repositories GitHub lets this app see. Scan your merged PRs for co-author credits.</span>
 <button>Scan co-authored PRs</button></div>`
  const button = panel.querySelector('button')
  const status = panel.querySelector('[role=status]')
  let scanning = false
  button.onclick = async () => {
    if (scanning) {
      scanning = false
      button.disabled = true
      return
    }
    scanning = true
    button.textContent = 'Pause scan'
    status.textContent = 'Checking merged PRs for co-author credits…'
    try {
      while (scanning && !signal.aborted) {
        const pairs = await load('pairs')
        update({ ...counts, pairs })
        status.textContent = `${format(pairs.count)} co-authored matches · ${format(pairs.checked)} of ${format(pairs.total)} merged PRs checked (${format(pairs.private)} private).${pairs.incomplete ? ' ' + format(pairs.incomplete) + ' had incomplete credits.' : ''} Counts exclude PRs opened by others.`
        if (pairs.done) {
          button.hidden = true
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
    } catch {
      if (!signal.aborted)
        status.textContent = 'GitHub paused the check. Resume to retry the last page.'
    } finally {
      scanning = false
      button.disabled = false
      button.textContent = 'Resume scan'
    }
  }
}
