// Taşyürek Method: the monthly check-in — the coach's Jotform "Aylık Check-in" inside the app.
// Asked of a coached member around the turn of the month (the month's last three days and the
// next month's first three), about the month that is ending. Like the weekly one (lib/checkin.js)
// it may be put off and is asked again at the next start until it is sent.
//
// Kept in the member's own state: S.monthlyCheckins = { 'YYYY-MM': { answers, submittedAt, t } }.

export const SERVICE = { id: 'service', label: 'Hangi hizmeti alıyorsun?', options: ['Online koçluk', 'Yüz yüze özel ders', 'İkisi birden'] }
export const TENURE = { id: 'tenure', label: 'Kaç aydır benimle çalışıyorsun?', options: ['1 aydan az', '1–3 ay', '3–6 ay', '6 aydan fazla'] }
export const PROGRESS = { id: 'progress', label: 'Bu ayki ilerlemenden ne kadar memnunsun?', min: 1, max: 10, minLabel: 'Hiç memnun değilim', maxLabel: 'Çok memnunum', better: 'up' }
export const SATISFACTION = {
  id: 'sat', label: 'Aşağıdakilerden ne kadar memnunsun?', min: 1, max: 5, minLabel: 'Hiç memnun değilim', maxLabel: 'Çok memnunum',
  rows: [
    { id: 'program', label: 'Antrenman programı' },
    { id: 'nutrition', label: 'Beslenme planı' },
    { id: 'checkin', label: 'Haftalık check-in ve geri bildirim' },
    { id: 'response', label: 'Sorularına dönüş hızı' },
    { id: 'support', label: 'Motivasyon ve destek' },
  ],
}
export const NONE = 'Zorlanmadım'
export const OTHER = 'Diğer'
export const CHALLENGES = {
  id: 'challenges', label: 'Bu ay seni en çok zorlayan ne oldu?', help: 'Birden fazla seçebilirsin.',
  options: ['Zaman bulmak', 'Beslenmeye uymak', 'Motivasyon', 'Programı anlamak', 'Sakatlık veya ağrı', 'İş ve özel hayat yoğunluğu', NONE, OTHER],
}
export const CHALLENGE_OTHER = { id: 'challengeOther', label: 'Ne zorladı?' }
export const NPS = { id: 'nps', label: "Taşyürek Method'u bir arkadaşına tavsiye etme olasılığın nedir?", min: 0, max: 10, minLabel: 'Hiç', maxLabel: 'Kesinlikle', better: 'up' }
export const WISH = { id: 'wish', label: 'Neyi farklı yapmamı isterdin?', help: 'İsteğe bağlı.' }

const KEEP = 24
const pad = n => String(n).padStart(2, '0')
const at = iso => new Date(iso + 'T12:00:00')
const record = x => !!x && typeof x === 'object' && !Array.isArray(x)
const all = S => (record(S?.monthlyCheckins) ? S.monthlyCheckins : {})
const inRange = (v, q) => Number.isInteger(v) && v >= q.min && v <= q.max
const daysIn = (y, m) => new Date(y, m, 0).getDate()   // m 1–12

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
/** 'YYYY-MM' → 'Aralık 2026'. */
export const monthName = key => { const [y, m] = key.split('-').map(Number); return `${MONTHS[m - 1]} ${y}` }

export const OPEN_BEFORE = 3   // the month's last three days …
export const OPEN_AFTER = 3    // … and the next month's first three

