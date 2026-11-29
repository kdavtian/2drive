import { ReactNode, useEffect, useState } from 'react'
import type { Summary } from '../calc'
import type { Dict } from '../i18n'
import { useLang } from '../i18n'
import { LangSwitch } from '../App'

export function TopBar({ title, back, right }: { title?: ReactNode; back?: string; right?: ReactNode }) {
  const [t] = useLang()
  return (
    <header className="bar">
      {back !== undefined && <a className="btn" href={'#/' + back} aria-label={t.back}>‹</a>}
      <h1>{title ?? <span className="logo">2<b>drive</b></span>}</h1>
      {right}
      <LangSwitch />
    </header>
  )
}

export function statusText(t: Dict, s: Summary) {
  switch (s.status) {
    case 'late': return t.lateDays(s.daysLate)
    case 'due': return t.dueToday
    case 'ahead': return s.daysAhead > 0 ? t.aheadDays(s.daysAhead) : t.ahead
    case 'ok': return t.onTrack
    case 'done': return t.done
    case 'cancelled': return t.cancelled
  }
}

export function StatusBadge({ s }: { s: Summary }) {
  const [t] = useLang()
  return <span className={'badge b-' + s.status}>{statusText(t, s)}</span>
}

export function Progress({ v }: { v: number }) {
  return <div className="bar-p" role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.max(0, Math.min(100, v * 100))}%` }} /></div>
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', f)
    const o = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', f); document.body.style.overflow = o }
  }, [onClose])
  return (
    <div className="scrim" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>{title}</h2>
          <button className="iconbtn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Two-step delete button (no browser confirm dialogs). */
export function DeleteBtn({ onConfirm, label }: { onConfirm: () => void; label?: string }) {
  const [t] = useLang()
  const [ask, setAsk] = useState(false)
  if (!ask) return <button className="iconbtn" aria-label={label ?? t.delete} onClick={() => setAsk(true)}>🗑</button>
  return (
    <span style={{ display: 'inline-flex', gap: 4 }}>
      <button className="btn btn-x" style={{ minHeight: 36, padding: '6px 10px' }} onClick={() => { setAsk(false); onConfirm() }}>{t.delete}</button>
      <button className="btn btn-g" style={{ minHeight: 36, padding: '6px 10px' }} onClick={() => setAsk(false)}>{t.no}</button>
    </span>
  )
}

const MONTHS: Record<string, string[]> = {
  hy: ['հունվ.', 'փետր.', 'մարտ', 'ապր.', 'մայիս', 'հունիս', 'հուլիս', 'օգոստ.', 'սեպտ.', 'հոկտ.', 'նոյ.', 'դեկտ.'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}
export const fmtDate = (s: string | null | undefined, lang: string) => {
  if (!s) return '—'
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return `${d} ${(MONTHS[lang] ?? MONTHS.en)[m - 1]} ${y}`
}
export const fmtShort = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-')
  return `${d}.${m}.${y.slice(2)}`
}

export const telHref = (p: string) => 'tel:' + p.replace(/[^\d+]/g, '')
export const waHref = (p: string, text?: string) => {
  let n = p.replace(/\D/g, '')
  if (n.startsWith('0')) n = '374' + n.slice(1)
  return `https://wa.me/${n}${text ? '?text=' + encodeURIComponent(text) : ''}`
}
