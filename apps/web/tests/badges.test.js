import test from 'node:test'
import assert from 'node:assert/strict'
import { getBadge, collection } from '../src/features/badges/model.js'

test('counts never override GitHub’s awarded tier', () => {
  const profile = { badges: { 'pull-shark': { level: 'bronze' } } }
  const badge = getBadge('pull-shark', profile, { merges: { count: 6 } })
  assert.equal(badge.rank, 2)
  assert.doesNotMatch(badge.summary, /6 \//)
  assert.match(badge.evidence, /can differ/)
})
test('a repository estimate shows the remaining stars to the next tier', () => {
  const badge = getBadge('starstruck', { badges: {} }, { stars: { count: 11, repo: 'demo' } })
  assert.equal(badge.summary, '11 / 16 stars on one repository')
  assert.match(badge.evidence, /5 more to reach 16/)
})
test('special achievements are preserved and unlocked cards come first', () => {
  const cards = collection({ badges: { special: { name: 'Special', level: 'default' } } })
  assert.equal(cards[0].name, 'Special')
  assert.equal(cards[0].rank, 1)
  assert.ok(cards.slice(1).every((card) => card.rank === 0))
})

test('pair progress never adds overlapping public, tier and personal totals', () => {
  const key = 'pair-extraordinaire'
  const profile = { badges: { [key]: { level: 'silver' } } }
  const progress = { [key]: { count: 12 } }
  const silver = getBadge(key, profile, progress)
  assert.equal(silver.summary, '24+ / 48 co-authored PRs')
  assert.equal(silver.tracker.remaining, 'Up to 24 more for Gold')
  progress.totals = { [key]: 31 }
  const personal = getBadge(key, profile, progress)
  assert.equal(personal.tracker.remaining, '17 more for Gold')
  assert.equal(personal.rank, 3)
  progress[key] = { count: 32 }
  assert.equal(getBadge(key, profile, progress).tracker.value, 32)
})
test('a failed answer check differs from a successful empty search', () => {
  const key = 'galaxy-brain'
  const profile = { badges: {} }
  assert.equal(getBadge(key, profile, { [key]: { error: true } }).tracker.unknown, true)
  assert.equal(getBadge(key, profile, { [key]: { count: 0 } }).summary, '0 / 2 accepted answers')
  assert.equal(getBadge(key, profile, { [key]: { count: 1 } }).tracker.remaining, '1 more for Base')
})

test('archive badges only count towards a profile if awarded', () => {
  const key = 'mars-2020-contributor'
  assert.ok(!collection({ badges: {} }).some((card) => card.key === key))
  const cards = collection({ badges: { [key]: { level: 'default', art: 'mars.png' } } })
  assert.equal(cards.filter((card) => card.key === key).length, 1)
  assert.equal(cards[0].status, 'Retired')
  assert.equal(cards[0].art, 'mars.png')
  assert.equal(cards[0].rank, 1)
})

test('signed-in totals take priority over public search, including zero', () => {
  const profile = { badges: { 'pull-shark': { level: 'default' } } }
  const data = {
    merges: { count: 4 },
    'galaxy-brain': { count: 1 },
    authorized: { merges: 9, answers: 0 },
  }
  const pull = getBadge('pull-shark', profile, data)
  assert.match(pull.summary, /^9 \/ 16 /)
  assert.match(pull.evidence, /repositories this app can access/)
  const answer = getBadge('galaxy-brain', profile, data)
  assert.equal(answer.tracker.label, 'GitHub total')
  assert.equal(answer.tracker.value, 0)
})
test('scanned credits overlap public matches and respect awarded tiers', () => {
  const key = 'pair-extraordinaire'
  const profile = { badges: { [key]: { level: 'silver' } } }
  const data = { [key]: { count: 10 }, authorized: { pairs: { count: 18 } } }
  assert.equal(getBadge(key, profile, data).summary, '24+ / 48 co-authored PRs')
  data.authorized.pairs.count = 27
  const badge = getBadge(key, profile, data)
  assert.equal(badge.tracker.label, 'PR scan')
  assert.equal(badge.tracker.value, 27)
})
