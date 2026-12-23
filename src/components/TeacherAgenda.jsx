import { CalendarCheck, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { schoolApi } from '../lib/api'

const isoDay = value => value.toISOString().slice(0, 10)
const shortDate = value => value ? new Date(value).toLocaleDateString() : '—'

export default function TeacherAgenda() {
  const [from, setFrom] = useState(() => isoDay(new Date()))
  const [to, setTo] = useState(() => { const day = new Date(); day.setDate(day.getDate() + 30); return isoDay(day) })
  const [kind, setKind] = useState('all')
  const [agenda, setAgenda] = useState([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    await Promise.resolve()
    setBusy(true); setError('')
    try { const result = await schoolApi.teacherAgenda(from, to); setAgenda(result.agenda || []); }
    catch (failure) { setError(failure.message || 'Could not load your schedule.') }
    finally { setBusy(false) }
  }, [from, to])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const visible = agenda.filter(item => kind === 'all' || item.type === kind)
  return <section className="data-panel portal-action-panel teacher-agenda">
    <div className="panel-title"><div><span>Teaching schedule and school calendar</span><h2>My agenda</h2></div><b>{visible.length} items</b></div>
    <div className="portal-agenda-controls"><label>From<input type="date" value={from} max={to} onChange={event => setFrom(event.target.value)}/></label><label>To<input type="date" value={to} min={from} onChange={event => setTo(event.target.value)}/></label><label>Show<select value={kind} onChange={event => setKind(event.target.value)}><option value="all">All items</option><option value="lesson">My lessons</option><option value="cover">Cover lessons</option><option value="event">Events</option><option value="holiday">Holidays</option><option value="meeting">Meetings</option><option value="activity">Activities</option></select></label><button className="button button-small" onClick={load} disabled={busy}><RefreshCw size={15}/>Refresh</button></div>
    {error && <div className="form-error">{error}</div>}
    {busy ? <div className="loading-grid"><i/><i/><i/></div> : !visible.length ? <div className="empty-state"><CalendarCheck/><h3>No agenda items</h3><p>No lessons, cover assignments, or staff events match this date range.</p></div> : <div className="table-wrap"><table><thead><tr><th>Date</th><th>Time</th><th>Type</th><th>Schedule</th><th>Details</th></tr></thead><tbody>{visible.map((item,index)=>{
      const day = item.date || item.lesson_date || item.starts_at?.slice(0,10)
      const title = item.type === 'lesson' || item.type === 'cover' ? item.subject_name : item.title
      const details = item.type === 'lesson' || item.type === 'cover'
        ? [`${item.class_name || ''} ${item.section || ''}`.trim(), item.type === 'cover' ? `Covering ${item.absent_teacher || 'colleague'}` : '', item.room && `Room ${item.room}`].filter(Boolean).join(' · ')
        : [item.location, item.description].filter(Boolean).join(' · ')
      const time = item.start_time || (item.all_day ? 'All day' : item.starts_at?.slice(11,16)) || '—'
      return <tr key={`${item.type}-${item.id || day}-${index}`}><td>{shortDate(day)}</td><td>{time}{item.end_time ? ` – ${item.end_time}` : ''}</td><td>{item.type}</td><td><b>{title || item.type}</b></td><td>{details || '—'}</td></tr>
    })}</tbody></table></div>}
  </section>
}
