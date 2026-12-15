import { describe, it, expect } from 'vitest'
import { monthDue, openMonthly, monthlyErrors, cleanMonthly, toggleChallenge, saveMonthly, mergeMonthly, historyOf, lastProfile, monthlyStatus, monthName, NONE, OTHER } from './monthly-checkin.js'
import { mergeStates } from './sync-merge.js'

const full = {
  service: 'Online koçluk', tenure: '1–3 ay', progress: 8,
  sat: { program: 5, nutrition: 4, checkin: 4, response: 5, support: 3 },
  challenges: ['Zaman bulmak', 'Motivasyon'], nps: 9,
}

describe('monthly check-in: window', () => {
  it('is about the ending month in its last three days and the next month\'s first three', () => {
    expect(monthDue('2026-12-28')).toBe(null)
    expect(monthDue('2026-12-29')).toBe('2026-12')
    expect(monthDue('2026-12-31')).toBe('2026-12')
    expect(monthDue('2027-01-01')).toBe('2026-12')   // across the year
    expect(monthDue('2027-01-03')).toBe('2026-12')
    expect(monthDue('2027-01-04')).toBe(null)
    expect(monthDue('2027-02-26')).toBe('2027-02')   // 28-day February
    expect(monthDue('2027-02-25')).toBe(null)
    expect(monthDue('2028-02-27')).toBe('2028-02')   // leap year
    expect(monthDue('2026-11-28')).toBe('2026-11')   // 30-day month
  })
  it('stays open until sent and counts the days left', () => {
    expect(openMonthly({}, '2026-12-29')).toEqual({ month: '2026-12', daysLeft: 6 })
    expect(openMonthly({}, '2027-01-03')).toEqual({ month: '2026-12', daysLeft: 1 })
    expect(openMonthly({}, '2026-12-15')).toBe(null)
    const S = {}
    saveMonthly(S, '2026-12', full)
    expect(openMonthly(S, '2027-01-02')).toBe(null)
    expect(monthlyStatus(S, '2027-01-02').status).toBe('sent')
    expect(monthlyStatus({}, '2027-01-02').status).toBe('open')
    expect(monthlyStatus({}, '2027-01-10')).toBe(null)
  })
  it('names months in Turkish', () => {
    expect(monthName('2026-12')).toBe('Aralık 2026')
    expect(monthName('2027-01')).toBe('Ocak 2027')
  })
})

describe('monthly check-in: survey', () => {
  it('needs everything but the last question', () => {
    expect(monthlyErrors(full)).toEqual({})
    expect(Object.keys(monthlyErrors({})).sort()).toEqual(['challenges', 'nps', 'progress', 'sat', 'service', 'tenure'])
    expect(monthlyErrors({ ...full, sat: { ...full.sat, support: undefined } }).sat).toBeTruthy()
    expect(monthlyErrors({ ...full, nps: 0 })).toEqual({})          // 0 is an answer
    expect(monthlyErrors({ ...full, nps: 11 }).nps).toBeTruthy()
    expect(monthlyErrors({ ...full, progress: 0 }).progress).toBeTruthy()
    expect(monthlyErrors({ ...full, service: 'Başka' }).service).toBeTruthy()
  })
  it('asks what it was when "Diğer" is picked', () => {
    expect(monthlyErrors({ ...full, challenges: [OTHER] }).challengeOther).toBeTruthy()
    expect(monthlyErrors({ ...full, challenges: [OTHER], challengeOther: 'Tatil' })).toEqual({})
  })
  it('keeps "Zorlanmadım" on its own', () => {
    expect(toggleChallenge(['Motivasyon'], NONE)).toEqual([NONE])
    expect(toggleChallenge([NONE], 'Motivasyon')).toEqual(['Motivasyon'])
    expect(toggleChallenge(['Motivasyon', 'Zaman bulmak'], 'Motivasyon')).toEqual(['Zaman bulmak'])
    expect(cleanMonthly({ ...full, challenges: [NONE, 'Motivasyon'] }).challenges).toEqual([NONE])
  })
  it('stores known answers only, in the form\'s order, trimmed', () => {
    const c = cleanMonthly({ ...full, challenges: ['Motivasyon', 'Bilinmeyen', 'Zaman bulmak'], wish: '  daha çok video ', junk: 1, challengeOther: 'x' })
    expect(c.challenges).toEqual(['Zaman bulmak', 'Motivasyon'])
    expect(c.wish).toBe('daha çok video')
    expect(c.junk).toBeUndefined()
    expect(c.challengeOther).toBeUndefined()   // only with "Diğer"
  })
  it('starts the next month from the last service and tenure answers', () => {
    const S = {}
    expect(lastProfile(S)).toEqual({})
    saveMonthly(S, '2026-11', { ...full, tenure: '1 aydan az' })
    saveMonthly(S, '2026-12', full)
    expect(lastProfile(S)).toEqual({ service: 'Online koçluk', tenure: '1–3 ay' })
  })
  it('does not save an incomplete one and keeps the first send time on an edit', () => {
    const S = {}
    expect(saveMonthly(S, '2026-12', { nps: 5 })).toBe(false)
    expect(S.monthlyCheckins).toBeUndefined()
    saveMonthly(S, '2026-12', full, new Date('2026-12-30T10:00:00Z'))
    saveMonthly(S, '2026-12', { ...full, nps: 10 }, new Date('2027-01-02T10:00:00Z'))
    expect(S.monthlyCheckins['2026-12'].submittedAt).toBe('2026-12-30T10:00:00.000Z')
    expect(S.monthlyCheckins['2026-12'].answers.nps).toBe(10)
  })
})

describe('monthly check-in: sync and coach view', () => {
  it('merges per month (sent beats unsent, else the later edit) and through mergeStates', () => {
    const a = { '2026-11': { answers: full, submittedAt: 's', t: 1 }, '2026-12': { answers: { ...full, nps: 5 }, submittedAt: 's', t: 5 } }
    const b = { '2026-12': { answers: { ...full, nps: 7 }, submittedAt: 's', t: 9 } }
    expect(mergeMonthly(a, b)['2026-12'].answers.nps).toBe(7)
    expect(Object.keys(mergeMonthly(a, b))).toHaveLength(2)
    const base = { workouts: [], routines: [], bodyweight: [], customEx: [], exWeights: {} }
    const out = mergeStates({ ...base, _ts: 1, monthlyCheckins: a }, { ...base, _ts: 2, monthlyCheckins: b })
    expect(Object.keys(out.monthlyCheckins).sort()).toEqual(['2026-11', '2026-12'])
  })
  it('lists sent ones newest first', () => {
    const S = {}
    saveMonthly(S, '2026-10', full)
    saveMonthly(S, '2026-12', full)
    S.monthlyCheckins['2027-01'] = { answers: {}, t: 1 }
    expect(historyOf(S).map(x => x.month)).toEqual(['2026-12', '2026-10'])
  })
})
