// Taşyürek Method: the weekly check-in — a short survey about the week that ended, asked of a
// coached member on Monday. It may be put off ("Sonra"); it is asked again at the next start
// until it is sent, Monday to Wednesday. After Wednesday that week's check-in is missed.
//
// Kept in the member's own state (S.checkins), so it syncs like the rest of their data and the
// coach reads it with the member (no new Firestore collection, no rule change):
//   S.checkins = { 'YYYY-MM-DD' (the Monday): { answers, submittedAt: ISO, t: ms } }
// The week it is about is the seven days before that Monday.

export const SCALES = [
  { id: 'overall', label: 'Haftan nasıl geçti?', min: 1, max: 10, minLabel: 'Çok kötü', maxLabel: 'Çok iyi', better: 'up' },
  { id: 'energy', label: 'Enerjin', min: 1, max: 5, minLabel: 'Çok düşük', maxLabel: 'Çok yüksek', better: 'up' },
  { id: 'sleepQuality', label: 'Uyku kaliten', min: 1, max: 5, minLabel: 'Çok kötü', maxLabel: 'Çok iyi', better: 'up' },
  { id: 'hunger', label: 'Açlık', min: 1, max: 5, minLabel: 'Hiç aç değildim', maxLabel: 'Sürekli açtım', better: 'down' },
  { id: 'performance', label: 'Antrenman performansın', min: 1, max: 5, minLabel: 'Çok kötü', maxLabel: 'Çok iyi', better: 'up' },
  { id: 'adherence', label: 'Beslenmeye uymak ne kadar zordu?', min: 1, max: 5, minLabel: 'Çok kolay', maxLabel: 'Çok zor', better: 'down' },
  { id: 'stress', label: 'Stres', min: 1, max: 5, minLabel: 'Çok düşük', maxLabel: 'Çok yüksek', better: 'down' },
]
export const PAIN = { id: 'pain', label: 'Ağrın ya da sakatlığın var mı?', options: ['Yok', 'Var'] }
export const PAIN_NOTE = { id: 'painNote', label: 'Nerede, nasıl? Ne zamandır?' }
export const NOTE = { id: 'note', label: 'Koçuna notun', help: 'İsteğe bağlı: zorlandığın ya da sormak istediğin bir şey.' }

export const WINDOW_DAYS = 3        // Monday, Tuesday, Wednesday
const KEEP = 52                     // a year of check-ins is plenty (about 300 bytes each)

const pad = n => String(n).padStart(2, '0')
const isoLocal = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const at = iso => new Date(iso + 'T12:00:00')
const addDays = (iso, n) => { const d = at(iso); d.setDate(d.getDate() + n); return isoLocal(d) }

/** The Monday of the week `iso` falls in (weeks run Monday to Sunday). */
export function mondayOf(iso) {
  const d = at(iso)
  return addDays(iso, -((d.getDay() + 6) % 7))
}

/** The week a check-in is about: the seven days before its Monday. */
export const weekOf = due => ({ from: addDays(due, -7), to: addDays(due, -1) })

const record = x => !!x && typeof x === 'object' && !Array.isArray(x)
const all = S => (record(S?.checkins) ? S.checkins : {})

/** The check-in of `due`, if there is one. */
export const checkinOf = (S, due) => (record(all(S)[due]) ? all(S)[due] : null)

/**
 * What today asks: { due, daysLeft } while this week's check-in is open and not sent, else null.
 * daysLeft counts today: Monday 3, Tuesday 2, Wednesday 1.
 */
export function openCheckin(S, today) {
  const due = mondayOf(today)
  const off = Math.round((at(today) - at(due)) / 86400000)
  if (off < 0 || off >= WINDOW_DAYS) return null
  if (checkinOf(S, due)?.submittedAt) return null
  return { due, daysLeft: WINDOW_DAYS - off }
}

/** Errors by question id (Turkish), empty when the survey can be sent. */
export function surveyErrors(a = {}) {
  const e = {}
  for (const q of SCALES) {
    const v = a[q.id]
    if (!(Number.isInteger(v) && v >= q.min && v <= q.max)) e[q.id] = 'Bu soru zorunlu.'
  }
  if (!PAIN.options.includes(a.pain)) e.pain = 'Bu soru zorunlu.'
  else if (a.pain === 'Var' && !String(a.painNote || '').trim()) e.painNote = 'Kısaca nerede ve nasıl olduğunu yaz.'
  return e
}

/** What is stored: the scales as numbers, the pain note only when there is pain, trimmed text. */
export function cleanSurvey(a = {}) {
  const out = {}
  for (const q of SCALES) if (Number.isInteger(a[q.id]) && a[q.id] >= q.min && a[q.id] <= q.max) out[q.id] = a[q.id]
  if (PAIN.options.includes(a.pain)) out.pain = a.pain
  if (a.pain === 'Var' && String(a.painNote || '').trim()) out.painNote = String(a.painNote).trim().slice(0, 1000)
  if (String(a.note || '').trim()) out.note = String(a.note).trim().slice(0, 2000)
  return out
}

/**
 * Saves the check-in of `due` on S (a store draft). Sending again (from another device, or an
 * edit) keeps the first send time. Returns false when the answers are not complete.
 */
export function saveCheckin(S, due, answers, now = new Date()) {
  if (Object.keys(surveyErrors(answers)).length) return false
  const prev = checkinOf(S, due)
  const next = { ...all(S), [due]: { answers: cleanSurvey(answers), submittedAt: prev?.submittedAt || now.toISOString(), t: now.getTime() } }
  const keys = Object.keys(next).sort()
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) delete next[k]
  S.checkins = next
  return true
}

/** Two copies of S.checkins (sync conflict): per week, a sent one beats none, else the later edit. */
export function mergeCheckins(a, b) {
  const A = record(a) ? a : {}, B = record(b) ? b : {}
  const out = {}
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const x = record(A[k]) ? A[k] : null, y = record(B[k]) ? B[k] : null
    if (!x || !y) { out[k] = JSON.parse(JSON.stringify(x || y)); continue }
    const pick = !!x.submittedAt !== !!y.submittedAt ? (x.submittedAt ? x : y) : (y.t || 0) > (x.t || 0) ? y : x
    out[k] = JSON.parse(JSON.stringify(pick))
  }
  return out
}

/** Sent check-ins, newest first: [{ due, answers, submittedAt }]. */
export const historyOf = S => Object.entries(all(S))
  .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && record(v) && v.submittedAt && record(v.answers))
  .map(([due, v]) => ({ due, answers: v.answers, submittedAt: v.submittedAt }))
  .sort((x, y) => (x.due < y.due ? 1 : -1))

/**
 * For the coach: where this week's check-in stands — 'sent' | 'open' (window still open) |
 * 'missed' (window over, not sent).
 */
export function statusOf(S, today) {
  const due = mondayOf(today)
  if (checkinOf(S, due)?.submittedAt) return { due, status: 'sent' }
  return { due, status: openCheckin(S, today) ? 'open' : 'missed' }
}

/** Change of one scale against the previous check-in: { d, tone: 'good'|'bad'|null } or null. */
export function changeOf(q, cur, prev) {
  if (!Number.isInteger(cur) || !Number.isInteger(prev)) return null
  const d = cur - prev
  if (!d) return { d, tone: null }
  const good = q.better === 'up' ? d > 0 : d < 0
  return { d, tone: good ? 'good' : 'bad' }
}
