// Taşyürek Method → PT Desk. PT Desk (the coach's member, payment and application desk) cannot
// reach Firestore, so the coach panel copies one block of text and PT Desk reads it when pasted.
// The block carries only what PT Desk's board shows for each member: where they are in coaching
// (membership dates, program, last review sent), how they are training, and what needs the coach.
// Their weekly check-ins go along too, pain note and note to the coach included: that is what the
// coach reads there. The coach's own notes, reports and nutrition detail stay in the app.
import { statsOf, attentionOf } from './member-summary.js'
import { daysLeft, cleanMembership } from './membership.js'
import { historyOf, cleanSurvey } from './checkin.js'

export const PTDESK_HEAD = '=== PTDESK-SYNC v1 ==='
export const PTDESK_TAIL = '=== /PTDESK-SYNC ==='

const dateOf = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)

// The last review sent to the member (coachplan.reviews), by when it was sent.
export function lastReviewOf(reviews) {
  const list = (Array.isArray(reviews) ? reviews : []).filter(r => r && dateOf(r.sentAt))
  if (!list.length) return null
  const last = list.reduce((a, r) => (r.sentAt > a.sentAt ? r : a))
  return { at: dateOf(last.sentAt), week: last.week || null }
}

export const CHECKINS_SENT = 12     // PT Desk keeps the older ones it already has

// The newest weekly check-ins, [{ due: the Monday, at: day sent, answers }]; null when they could not
// be read, so PT Desk can tell that apart from "none" and leaves what it has alone.
export function checkinsOf(checkins) {
  if (checkins === undefined) return null
  return historyOf({ checkins }).slice(0, CHECKINS_SENT).map(c => ({ due: c.due, at: dateOf(c.submittedAt), answers: cleanSurvey(c.answers) }))
}

// members: GET /api/coach/members rows; reviews: { uid: [...] }; goals: { uid: 'Cut' … };
// checkins: { uid: S.checkins (null when the member has none) }
export function buildPtDeskExport({ members, reviews = {}, goals = {}, checkins = {}, today }) {
  return {
    app: 'Taşyürek Method', kind: 'ptdesk-sync', v: 1, at: today,
    members: (members || []).map(m => {
      const stats = statsOf(m.summary, today)
      const membership = cleanMembership(m.membership)
      const flags = attentionOf({ joined: m.joined, planAt: m.planAt, stats, targets: m.targets, membership, today })
      const rv = lastReviewOf(reviews[m.uid])
      return {
        uid: m.uid, name: m.name || '', email: m.email || '',
        joined: !!m.joined,
        goal: goals[m.uid] || '',
        program: !!m.planAt,
        membership, daysLeft: daysLeft(membership, today),
        lastReview: rv, reviewCount: (Array.isArray(reviews[m.uid]) ? reviews[m.uid] : []).length,
        lastWorkout: stats?.lastWorkout || null, lastActive: m.summary?.lastActive || null,
        workoutsWeek: stats ? stats.workoutsWeek : null, weeklyTarget: m.targets?.workoutsPerWeek || null,
        flags: flags.map(f => ({ level: f.level, text: f.text })),
        checkins: checkinsOf(checkins[m.uid])
      }
    })
  }
}

export const ptDeskText = data => `${PTDESK_HEAD}\n${JSON.stringify(data)}\n${PTDESK_TAIL}`