/** The month a check-in on `today` is about, or null outside the window. */
export function monthDue(today) {
  const d = at(today), y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate()
  if (day > daysIn(y, m) - OPEN_BEFORE) return `${y}-${pad(m)}`
  if (day <= OPEN_AFTER) return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`
  return null
}

export const monthlyOf = (S, month) => (record(all(S)[month]) ? all(S)[month] : null)

/** { month, daysLeft } while the window is open and nothing sent for that month, else null. */
export function openMonthly(S, today) {
  const month = monthDue(today)
  if (!month || monthlyOf(S, month)?.submittedAt) return null
  const [y, m] = month.split('-').map(Number)
  const last = m === 12 ? `${y + 1}-01-${pad(OPEN_AFTER)}` : `${y}-${pad(m + 1)}-${pad(OPEN_AFTER)}`
  return { month, daysLeft: Math.round((at(last) - at(today)) / 86400000) + 1 }
}

/** The last answers to the two questions that rarely change, to start the next one from. */
export function lastProfile(S) {
  const h = historyOf(S)[0]
  return h ? { service: h.answers.service, tenure: h.answers.tenure } : {}
}

/** Errors by question id (Turkish), empty when the survey can be sent. */
export function monthlyErrors(a = {}) {
  const e = {}
  if (!SERVICE.options.includes(a.service)) e.service = 'Bu soru zorunlu.'
  if (!TENURE.options.includes(a.tenure)) e.tenure = 'Bu soru zorunlu.'
  if (!inRange(a.progress, PROGRESS)) e.progress = 'Bu soru zorunlu.'
  if (!SATISFACTION.rows.every(r => inRange(a.sat?.[r.id], SATISFACTION))) e.sat = 'Her satırı puanla.'
  const ch = Array.isArray(a.challenges) ? a.challenges.filter(c => CHALLENGES.options.includes(c)) : []
  if (!ch.length) e.challenges = 'En az birini seç.'
  else if (ch.includes(OTHER) && !String(a.challengeOther || '').trim()) e.challengeOther = 'Kısaca yaz.'
  if (!inRange(a.nps, NPS)) e.nps = 'Bu soru zorunlu.'
  return e
}

/** "Zorlanmadım" stands alone: picking it clears the rest, picking another clears it. */
export function toggleChallenge(list, option) {
  const cur = Array.isArray(list) ? list : []
  if (cur.includes(option)) return cur.filter(x => x !== option)
  if (option === NONE) return [NONE]
  return [...cur.filter(x => x !== NONE), option]
}

/** What is stored: known options only, numbers in range, trimmed text. */
export function cleanMonthly(a = {}) {
  const out = {}
  if (SERVICE.options.includes(a.service)) out.service = a.service
  if (TENURE.options.includes(a.tenure)) out.tenure = a.tenure
  if (inRange(a.progress, PROGRESS)) out.progress = a.progress
  const sat = {}
  for (const r of SATISFACTION.rows) if (inRange(a.sat?.[r.id], SATISFACTION)) sat[r.id] = a.sat[r.id]
  if (Object.keys(sat).length) out.sat = sat
  const ch = CHALLENGES.options.filter(o => Array.isArray(a.challenges) && a.challenges.includes(o))
  if (ch.length) out.challenges = ch.includes(NONE) ? [NONE] : ch
  if (out.challenges?.includes(OTHER) && String(a.challengeOther || '').trim()) out.challengeOther = String(a.challengeOther).trim().slice(0, 500)
  if (inRange(a.nps, NPS)) out.nps = a.nps
  if (String(a.wish || '').trim()) out.wish = String(a.wish).trim().slice(0, 2000)
  return out
}

/** Saves the month's check-in on S (a store draft); an edit keeps the first send time. */
export function saveMonthly(S, month, answers, now = new Date()) {
  if (Object.keys(monthlyErrors(answers)).length) return false
  const prev = monthlyOf(S, month)
  const next = { ...all(S), [month]: { answers: cleanMonthly(answers), submittedAt: prev?.submittedAt || now.toISOString(), t: now.getTime() } }
  const keys = Object.keys(next).sort()
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) delete next[k]
  S.monthlyCheckins = next
  return true
}

/** Two copies (sync conflict): per month, a sent one beats none, else the later edit. */
export function mergeMonthly(a, b) {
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

/** Sent monthly check-ins, newest first: [{ month, answers, submittedAt }]. */
export const historyOf = S => Object.entries(all(S))
  .filter(([k, v]) => /^\d{4}-\d{2}$/.test(k) && record(v) && v.submittedAt && record(v.answers))
  .map(([month, v]) => ({ month, answers: v.answers, submittedAt: v.submittedAt }))
  .sort((x, y) => (x.month < y.month ? 1 : -1))

/** For the coach: the month in the window now and whether it came — 'sent' | 'open' | null outside the window. */
export function monthlyStatus(S, today) {
  const month = monthDue(today)
  if (!month) return null
  return { month, status: monthlyOf(S, month)?.submittedAt ? 'sent' : 'open' }
}
