import { useEffect, useState } from 'react'
import { api } from '../lib/api'

export default function DemoRequestInbox() {
  const [requests, setRequests] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)

  useEffect(() => {
    let active = true
    api('/public/demo-requests')
      .then(result => { if (active) setRequests(result.requests || []) })
      .catch(requestError => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [])

  return <section className="data-panel">
    <div className="panel-title"><div><span>Sales leads</span><h2>Demo requests</h2></div><b>{requests.length} recent</b></div>
    {busy ? <p className="field-help">Loading demo requests…</p> : error ? <div className="form-error">{error}</div> : requests.length === 0 ? <p className="field-help">No demo requests yet. New requests from the public contact page appear here.</p> : <div className="data-table-wrap"><table className="data-table"><thead><tr><th>School</th><th>Contact</th><th>Role</th><th>Phone</th><th>Request</th><th>Received</th></tr></thead><tbody>{requests.map(item => <tr key={item.id}><td>{item.school_name}</td><td><b>{item.name}</b><br/><a href={`mailto:${item.email}`}>{item.email}</a></td><td>{item.role}</td><td>{item.phone || '—'}</td><td>{item.message || 'Guided product demo'}</td><td>{item.created_at ? new Date(item.created_at).toLocaleString() : '—'}</td></tr>)}</tbody></table></div>}
  </section>
}
