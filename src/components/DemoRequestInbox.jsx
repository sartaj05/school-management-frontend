import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import './DemoRequestInbox.css'

export default function DemoRequestInbox() {
  const [requests, setRequests] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)

  async function removeRequest(item) {
    if (!window.confirm(`Delete demo request from ${item.school_name}?`)) return
    try {
      await api(`/public/demo-requests/${item.id}`, { method: 'DELETE' })
      setRequests(current => current.filter(row => row.id !== item.id))
    } catch (requestError) { setError(requestError.message) }
  }

  useEffect(() => {
    let active = true
    api('/public/demo-requests')
      .then(result => { if (active) setRequests(result.requests || []) })
      .catch(requestError => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [])

  return <section className="data-panel demo-request-inbox">
    <div className="panel-title"><div><span>Sales leads</span><h2>Demo requests</h2></div><b>{requests.length} recent</b></div>
    {busy ? <p className="field-help">Loading demo requests…</p> : error ? <div className="form-error" role="alert">{error}</div> : requests.length === 0 ? <p className="field-help">No demo requests yet. New requests from the public contact page appear here.</p> : <div className="table-wrap data-table-wrap"><table className="data-table"><thead><tr><th>School</th><th>Segment</th><th>Contact</th><th>Role</th><th>Phone</th><th>Request</th><th>Received</th><th>Privacy</th></tr></thead><tbody>{requests.map(item => <tr key={item.id}><td>{item.school_name}</td><td>{[item.school_type === 'not_specified' ? '' : item.school_type, item.student_count_band === 'not_specified' ? '' : item.student_count_band?.replaceAll('_', ' '), item.region].filter(Boolean).join(' · ') || 'Not specified'}</td><td><b>{item.name}</b><br/><a href={`mailto:${item.email}`}>{item.email}</a></td><td>{item.role}</td><td>{item.phone || '—'}</td><td>{item.message || 'Guided product demo'}</td><td>{item.created_at ? new Date(item.created_at).toLocaleString() : '—'}</td><td><button type="button" className="button button-ghost button-small" onClick={() => removeRequest(item)}>Delete</button></td></tr>)}</tbody></table></div>}
  </section>
}
