// Taşyürek Method: the monthly check-in on the member's side (lib/monthly-checkin.js) — the coach's
// Jotform "Aylık Check-in" in the app. Opens by itself at a start in its window when no weekly
// check-in is waiting (components/Checkin.jsx maybeAskCheckin); Home shows a card meanwhile.
import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { todayISO } from '../lib/format.js'
import {
  SERVICE, TENURE, PROGRESS, SATISFACTION, CHALLENGES, CHALLENGE_OTHER, NPS, WISH, OTHER,
  openMonthly, monthlyOf, monthName, lastProfile, monthlyErrors, toggleChallenge, saveMonthly,
} from '../lib/monthly-checkin.js'
import { Scale } from './Checkin.jsx'
import Icon from './Icon.jsx'
import { Button, TextArea } from './ui.jsx'
import './checkin.css'

const ui = () => useUI.getState()
const ORDER = [SERVICE.id, TENURE.id, PROGRESS.id, SATISFACTION.id, CHALLENGES.id, CHALLENGE_OTHER.id, NPS.id]

function Choice({ q, value, error, onChange }) {
  return <div className="wci-q" id={'wci-' + q.id} tabIndex={-1}>
    <div className="wci-lbl">{q.label}</div>
    <div className="wci-list" role="radiogroup" aria-label={q.label}>
      {q.options.map(o => <button key={o} type="button" role="radio" aria-checked={value === o}
        className={'wci-opt' + (value === o ? ' on' : '')} onClick={() => onChange(o)}>{o}</button>)}
    </div>
    {error && <div className="wci-err small">{error}</div>}
  </div>
}

