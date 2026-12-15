import { describe, it, expect } from 'vitest'
import { mondayOf, weekOf, openCheckin, surveyErrors, cleanSurvey, saveCheckin, mergeCheckins, historyOf, statusOf, changeOf, SCALES } from './checkin.js'
import { mergeStates } from './sync-merge.js'

const full = { overall: 7, energy: 3, sleepQuality: 4, hunger: 2, performance: 4, adherence: 2, stress: 3, pain: 'Yok' }

describe('weekly check-in: dates', () => {
  it('finds the Monday of any day (weeks run Monday to Sunday)', () => {
    expect(mondayOf('2026-12-14')).toBe('2026-12-14')   // Monday
    expect(mondayOf('2026-12-16')).toBe('2026-12-14')   // Wednesday
    expect(mondayOf('2026-12-20')).toBe('2026-12-14')   // Sunday
    expect(mondayOf('2027-01-01')).toBe('2026-12-28')   // across the year
  })
  it('is about the seven days before its Monday', () => {
    expect(weekOf('2026-12-14')).toEqual({ from: '2026-12-07', to: '2026-12-13' })
  })
  it('is open Monday to Wednesday until sent', () => {
    expect(openCheckin({}, '2026-12-14')).toEqual({ due: '2026-12-14', daysLeft: 3 })
    expect(openCheckin({}, '2026-12-15')).toEqual({ due: '2026-12-14', daysLeft: 2 })
    expect(openCheckin({}, '2026-12-16')).toEqual({ due: '2026-12-14', daysLeft: 1 })
    expect(openCheckin({}, '2026-12-17')).toBe(null)
    expect(openCheckin({}, '2026-12-20')).toBe(null)
    const S = {}
    saveCheckin(S, '2026-12-14', full, new Date('2026-12-14T09:00:00'))
    expect(openCheckin(S, '2026-12-14')).toBe(null)
    expect(openCheckin(S, '2026-12-21')).toEqual({ due: '2026-12-21', daysLeft: 3 })
  })
  it('tells the coach where this week stands', () => {
    expect(statusOf({}, '2026-12-15').status).toBe('open')
    expect(statusOf({}, '2026-12-18').status).toBe('missed')
    const S = {}
    saveCheckin(S, '2026-12-14', full)
    expect(statusOf(S, '2026-12-18').status).toBe('sent')
  })
})

describe('weekly check-in: survey', () => {
  it('needs every scale and the pain question', () => {
    expect(surveyErrors(full)).toEqual({})
    const e = surveyErrors({})
    for (const q of SCALES) expect(e[q.id]).toBeTruthy()
    expect(e.pain).toBeTruthy()
    expect(surveyErrors({ ...full, overall: 11 }).overall).toBeTruthy()
    expect(surveyErrors({ ...full, energy: 2.5 }).energy).toBeTruthy()
  })
  it('asks where it hurts when there is pain', () => {
    expect(surveyErrors({ ...full, pain: 'Var' }).painNote).toBeTruthy()
    expect(surveyErrors({ ...full, pain: 'Var', painNote: '  ' }).painNote).toBeTruthy()
    expect(surveyErrors({ ...full, pain: 'Var', painNote: 'Sol diz, squatta' })).toEqual({})
  })
  it('stores the pain note only with pain, trimmed text, no stray keys', () => {
    expect(cleanSurvey({ ...full, painNote: 'x', junk: 1, note: '  merhaba ' })).toEqual({ ...full, note: 'merhaba' })
    expect(cleanSurvey({ ...full, pain: 'Var', painNote: ' diz ' }).painNote).toBe('diz')
  })
  it('does not save an incomplete survey, keeps the first send time on an edit', () => {
    const S = {}
    expect(saveCheckin(S, '2026-12-14', { overall: 5 })).toBe(false)
    expect(S.checkins).toBeUndefined()
    saveCheckin(S, '2026-12-14', full, new Date('2026-12-14T09:00:00Z'))
    saveCheckin(S, '2026-12-14', { ...full, overall: 9 }, new Date('2026-12-15T09:00:00Z'))
    expect(S.checkins['2026-12-14'].submittedAt).toBe('2026-12-14T09:00:00.000Z')
    expect(S.checkins['2026-12-14'].answers.overall).toBe(9)
  })
  it('keeps a year of check-ins', () => {
    const S = { checkins: {} }
    for (let i = 0; i < 60; i++) S.checkins[`2025-${String(1 + Math.floor(i / 5)).padStart(2, '0')}-${String(1 + (i % 5) * 5).padStart(2, '0')}`] = { answers: full, submittedAt: 'x', t: i }
    saveCheckin(S, '2026-12-14', full)
    expect(Object.keys(S.checkins)).toHaveLength(52)
    expect(S.checkins['2026-12-14']).toBeTruthy()
  })
})

describe('weekly check-in: sync and coach view', () => {
  it('merges two copies per week: sent beats unsent, else the later edit', () => {
    const a = { '2026-12-07': { answers: { overall: 5 }, submittedAt: 's', t: 5 }, '2026-12-14': { answers: { overall: 6 }, submittedAt: 's', t: 10 } }
    const b = { '2026-12-14': { answers: { overall: 8 }, submittedAt: 's', t: 20 }, '2026-12-21': { answers: {}, t: 30 } }
    const m = mergeCheckins(a, b)
    expect(Object.keys(m).sort()).toEqual(['2026-12-07', '2026-12-14', '2026-12-21'])
    expect(m['2026-12-14'].answers.overall).toBe(8)
    expect(mergeCheckins({ k: { submittedAt: 's', t: 1 } }, { k: { t: 9 } }).k.submittedAt).toBe('s')
  })
  it('survives a sync conflict between two devices (mergeStates)', () => {
    const base = { workouts: [], routines: [], bodyweight: [], customEx: [], exWeights: {} }
    const phone = { ...base, _ts: 2, checkins: { '2026-12-14': { answers: full, submittedAt: 'p', t: 2 } } }
    const laptop = { ...base, _ts: 3, checkins: { '2026-12-07': { answers: full, submittedAt: 'l', t: 1 } } }
    const out = mergeStates(phone, laptop)
    expect(Object.keys(out.checkins).sort()).toEqual(['2026-12-07', '2026-12-14'])
  })
  it('lists sent check-ins newest first and compares by direction', () => {
    const S = {}
    saveCheckin(S, '2026-12-07', full)
    saveCheckin(S, '2026-12-14', { ...full, overall: 9, stress: 4 })
    S.checkins['2026-12-21'] = { answers: {}, t: 1 }   // never sent: not listed
    expect(historyOf(S).map(x => x.due)).toEqual(['2026-12-14', '2026-12-07'])
    const q = id => SCALES.find(x => x.id === id)
    expect(changeOf(q('overall'), 9, 7)).toEqual({ d: 2, tone: 'good' })
    expect(changeOf(q('stress'), 4, 3)).toEqual({ d: 1, tone: 'bad' })
    expect(changeOf(q('stress'), 3, 3)).toEqual({ d: 0, tone: null })
    expect(changeOf(q('stress'), 3, undefined)).toBe(null)
  })
})
