import { apiOrigin } from '../../shared/paths.js'
import { trackedKeys, tracking } from './tracking.js'
import { archive, catalog, cap, tiers } from './catalog.js'
import { escapeText } from '../../shared/dom.js'
export function getBadge(key, profile, progress = {}) {
  const found = profile?.badges[key]
  const { name, unit, goals, hint, action, url, status } = catalog[key] ??
    archive[key] ?? {
      name: found.name,
      unit: 'Special achievement',
      goals: [1],
      hint: 'This special achievement is shown on GitHub. Check the original profile for details.',
    }
  const rank = found ? tiers.indexOf(found.level) + 1 : 0
  const art = found?.art || key
  const authorized = key === 'pull-shark' ? progress.authorized?.merges : undefined
  const metric =
    authorized != null
      ? { count: authorized }
      : key === 'starstruck'
        ? progress.stars
        : key === 'pull-shark'
          ? progress.merges
          : null
  const goal = goals[rank]
  const floor = goals[rank - 1] || 0
  let summary = unit,
    evidence = ''
  if (goals.length > 1) {
    if (!goal) summary = 'Gold · Max tier'
    else if (metric && metric.count >= floor && metric.count < goal)
      summary = metric.count.toLocaleString() + ' / ' + goal.toLocaleString() + ' ' + unit
    else if (rank)
      summary =
        cap(found.level === 'default' ? 'base' : found.level) +
        ' · ' +
        goal +
        ' for ' +
        cap(tiers[rank])
    else if (key !== 'finishing-touch') summary = 'Needs ' + goal + ' ' + unit
  }
  const tracker = trackedKeys.includes(key) ? tracking(key, rank, goals, unit, progress) : null
  if (tracker) summary = tracker.summary
  else if (metric) {
    const remaining = goal - metric.count
    evidence =
      key === 'starstruck'
        ? metric.repo
          ? escapeText(metric.repo) + ' has ' + metric.count.toLocaleString() + ' stars. '
          : 'No original public repository found. '
        : metric.count.toLocaleString() +
          (authorized != null
            ? ' merged PRs across repositories this app can access. '
            : ' merged PRs found in public search. ')
    if (remaining > 0 && metric.count >= floor)
      evidence += remaining.toLocaleString() + ' more to reach ' + goal.toLocaleString() + '.'
    else if (goal)
      evidence +=
        (authorized != null ? 'Accessible' : 'Public') +
        ' counts and GitHub’s badge history can differ.'
  } else if (goals.length > 1 && goal) {
    evidence = rank ? 'At least ' + floor + ' earned. The next tier starts at ' + goal + '.' : ''
  }
  return {
    status,
    tracker,
    key,
    rank,
    name,
    art,
    unit,
    goals,
    summary,
    evidence,
    hint,
    action,
    url,
  }
}
export function art(b) {
  return '<img class="badge" src="' + apiOrigin + '/art/' + b.art + '" alt="">'
}

export function collection(profile, progress) {
  const keys = new Set([...Object.keys(catalog), ...Object.keys(profile.badges)])
  return Array.from(keys, (key) => getBadge(key, profile, progress)).sort(
    (a, b) => Boolean(b.rank) - Boolean(a.rank),
  )
}

export function archivedBadges(profile) {
  return Object.keys(archive).map((key) => getBadge(key, profile))
}