function Form({ month, close }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const prev = monthlyOf(S, month)
  const [a, setA] = useState(() => ({ ...lastProfile(S), ...(prev?.answers || {}) }))
  const [errors, setErrors] = useState({})
  const [sent, setSent] = useState(false)
  const set = (id, v) => { setA(o => ({ ...o, [id]: v })); setErrors(e => { const n = { ...e }; delete n[id]; return n }) }
  const head = <div className="wci-head"><span className="lbl2">AYLIK CHECK-IN · {monthName(month).toLocaleUpperCase('tr-TR')}</span></div>

  const send = () => {
    const errs = monthlyErrors(a)
    setErrors(errs)
    if (Object.keys(errs).length) {
      const first = ORDER.find(id => errs[id])
      requestAnimationFrame(() => { const el = document.getElementById('wci-' + first); el?.scrollIntoView?.({ block: 'center' }); el?.focus?.() })
      return
    }
    let ok = false
    update(s => { ok = saveMonthly(s, month, a) })
    if (ok) setSent(true)
  }

  if (sent) return <div className="wci">
    {head}
    <h3>Aylık check-in gönderildi</h3>
    <p style={{ lineHeight: 1.5 }}>Teşekkürler. Cevapların koçuna ulaştı; koçluğu bir sonraki aya göre düzenlerken bunları kullanacak.</p>
    <Button variant="primary" onClick={close}>Tamam</Button>
  </div>

  const ch = Array.isArray(a.challenges) ? a.challenges : []
  return <div className="wci">
    {head}
    <h3>Aylık check-in</h3>
    <div className="small muted" style={{ marginBottom: 6, lineHeight: 1.45 }}>{monthName(month)} ayını ve koçluğu değerlendir. İki dakika sürer; cevapların yalnız koçuna gider.</div>
    {prev?.submittedAt && <div className="small wci-note">Bu ayın check-in'i gönderildi. Değiştirip tekrar gönderirsen koçun güncel hâlini görür.</div>}

    <Choice q={SERVICE} value={a.service} error={errors.service} onChange={v => set('service', v)} />
    <Choice q={TENURE} value={a.tenure} error={errors.tenure} onChange={v => set('tenure', v)} />
    <Scale q={PROGRESS} value={a.progress} error={errors.progress} onChange={v => set('progress', v)} />

    <div className="wci-q" id={'wci-' + SATISFACTION.id} tabIndex={-1}>
      <div className="wci-lbl">{SATISFACTION.label}</div>
      <div className="small dim" style={{ marginBottom: 8 }}>1 · {SATISFACTION.minLabel} — 5 · {SATISFACTION.maxLabel}</div>
      {SATISFACTION.rows.map(r => <div key={r.id} className="wci-row">
        <div className="small" style={{ marginBottom: 5 }}>{r.label}</div>
        <div className="wci-scale" role="radiogroup" aria-label={r.label} style={{ '--n': 5 }}>
          {[1, 2, 3, 4, 5].map(v => <button key={v} type="button" role="radio" aria-checked={a.sat?.[r.id] === v}
            className={'wci-pt' + (a.sat?.[r.id] === v ? ' on' : '')} onClick={() => set('sat', { ...(a.sat || {}), [r.id]: v })}>{v}</button>)}
        </div>
      </div>)}
      {errors.sat && <div className="wci-err small">{errors.sat}</div>}
    </div>

    <div className="wci-q" id={'wci-' + CHALLENGES.id} tabIndex={-1}>
      <div className="wci-lbl">{CHALLENGES.label}</div>
      <div className="small dim" style={{ marginBottom: 8 }}>{CHALLENGES.help}</div>
      <div className="wci-list" role="group" aria-label={CHALLENGES.label}>
        {CHALLENGES.options.map(o => <button key={o} type="button" aria-pressed={ch.includes(o)}
          className={'wci-opt' + (ch.includes(o) ? ' on' : '')} onClick={() => set('challenges', toggleChallenge(ch, o))}>
          {ch.includes(o) && <Icon name="checkCircle" />}{o}</button>)}
      </div>
      {errors.challenges && <div className="wci-err small">{errors.challenges}</div>}
    </div>
    {ch.includes(OTHER) && <div className="wci-q" id={'wci-' + CHALLENGE_OTHER.id} tabIndex={-1}>
      <div className="wci-lbl">{CHALLENGE_OTHER.label}</div>
      <TextArea rows={2} value={a.challengeOther || ''} maxLength={500} onChange={e => set('challengeOther', e.target.value)} />
      {errors.challengeOther && <div className="wci-err small">{errors.challengeOther}</div>}
    </div>}

    <Scale q={NPS} value={a.nps} error={errors.nps} onChange={v => set('nps', v)} />

    <div className="wci-q">
      <div className="wci-lbl">{WISH.label}</div>
      <div className="small dim" style={{ marginBottom: 6 }}>{WISH.help}</div>
      <TextArea rows={3} value={a.wish || ''} maxLength={2000} onChange={e => set('wish', e.target.value)} />
    </div>

    <Button variant="primary" icon="checkCircle" onClick={send}>{prev?.submittedAt ? 'Güncelle' : 'Gönder'}</Button>
    <div style={{ height: 8 }} />
    <Button variant="ghost" className="dim" onClick={close}>{prev?.submittedAt ? 'Kapat' : 'Sonra'}</Button>
  </div>
}

export const monthlySheet = month => ui().openSheet(close => <Form month={month} close={close} />)

export default function MonthlyCheckinCard() {
  const S = useStore(s => s.S)
  const open = openMonthly(S, todayISO())
  if (!open) return null
  return <div className="card" style={{ boxShadow: 'inset 0 0 0 1.5px var(--acc)' }}>
    <div className="row" style={{ gap: 9, marginBottom: 10 }}>
      <span className="lrow-i" style={{ background: 'var(--acc)', color: 'var(--on-acc)' }}><Icon name="clipboard" /></span>
      <div><div className="lbl2">{open.daysLeft > 1 ? `${open.daysLeft} gün kaldı` : 'Bugün son gün'}</div><div className="ttl">Aylık check-in · {monthName(open.month)}</div></div>
    </div>
    <div className="small muted" style={{ marginBottom: 10, lineHeight: 1.45 }}>Ayını ve koçluğu değerlendir; koçun bir sonraki ayı buna göre planlar.</div>
    <Button size="sm" variant="tinted" onClick={() => monthlySheet(open.month)}>Aylık check-in'e başla</Button>
  </div>
}
