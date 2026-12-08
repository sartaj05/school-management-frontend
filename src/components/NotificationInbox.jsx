import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bell, CheckCheck, RefreshCw, Search } from 'lucide-react'
import { schoolApi } from '../lib/api'
import NotificationRecord from './NotificationRecord'
import './NotificationInbox.css'

export default function NotificationInbox() {
  const [rows, setRows] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const result = await schoolApi.notificationInbox(100)
      setRows(result.data || [])
      setUnreadCount(result.unread_count || 0)
    } catch (requestError) {
      setError(requestError.message || 'Could not load your notifications.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const refresh = () => { if (!document.hidden) load() }
    refresh()
    window.addEventListener('eduflow:notification-changed', refresh)
    const fallback = setInterval(refresh, 60000)
    return () => {
      window.removeEventListener('eduflow:notification-changed', refresh)
      clearInterval(fallback)
    }
  }, [load])

  async function markRead(id) {
    setBusy(id)
    setError('')
    try { await schoolApi.markNotificationRead(id); await load() }
    catch (requestError) { setError(requestError.message || 'Could not update the notification.') }
    finally { setBusy(null) }
  }

  async function markAllRead() {
    setBusy('all')
    setError('')
    try { await schoolApi.markAllNotificationsRead(); await load() }
    catch (requestError) { setError(requestError.message || 'Could not update notifications.') }
    finally { setBusy(null) }
  }

  const visibleRows = useMemo(() => {
    const query = search.trim().toLowerCase()
    return rows.filter(row => (filter !== 'unread' || !row.is_read) &&
      (!query || `${row.title || ''} ${row.message || ''} ${row.notification_type || ''}`.toLowerCase().includes(query)))
  }, [rows, filter, search])

  return <section className="data-panel notification-inbox">
    <div className="panel-title">
      <div><span>For your account</span><h2>Notification inbox</h2></div>
      <div className="notification-inbox-actions"><b>{unreadCount} unread</b>
        <button className="refresh-button" onClick={load} disabled={loading}><RefreshCw size={15}/>Refresh</button>
        {unreadCount > 0 && <button className="button button-small" onClick={markAllRead} disabled={busy === 'all'}><CheckCheck size={15}/>Mark all read</button>}
      </div>
    </div>
    <div className="notification-inbox-toolbar">
      <div className="school-status-tabs"><button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All</button><button className={filter === 'unread' ? 'active' : ''} onClick={() => setFilter('unread')}>Unread</button></div>
      <label className="school-search"><Search size={16}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search notifications"/></label>
    </div>
    {error && <div className="form-error" role="alert">{error}</div>}
    {loading && rows.length === 0 ? <div className="history-loading">Loading your inbox…</div> : visibleRows.length === 0 ? <div className="empty-state"><Bell/><h3>{rows.length ? 'No notifications match' : 'Your inbox is clear'}</h3><p>{rows.length ? 'Try a different filter or search.' : 'School announcements and updates for your account will appear here.'}</p></div> :
      <div className="notification-inbox-list">{visibleRows.map(row => <article key={row.id} className={row.is_read ? '' : 'unread'}>
        <span className="notification-inbox-dot" aria-label={row.is_read ? 'Read' : 'Unread'}/>
        <div className="notification-inbox-copy"><div><b>{row.title || 'School notification'}</b>{!row.is_read && <span className="portal-unread-badge">New</span>}</div><p>{row.message}</p><NotificationRecord row={row}/><small>{row.created_at ? new Date(row.created_at).toLocaleString() : ''}{row.status ? ` · ${row.status}` : ''}</small></div>
        {!row.is_read && <button className="button button-small button-ghost" onClick={() => markRead(row.id)} disabled={busy === row.id}>{busy === row.id ? 'Saving…' : 'Mark read'}</button>}
      </article>)}</div>}
  </section>
}
