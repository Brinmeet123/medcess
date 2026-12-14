import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeAvatarId, publicMark } from '../lib/avatars.ts'
import { celebrationConfetti } from '../lib/rewardMotion.ts'

test('avatar ids outside the preset list fall back to initials', () => {
  assert.equal(normalizeAvatarId('pulse'), 'pulse')
  assert.equal(normalizeAvatarId('javascript:alert(1)'), 'initials')
  assert.equal(normalizeAvatarId(''), 'initials')
  assert.equal(normalizeAvatarId(null), 'initials')
})

test('a hidden avatar stays hidden and never uses an account name', () => {
  const hidden = publicMark({
    showAvatar: false,
    avatarId: 'star',
    username: 'ada',
    image: 'https://cdn.example/a.png',
  })
  assert.deepEqual(hidden, { kind: 'hidden' })
  const shown = publicMark({ showAvatar: true, avatarId: 'star', username: 'ada', image: null })
  assert.deepEqual(shown, { kind: 'icon', id: 'star' })
  const initials = publicMark({ showAvatar: true, avatarId: 'initials', username: 'ada', image: 'not a url' })
  assert.deepEqual(initials, { kind: 'initials', text: 'AD' })
})

test('confetti is reserved for a level change or a major achievement', () => {
  assert.equal(celebrationConfetti({ leveledUp: false, rarities: ['common', 'rare'] }), false)
  assert.equal(celebrationConfetti({ leveledUp: false, rarities: ['epic'] }), true)
  assert.equal(celebrationConfetti({ leveledUp: true, rarities: [] }), true)
  assert.equal(celebrationConfetti({ leveledUp: false, rarities: ['legendary'] }), true)
})
