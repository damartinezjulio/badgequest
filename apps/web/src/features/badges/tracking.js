import { cap, tiers } from './catalog.js'

export const trackedKeys = ['pair-extraordinaire', 'galaxy-brain']
const storageKey = (login, key) => 'badgequest:total:' + login.toLowerCase() + ':' + key

export function savedTotals(login) {
  const totals = {}
  try {
    for (const key of trackedKeys) {
      const value = localStorage.getItem(storageKey(login, key))
      if (value !== null && /^\d{1,7}$/.test(value)) totals[key] = Number(value)
    }
  } catch {
    /* The browser may block local storage. */
  }
  return totals
}
export function saveTotal(login, key, count) {
  const id = storageKey(login, key)
  if (count === null) localStorage.removeItem(id)
  else localStorage.setItem(id, String(count))
}

// The same work can appear in all three sources. Never add their counts.
export function tracking(key, rank, goals, unit, progress) {
  const floor = goals[rank - 1] || 0
  const target = goals[rank] ?? goals.at(-1)
  const account = progress.authorized
  const answers = key === 'galaxy-brain' ? account?.answers : undefined
  const scan = key === 'pair-extraordinaire' ? account?.pairs : undefined
  const result = progress[key]
  const found = answers ?? result?.count
  const total = progress.totals?.[key]
  const minimum = Math.max(floor, found ?? 0, scan?.count ?? 0)
  const personal = total != null && total >= minimum
  const value = personal ? total : minimum
  const fromTier =
    !personal && floor > 0 && floor === minimum && (answers == null || floor > answers)
  const unknown = !personal && !floor && found == null && !scan
  const tier = rank ? cap(rank === 1 ? 'base' : tiers[rank - 1]) : null
  const next = rank === 0 ? 'Base' : cap(tiers[rank] ?? 'gold')
  let summary = unknown
    ? 'Needs ' + target + ' ' + unit
    : value + (fromTier ? '+' : '') + ' / ' + target + ' ' + unit
  if (personal) summary += ' · Saved'
  if (rank === goals.length) summary = 'Gold · Max tier'
  let label = personal ? 'Your saved total' : fromTier ? tier + ' minimum' : 'Public matches'
  if (unknown) label = 'Next goal'
  else if (!personal && !fromTier && answers != null) label = 'GitHub total'
  else if (!personal && !fromTier && scan && scan.count === minimum) label = 'PR scan'
  const gap = target - value
  const remaining =
    rank === goals.length
      ? 'Max tier'
      : unknown
        ? target + ' for ' + next
        : gap <= 0
          ? 'Goal reached · check GitHub'
          : (fromTier ? 'Up to ' : '') + gap + ' more for ' + next
  return {
    minimum,
    target,
    summary,
    label,
    remaining,
    unknown,
    personal,
    fromTier,
    value,
    answers,
    scan,
    total,
    result,
  }
}
