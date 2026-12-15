// Taşyürek Method: the weekly check-in on the member's side (lib/checkin.js). Asked on Monday at
// the first start; "Sonra" puts it off until the next start, Monday to Wednesday. While it is open
// and not sent, Home shows a card that opens it too.
import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { fmtDate, todayISO } from '../lib/format.js'
import { openMonthly } from '../lib/monthly-checkin.js'
import { monthlySheet } from './MonthlyCheckin.jsx'
import { SCALES, PAIN, PAIN_NOTE, NOTE, openCheckin, checkinOf, weekOf, surveyErrors, saveCheckin } from '../lib/checkin.js'
import Icon from './Icon.jsx'
import { Button, TextArea } from './ui.jsx'
import './checkin.css'

const ui = () => useUI.getState()
const range = due => { const w = weekOf(due); return `${fmtDate(w.from, true)} – ${fmtDate(w.to, true)}` }

export function Scale({ q, value, error, onChange }) {
  const n = q.max - q.min + 1
  return <div className="wci-q" id={'wci-' + q.id} tabIndex={-1}>
    <div className="wci-lbl">{q.label}</div>
    <div className="wci-scale" role="radiogroup" aria-label={q.label} style={{ '--n': n }}>
      {Array.from({ length: n }, (_, i) => q.min + i).map(v =>
        <button key={v} type="button" role="radio" aria-checked={value === v} className={'wci-pt' + (value === v ? ' on' : '')} onClick={() => onChange(v)}>{v}</button>)}
    </div>
    <div className="wci-ends small dim"><span>{q.min} · {q.minLabel}</span><span>{q.max} · {q.maxLabel}</span></div>
    {error && <div className="wci-err small">{error}</div>}
  </div>
}

function CheckinForm({ due, close }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const prev = checkinOf(S, due)
  const [a, setA] = useState(() => ({ ...(prev?.answers || {}) }))
  const [errors, setErrors] = useState({})
  const [sent, setSent] = useState(false)
  const set = (id, v) => { setA(o => ({ ...o, [id]: v })); setErrors(e => { const n = { ...e }; delete n[id]; return n }) }

  const send = () => {
    const errs = surveyErrors(a)
    setErrors(errs)
    if (Object.keys(errs).length) {
      const first = [...SCALES.map(q => q.id), PAIN.id, PAIN_NOTE.id].find(id => errs[id])
      requestAnimationFrame(() => { const el = document.getElementById('wci-' + first); el?.scrollIntoView?.({ block: 'center' }); el?.focus?.() })
      return
    }
    let ok = false
    update(s => { ok = saveCheckin(s, due, a) })
    if (ok) setSent(true)
  }

  if (sent) return <div className="wci">
    <div className="wci-head"><span className="lbl2">CHECK-IN · {range(due)}</span></div>
    <h3>Check-in gönderildi</h3>
    <p style={{ lineHeight: 1.5 }}>Check-in'in koçuna ulaştı. Koçun haftanı inceleyip sana dönecek.</p>
    <Button variant="primary" onClick={close}>Tamam</Button>
  </div>

  return <div className="wci">
    <div className="wci-head"><span className="lbl2">CHECK-IN · {range(due)}</span></div>
    <h3>Haftalık check-in</h3>
    <div className="small muted" style={{ marginBottom: 6, lineHeight: 1.45 }}>Geçen haftanı birkaç soruyla anlat. Koçun haftalık değerlendirmeni buna göre hazırlar. Yaklaşık bir dakika sürer.</div>
    {prev?.submittedAt && <div className="small wci-note">Bu check-in gönderildi. Değiştirip tekrar gönderirsen koçun güncel hâlini görür.</div>}

    {SCALES.map(q => <Scale key={q.id} q={q} value={a[q.id]} error={errors[q.id]} onChange={v => set(q.id, v)} />)}

    <div className="wci-q" id={'wci-' + PAIN.id} tabIndex={-1}>
      <div className="wci-lbl">{PAIN.label}</div>
      <div className="wci-scale" role="radiogroup" aria-label={PAIN.label} style={{ '--n': 2 }}>
        {PAIN.options.map(o => <button key={o} type="button" role="radio" aria-checked={a.pain === o}
          className={'wci-pt' + (a.pain === o ? ' on' : '')} onClick={() => set('pain', o)}>{o}</button>)}
      </div>
      {errors.pain && <div className="wci-err small">{errors.pain}</div>}
    </div>
    {a.pain === 'Var' && <div className="wci-q" id={'wci-' + PAIN_NOTE.id} tabIndex={-1}>
      <div className="wci-lbl">{PAIN_NOTE.label}</div>
      <TextArea rows={3} value={a.painNote || ''} maxLength={1000} onChange={e => set('painNote', e.target.value)} />
      {errors.painNote && <div className="wci-err small">{errors.painNote}</div>}
    </div>}
    <div className="wci-q">
      <div className="wci-lbl">{NOTE.label}</div>
      <div className="small dim" style={{ marginBottom: 6 }}>{NOTE.help}</div>
      <TextArea rows={3} value={a.note || ''} maxLength={2000} onChange={e => set('note', e.target.value)} />
    </div>

    <Button variant="primary" icon="checkCircle" onClick={send}>{prev?.submittedAt ? 'Güncelle' : 'Gönder'}</Button>
    <div style={{ height: 8 }} />
    <Button variant="ghost" className="dim" onClick={close}>{prev?.submittedAt ? 'Kapat' : 'Sonra'}</Button>
  </div>
}

export const checkinSheet = due => ui().openSheet(close => <CheckinForm due={due} close={close} />)

// Once per start of the app: an open check-in not sent yet opens by itself (the weekly one first,
// else the monthly one). "Sonra" closes it
// until the next start (the Home card stays).
let asked = false
export function maybeAskCheckin() {
  if (asked) return
  const st = useStore.getState()
  if (!st.ready || !st.user || st.user.admin) return
  const open = openCheckin(st.S, todayISO())
  asked = true
  if (open) { checkinSheet(open.due); return }
  // No weekly one waiting: the monthly one, if its window is open (components/MonthlyCheckin.jsx).
  const month = openMonthly(st.S, todayISO())
  if (month) monthlySheet(month.month)
}
export const _resetAsked = () => { asked = false }   // tests

export default function CheckinCard() {
  const S = useStore(s => s.S)
  const open = openCheckin(S, todayISO())
  if (!open) return null
  const left = open.daysLeft === 3 ? 'Bugün check-in günün' : `Check-in'in bekliyor · ${open.daysLeft} gün kaldı`
  return <div className="card" style={{ boxShadow: 'inset 0 0 0 1.5px var(--acc)' }}>
    <div className="row" style={{ gap: 9, marginBottom: 10 }}>
      <span className="lrow-i" style={{ background: 'var(--acc)', color: 'var(--on-acc)' }}><Icon name="clipboard" /></span>
      <div><div className="lbl2">{left}</div><div className="ttl">Haftalık check-in</div></div>
    </div>
    <div className="small muted" style={{ marginBottom: 10, lineHeight: 1.45 }}>{range(open.due)} haftan nasıl geçti? Koçun değerlendirmeni buna göre hazırlar.</div>
    <Button size="sm" variant="tinted" onClick={() => checkinSheet(open.due)}>Check-in'e başla</Button>
  </div>
}
