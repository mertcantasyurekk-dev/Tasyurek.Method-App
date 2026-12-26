import { describe, it, expect } from 'vitest'
import { buildPtDeskExport, lastReviewOf, checkinsOf, CHECKINS_SENT, ptDeskText, PTDESK_HEAD, PTDESK_TAIL } from './ptdesk-export.js'

const today = '2026-12-07'

describe('lastReviewOf', () => {
  it('picks the newest sent review', () => {
    expect(lastReviewOf([
      { id: 'a', sentAt: '2026-11-20T10:00:00.000Z', week: '2026-11-16' },
      { id: 'b', sentAt: '2026-12-01T09:00:00.000Z', week: '2026-11-23' },
      { id: 'c', sentAt: null }
    ])).toEqual({ at: '2026-12-01', week: '2026-11-23' })
  })
  it('is null with nothing sent', () => {
    expect(lastReviewOf(null)).toBe(null)
    expect(lastReviewOf([{ text: 'x' }])).toBe(null)
  })
})

describe('buildPtDeskExport', () => {
  const members = [
    { uid: 'u1', name: 'Seda Yılmaz', email: 'seda@example.com', joined: true, planAt: '2026-11-01T00:00:00Z',
      summary: { v: 1, at: today, weekStart: 1, days: { '2026-12-07': { w: 1 } }, lastWorkout: '2026-12-07', lastActive: '2026-12-07' },
      targets: { workoutsPerWeek: 4 }, membership: { start: '2026-11-01', renewal: '2026-12-09' } },
    { uid: 'u2', name: 'Ali', email: 'ali@example.com', joined: false, planAt: null, summary: null, targets: null, membership: null }
  ]
  const out = buildPtDeskExport({ members, today, goals: { u1: 'Cut' },
    reviews: { u1: [{ sentAt: '2026-11-30T08:00:00Z', week: '2026-11-23' }] } })

  it('carries each member\'s coaching state', () => {
    expect(out).toMatchObject({ app: 'Taşyürek Method', kind: 'ptdesk-sync', v: 1, at: today })
    expect(out.members[0]).toMatchObject({
      uid: 'u1', name: 'Seda Yılmaz', email: 'seda@example.com', joined: true, goal: 'Cut', program: true,
      membership: { start: '2026-11-01', renewal: '2026-12-09' }, daysLeft: 2,
      lastReview: { at: '2026-11-30', week: '2026-11-23' }, reviewCount: 1,
      lastWorkout: '2026-12-07', workoutsWeek: 1, weeklyTarget: 4
    })
    expect(out.members[0].flags[0]).toEqual({ level: 3, text: 'Üyelik 2 gün sonra bitiyor' })
  })

  it('handles a member who never opened the app', () => {
    expect(out.members[1]).toMatchObject({ uid: 'u2', joined: false, program: false, membership: null, daysLeft: null, lastReview: null, reviewCount: 0, lastWorkout: null })
    expect(out.members[1].flags.map(f => f.text)).toContain('Yeni uygulamayı açmadı')
  })

  it('sends each member\'s weekly check-ins, and null when they were not read', () => {
    const answers = { overall: 7, energy: 3, sleepQuality: 4, hunger: 2, performance: 4, adherence: 3, stress: 2, pain: 'Var', painNote: 'Sol diz', extra: 'x' }
    const o = buildPtDeskExport({ members, today, checkins: { u1: { '2026-12-07': { answers, submittedAt: '2026-12-07T08:00:00.000Z', t: 1 }, '2026-11-30': { answers } } } })
    const { extra, ...kept } = answers
    expect(o.members[0].checkins).toEqual([{ due: '2026-12-07', at: '2026-12-07', answers: kept }])
    expect(o.members[1].checkins).toBe(null)
  })

  it('sends only the newest check-ins', () => {
    const c = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`2026-01-${String(i + 10)}`, { answers: { overall: 5 }, submittedAt: '2026-01-10T00:00:00Z' }]))
    const l = checkinsOf(c)
    expect(l).toHaveLength(CHECKINS_SENT)
    expect(l[0].due).toBe('2026-01-24')
    expect(checkinsOf(null)).toEqual([])
  })

  it('leaves the coach\'s notes and reports out', () => {
    expect(JSON.stringify(out)).not.toMatch(/note|report|nutrition/i)
  })

  it('wraps in markers PT Desk looks for', () => {
    const s = ptDeskText(out)
    expect(s.startsWith(PTDESK_HEAD + '\n')).toBe(true)
    expect(s.endsWith('\n' + PTDESK_TAIL)).toBe(true)
    expect(JSON.parse(s.slice(PTDESK_HEAD.length, -PTDESK_TAIL.length))).toEqual(out)
  })
})
