import { useCallback, useEffect, useState } from 'react'
import { Bell, CheckCheck, ExternalLink, RefreshCw } from 'lucide-react'
import { schoolApi } from '../lib/api'
import './PlatformAlerts.css'

const destinations = {
  demo_request: ['demoRequests', 'Open demo requests'],
  subscription_payment_failed: ['subscriptionPayments', 'Open subscription payments'],
  trial_expiring: ['schools', 'Open schools'],
  service_health: ['maintenance', 'Open maintenance'],
}

export default function PlatformAlerts({ onNavigate }) {
  const [alerts, setAlerts] = useState([])
  const [status, setStatus] = useState('all')
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async (nextStatus = status) => {
    setError('')
    try {
      const result = await schoolApi.platformAlerts(nextStatus)
      setAlerts(result.data || [])
      setUnreadCount(result.unread_count || 0)
    } catch (requestError) {
      setError(requestError.message || 'Could not load platform alerts.')
    } finally { setLoading(false) }
  }, [status])

  useEffect(() => {
    const initialLoad = window.setTimeout(() => { void load('all') }, 0)
    const timer = setInterval(() => { if (!document.hidden) load() }, 60000)
    return () => { window.clearTimeout(initialLoad); clearInterval(timer) }
  }, [load])

  async function markRead(id) {
    setBusy(id)
    try { await schoolApi.markPlatformAlertRead(id); await load() }
    catch (requestError) { setError(requestError.message) }
    finally { setBusy(null) }
  }

  async function markAllRead() {
    setBusy('all')
    try { await schoolApi.markAllPlatformAlertsRead(); await load() }
    catch (requestError) { setError(requestError.message) }
    finally { setBusy(null) }
  }

  async function selectStatus(value) { setStatus(value); await load(value) }

  return <section className="data-panel platform-alerts">
    <div className="panel-title"><div><span>Platform operations</span><h2>Super Admin alerts</h2><p>Demo requests, subscription risks, trial expiries, and service health.</p></div>
      <div className="platform-alert-actions"><b>{unreadCount} unread</b><button className="refresh-button" onClick={() => load()} disabled={loading}><RefreshCw size={15}/>Refresh</button>{unreadCount > 0 && <button className="button button-small" onClick={markAllRead} disabled={busy === 'all'}><CheckCheck size={15}/>Mark all read</button>}</div>
    </div>
    <div className="platform-alert-filters">{['all', 'unread', 'read'].map(value => <button key={value} className={status === value ? 'active' : ''} onClick={() => selectStatus(value)}>{value}</button>)}</div>
    {error && <div className="form-error" role="alert">{error}</div>}
    {loading && alerts.length === 0 ? <div className="history-loading">Loading alerts…</div> : alerts.length === 0 ? <div className="empty-state"><Bell/><h3>No platform alerts</h3><p>New leads, payment failures, trial expiries, and worker errors will appear here.</p></div> :
      <div className="platform-alert-list">{alerts.map(alert => {
        const [page, label] = destinations[alert.alert_type] || ['overview', 'Open overview']
        return <article key={alert.id} className={`${alert.is_read ? 'read' : 'unread'} severity-${alert.severity}`}>
          <span className="platform-alert-indicator"/><div className="platform-alert-content"><div className="platform-alert-title"><b>{alert.title}</b><span>{alert.severity}</span>{!alert.is_read && <em>New</em>}</div><p>{alert.message}</p><small>{alert.school_name ? `${alert.school_name} · ` : ''}{alert.created_at ? new Date(alert.created_at).toLocaleString() : ''}</small>
            <div className="platform-alert-row-actions"><button className="button button-small button-ghost" onClick={() => onNavigate?.(page)}><ExternalLink size={14}/>{label}</button>{!alert.is_read && <button className="button button-small button-ghost" onClick={() => markRead(alert.id)} disabled={busy === alert.id}>{busy === alert.id ? 'Saving…' : 'Mark read'}</button>}</div>
          </div>
        </article>
      })}</div>}
  </section>
}
