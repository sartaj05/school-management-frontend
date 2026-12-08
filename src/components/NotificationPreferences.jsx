import { BellRing, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import { schoolApi } from '../lib/api'

const DEFAULTS = {
  enabled: true,
  attendance_alerts: true,
  fee_alerts: true,
  timetable_alerts: true,
  service_request_alerts: true,
  exam_alerts: true,
  calendar_alerts: true,
  pickup_alerts: true,
  teacher_schedule_alerts: true,
  channel: 'whatsapp',
}

export default function NotificationPreferences() {
  const [preferences, setPreferences] = useState(DEFAULTS)
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    schoolApi.notificationPreferences()
      .then(result => {
        if (active) setPreferences({ ...DEFAULTS, ...(result.data || {}) })
      })
      .catch(requestError => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [])

  function update(name, value) {
    setPreferences(current => ({ ...current, [name]: value }))
    setNotice('')
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await schoolApi.saveNotificationPreferences(preferences)
      setPreferences(current => ({ ...current, ...(result.data || {}) }))
      setNotice(result.message || 'Notification preferences saved.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  return <section className="data-panel notification-preferences">
    <div className="panel-title"><div><span>Personal delivery settings</span><h2>Automated alert preferences</h2></div><BellRing /></div>
    <p className="field-help">Choose which school updates reach your account and the preferred delivery channel.</p>
    {busy ? <div className="history-loading">Loading notification preferences…</div> : <form className="notification-preferences-form" onSubmit={save}>
      <div className="notification-toggle-grid">
      <label className="accessibility-check"><input type="checkbox" checked={preferences.enabled} onChange={event => update('enabled', event.target.checked)} />Receive automated alerts</label>
      <label className="accessibility-check"><input type="checkbox" checked={preferences.attendance_alerts} onChange={event => update('attendance_alerts', event.target.checked)} />Attendance alerts</label>
      <label className="accessibility-check"><input type="checkbox" checked={preferences.fee_alerts} onChange={event => update('fee_alerts', event.target.checked)} />Fee due and overdue alerts</label>
      <label className="accessibility-check"><input type="checkbox" checked={preferences.timetable_alerts} onChange={event => update('timetable_alerts', event.target.checked)} />Timetable changes</label>
      <label className="accessibility-check"><input type="checkbox" checked={preferences.service_request_alerts} onChange={event => update('service_request_alerts', event.target.checked)} />Service-request updates and reminders</label>
      <label className="accessibility-check"><input type="checkbox" checked={preferences.exam_alerts} onChange={event => update('exam_alerts', event.target.checked)} />Exam announcements</label>
      <label className="accessibility-check"><input type="checkbox" checked={preferences.calendar_alerts} onChange={event => update('calendar_alerts', event.target.checked)} />School calendar announcements and changes</label>
      <label className="accessibility-check"><input type="checkbox" checked={preferences.pickup_alerts} onChange={event => update('pickup_alerts', event.target.checked)} />Pickup pass updates</label>
      <label className="accessibility-check"><input type="checkbox" checked={preferences.teacher_schedule_alerts} onChange={event => update('teacher_schedule_alerts', event.target.checked)} />Teacher schedule and cover updates</label>
      </div>
      <label>Preferred delivery channel<select value={preferences.channel} onChange={event => update('channel', event.target.value)}><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="push">Mobile push</option><option value="portal">Portal inbox</option></select></label>
      <div className="notification-preferences-actions"><button className="button button-small" disabled={saving}><Save size={16} />{saving ? 'Saving…' : 'Save preferences'}</button></div>
    </form>}
    {error && <div className="form-error" role="alert">{error}</div>}
    {notice && <div className="success-notice" role="status">{notice}</div>}
  </section>
}
