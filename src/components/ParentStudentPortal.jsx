import ExamCorrections from './ExamCorrections'
import StudentSupport from './StudentSupport'
import AttendanceCorrections from './AttendanceCorrections'
import NotificationRecord from './NotificationRecord'
import NotificationPreferences from './NotificationPreferences'
import MessagingCenter from './MessagingCenter'
import HomeworkHistory from './HomeworkHistory'
import OfflineAttachment from './OfflineAttachment'
import OpenInApp from './OpenInApp'
import IssuedDocuments from './IssuedDocuments'
import MyChildren from './MyChildren'
import OfflineDrafts from './OfflineDrafts'
import { draftScope, savedDrafts, saveDraft, submitDraft } from '../lib/offlineDrafts'
import { openFeePayment } from '../lib/feePayment'
/* eslint-disable react-hooks/set-state-in-effect */
import { BookCheck, CalendarCheck, CircleDollarSign, LibraryBig, Award, UserRound, Download, Send, CreditCard, FileText, Bell, CheckCheck, MessageCircle, Video, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import { schoolApi } from '../lib/api'

const tabs = [
  ['overview', 'Overview', UserRound], ['attendance', 'Attendance', CalendarCheck],
  ['timetable', 'Timetable', CalendarCheck], ['assignments', 'Assignments', BookCheck],
  ['results', 'Results', Award], ['fees', 'Fees', CircleDollarSign], ['library', 'Library', LibraryBig], ['smartClassroom', 'Classroom recordings', Video], ['documents', 'Documents', FileText], ['notifications', 'Notifications', Bell], ['messages', 'Messages', MessageCircle], ['calendar', 'Calendar', CalendarCheck],
]

const date = value => value ? new Date(value).toLocaleDateString() : '—'

export default function ParentStudentPortal({ user, initialTab = 'overview', initialStudentId = '', initialSchool = '' }) {
  const [me, setMe] = useState(null), [studentId, setStudentId] = useState(''), [tab, setTab] = useState(initialTab)
  const [agendaFrom, setAgendaFrom] = useState(() => new Date().toISOString().slice(0, 10))
  const [agendaTo, setAgendaTo] = useState(() => { const day = new Date(); day.setDate(day.getDate() + 30); return day.toISOString().slice(0, 10) })
  const [data, setData] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState(''), [revision, setRevision] = useState(0)

  useEffect(() => {
    let active = true
    setStudentId(''); setMe(null); setError(''); setLoading(true)
    schoolApi.portalMe().then(result => {
      if (!active) return
      setMe(result)
      const linked = result.student ? [result.student] : (result.children || [])
      if (initialSchool && initialSchool !== draftScope()?.split(':')[0]) {
        setError('This link belongs to a different school. Sign in to that school first.')
        return
      }
      const requested = initialStudentId ? linked.find(child => String(child.id) === String(initialStudentId)) : null
      if (initialStudentId && !requested) {
        setError('This child is not linked to your account.')
        return
      }
      const initial = requested?.id || linked[0]?.id || ''
      setStudentId(initial ? String(initial) : '')
    }).catch(e => { if (active) setError(e.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [initialStudentId, initialSchool])

  useEffect(() => {
    if (!studentId) return
    const methods = { overview: schoolApi.portalOverview, attendance: schoolApi.portalAttendance, timetable: schoolApi.portalTimetable, assignments: schoolApi.portalAssignments, results: schoolApi.portalResults, fees: schoolApi.portalFees, library: schoolApi.portalLibraryLoans, smartClassroom: schoolApi.portalSmartClassroom, documents: schoolApi.portalDocuments, notifications: schoolApi.portalNotifications, messages: schoolApi.messageThreads, calendar: schoolApi.calendarEvents }
    setLoading(true); setError(''); setData(null)
    const portalRequest = tab === 'timetable'
      ? schoolApi.portalAgenda(studentId, agendaFrom, agendaTo)
      : ['calendar', 'notifications', 'messages'].includes(tab) ? methods[tab]() : methods[tab](studentId)
    let active = true
    portalRequest.then(r => { if(active) setData(r) }).catch(e => { if(active) setError(e.message) }).finally(() => { if(active) setLoading(false) })
    return () => { active = false }
  }, [tab, studentId, revision, agendaFrom, agendaTo])

  useEffect(() => {
    if (tab !== 'notifications') return undefined
    const refreshInbox = () => setRevision(value => value + 1)
    window.addEventListener('eduflow:notification-changed', refreshInbox)
    const fallback = setInterval(refreshInbox, 60000)
    return () => {
      window.removeEventListener('eduflow:notification-changed', refreshInbox)
      clearInterval(fallback)
    }
  }, [tab])

  if (loading && !me) return <div className="loading-grid"><i/><i/><i/></div>
  if (error && !me) return <section className="empty-state"><UserRound/><h3>Portal access is not ready</h3><p>{error}</p></section>
  if (!studentId) return <section className="empty-state"><UserRound/><h3>{error ? 'Unable to open this student' : 'No student is linked'}</h3><p>{error || 'Ask your School Admin to link your account to an active Parent or Student profile.'}</p></section>

  const children = me?.children || []
  return <>
    <section className="people-hero"><div><span>{me?.account?.role} portal</span><h2>My school information</h2><p>View records, submit homework, pay fees, and download school documents.</p></div><UserRound/></section>
    <OfflineDrafts onChanged={() => setRevision(v => v + 1)} />
    {me?.account?.role === 'Parent' && tab === 'overview' && <MyChildren onSelect={(id,nextTab) => {setStudentId(id);setTab(nextTab);setRevision(v=>v+1)}} />}
    <OpenInApp destination="child" id={studentId}/>
    {children.length > 1 && <label className="portal-child-picker">Viewing student<select value={studentId} onChange={e => setStudentId(e.target.value)}>{children.map(child => <option key={child.id} value={child.id}>{child.first_name} {child.last_name || ''} · {child.class_name} {child.section || ''}</option>)}</select></label>}
    <div className="portal-tabs">{tabs.map(([key,label,Icon]) => <button key={key} className={tab===key?'active':''} onClick={() => setTab(key)}><Icon size={16}/>{label}</button>)}</div>
    {error && <div className="api-notice"><b>Could not load portal data.</b><span>{error}</span></div>}
    {tab==='results'&&<ExamCorrections key={studentId} user={user} studentId={studentId}/>}
      {tab==='overview'&&<StudentSupport key={studentId} user={user} studentId={studentId}/>}
      {tab==='attendance'&&<AttendanceCorrections key={studentId} user={user} studentId={studentId}/>}
    {loading ? <div className="loading-grid"><i/><i/><i/></div> : <PortalData tab={tab} data={tab === 'timetable' ? data?.agenda : data?.data} unreadCount={data?.unread_count} studentId={studentId} user={user} onChanged={() => setRevision(value => value + 1)} agendaRange={{ from: agendaFrom, to: agendaTo }} onAgendaRangeChange={{ from: setAgendaFrom, to: setAgendaTo }} />}
  </>
}

function PortalData({ tab, data, unreadCount, studentId, user, onChanged, agendaRange, onAgendaRangeChange }) {
  if (tab === 'overview') return <div className="stat-grid">
    <article><small>Attendance</small><b>{data?.attendance?.percentage ?? 0}%</b><span>{data?.attendance?.present || 0} present days</span></article>
    <article><small>Open assignments</small><b>{data?.assignments_open ?? 0}</b><span>Published and due</span></article>
    <article><small>Fee balance</small><b>₹{data?.fee_balance ?? 0}</b><span>Current outstanding amount</span></article>
    <article><small>Library loans</small><b>{data?.active_library_loans ?? 0}</b><span>Books currently issued</span></article>
  </div>
  if (tab === 'calendar') return <PortalCalendar rows={Array.isArray(data) ? data : []}/>
  const rows = Array.isArray(data) ? data : []
  if (tab === 'smartClassroom') return <PortalSmartClassroom rows={rows} studentId={studentId}/>
  if (tab === 'timetable') return <PortalAgenda rows={rows} studentId={studentId} range={agendaRange} onRangeChange={onAgendaRangeChange}/>
  if (tab === 'assignments') return <PortalAssignments key={studentId} studentId={studentId} rows={rows} onChanged={onChanged}/>
  if (tab === 'fees') return <PortalFees rows={rows} onChanged={onChanged}/>
  if (tab === 'documents') return <><IssuedDocuments key={studentId} studentId={studentId}/><PortalDocuments rows={rows} studentId={studentId}/></>
  if (tab === 'notifications') return <><NotificationPreferences/><PortalNotifications rows={rows} unreadCount={unreadCount} onChanged={onChanged}/></>
  if (tab === 'messages') return <PortalMessages rows={rows} studentId={studentId} user={user} onChanged={onChanged}/>
  if (!rows.length) return <section className="empty-state"><BookCheck/><h3>No records found</h3><p>There is no information to display for this student yet.</p></section>
  return <section className="data-panel"><div className="table-wrap"><table><thead><tr>{headers(tab).map(header => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.id || `${row.exam_id}-${row.subject_code}`}><Cells tab={tab} row={row}/></tr>)}</tbody></table></div></section>
}

function PortalAgenda({ rows, studentId, range, onRangeChange }) {
  const [kind, setKind] = useState('all')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const visible = rows.filter(row => kind === 'all' || row.type === kind)
  const dateOf = row => row.date || row.session_date || row.starts_at?.slice(0, 10)
  const timeOf = row => row.start_time || (row.all_day ? 'All day' : row.starts_at?.slice(11, 16)) || '—'
  const titleOf = row => row.type === 'lesson' || row.type === 'exam'
    ? `${row.subject_name || (row.type === 'exam' ? 'Exam' : 'Lesson')}${row.type === 'exam' ? ' exam' : ''}`
    : row.title || row.type
  async function downloadAgenda() {
    setExporting(true); setExportError('')
    try { await schoolApi.downloadPortalAgenda(studentId, range.from, range.to) }
    catch (error) { setExportError(error.message || 'Could not download the agenda.') }
    finally { setExporting(false) }
  }
  return <section className="data-panel portal-action-panel"><div className="panel-title"><div><span>Lessons, exams and school events</span><h2>Student agenda</h2></div><b>{visible.length} items</b></div>
    <div className="portal-agenda-controls"><label>From<input type="date" value={range.from} max={range.to} onChange={event => onRangeChange.from(event.target.value)}/></label><label>To<input type="date" value={range.to} min={range.from} onChange={event => onRangeChange.to(event.target.value)}/></label><label>Show<select value={kind} onChange={event => setKind(event.target.value)}><option value="all">All items</option><option value="lesson">Lessons</option><option value="exam">Exams</option><option value="holiday">Holidays</option><option value="event">Events</option><option value="meeting">Meetings</option><option value="activity">Activities</option></select></label><button className="button button-small button-ghost" disabled={exporting} onClick={downloadAgenda}><Download size={15}/>{exporting ? 'Preparing…' : 'Download .ics'}</button></div>
    {exportError && <div className="form-error" role="alert">{exportError}</div>}
    {!visible.length ? <div className="empty-state"><CalendarCheck/><h3>No agenda items</h3><p>There are no matching lessons, exams, or events in this date range.</p></div> : <div className="table-wrap"><table><thead><tr><th>Date</th><th>Time</th><th>Type</th><th>Schedule</th><th>Details</th></tr></thead><tbody>{visible.map((row,index)=><tr key={`${row.type}-${row.id || dateOf(row)}-${index}`}><td>{date(dateOf(row))}</td><td>{timeOf(row)}{row.end_time ? ` – ${row.end_time}` : ''}</td><td>{row.type}</td><td><b>{titleOf(row)}</b></td><td>{[row.teacher_name, row.location, row.room && `Room ${row.room}`, row.description].filter(Boolean).join(' · ') || '—'}</td></tr>)}</tbody></table></div>}</section>
}

function PortalCalendar({ rows }) {
  if (!rows.length) return <section className="empty-state"><CalendarCheck/><h3>No upcoming events</h3><p>New school events and holidays will appear here.</p></section>
  return <section className="calendar-event-grid">{rows.map(event=><article key={event.id} className="calendar-event published"><div className="calendar-event-date"><b>{new Date(event.starts_at).getDate()}</b><small>{new Date(event.starts_at).toLocaleString('default',{month:'short'})}</small></div><div><span>{event.event_type}</span><h3>{event.title}</h3><p>{event.description || 'No additional details.'}</p><small>{date(event.starts_at)} — {date(event.ends_at)}</small></div></article>)}</section>
}

function PortalSmartClassroom({ rows, studentId }) {
  const [busy, setBusy] = useState(null)
  const [videoUrl, setVideoUrl] = useState('')
  const [error, setError] = useState('')
  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl) }, [videoUrl])

  async function play(recording) {
    setBusy(recording.recording_id)
    setError('')
    try {
      const blob = await schoolApi.portalSmartClassroomStream(recording.recording_id, studentId)
      setVideoUrl(URL.createObjectURL(blob))
    } catch (requestError) {
      setError(requestError.message || 'Could not play this classroom recording.')
    } finally {
      setBusy(null)
    }
  }

  return <section className="data-panel recording-list portal-classroom-recordings">
    <div className="panel-title"><div><span>Private lessons for this student</span><h2>Classroom recordings</h2></div><b>{rows.length} recordings</b></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    {videoUrl && <div className="recording-preview"><video aria-label="Classroom lesson recording" controls controlsList="nodownload" playsInline src={videoUrl}/></div>}
    {!rows.length ? <div className="empty-state"><Video/><h3>No classroom recordings yet</h3><p>Completed lessons shared with this student will appear here.</p></div> : <div className="recording-card-grid">{rows.map(recording => <article className="recording-card" key={recording.recording_id}>
      <div className="recording-card-icon"><Video/></div>
      <div className="recording-card-copy"><span>{[recording.class_name, recording.section, recording.subject_name].filter(Boolean).join(' · ')}</span><h3>{recording.title || recording.recording_name || 'Class lesson'}</h3><p>{recording.description || 'A lesson recording shared by the school.'}</p><small>{recording.teacher_name || 'School staff'} · {recording.scheduled_start ? new Date(recording.scheduled_start).toLocaleString() : new Date(recording.recording_created_at).toLocaleString()}</small>{recording.retention_expires_at && <small>Available until {new Date(recording.retention_expires_at).toLocaleDateString()}</small>}</div>
      <span className="recording-pill completed">Ready</span>
      <div className="recording-controls"><button className="button button-small" aria-label={`Play ${recording.title || recording.recording_name || 'class lesson'}`} disabled={busy === recording.recording_id} onClick={() => play(recording)}><Play size={14}/>{busy === recording.recording_id ? 'Loading…' : 'Play lesson'}</button><small>Streaming only · downloads disabled</small></div>
    </article>)}</div>}
  </section>
}

function PortalAssignments({ rows, onChanged, studentId }) {
  const [drafts, setDrafts] = useState({}), [busy, setBusy] = useState(null), [message, setMessage] = useState(''), [error, setError] = useState('')
  const draftKey = row => `homework:${studentId}:${row.id}`
  const stored = row => { const d = savedDrafts()[draftKey(row)]; return d?.payload || d || {} }
  const value = (row, key) => drafts[row.id]?.[key] ?? stored(row)[key] ?? row[key] ?? ''
  const edit = (row, key, next) => {
    if (savedDrafts()[draftKey(row)]?.queued) { setError('Retry the queued submission before editing, or keep it as a draft from Offline drafts.'); return }
    const nextDraft = { content: value(row, 'content'), attachment_url: value(row, 'attachment_url'), expected_submitted_at: Object.hasOwn(stored(row), 'expected_submitted_at') ? stored(row).expected_submitted_at : row.submitted_at ?? null, [key]: next }
    try { saveDraft(draftKey(row), nextDraft); setDrafts(current => ({ ...current, [row.id]: nextDraft })) } catch (e) { setError(e.message) }
  }
  async function submit(row) {
    setBusy(row.id); setError(''); setMessage('')
    try { const result = await submitDraft(draftKey(row), `/portal/assignments/${row.id}/submission?student_id=${studentId}`, { content: value(row, 'content'), attachment_url: value(row, 'attachment_url'), expected_submitted_at: Object.hasOwn(stored(row), 'expected_submitted_at') ? stored(row).expected_submitted_at : row.submitted_at ?? null }); setMessage(result.message); if (!result.queued) { setDrafts(current => { const next = { ...current }; delete next[row.id]; return next }); onChanged() } }
    catch (e) { setError(e.message) } finally { setBusy(null) }
  }
  return <section className="data-panel portal-action-panel"><div className="panel-title"><div><span>Learning tasks</span><h2>Homework submission</h2></div><b>{rows.length} assignments</b></div>{message && <div className="success-notice">{message}</div>}{error && <div className="form-error">{error}</div>}<div className="table-wrap"><table><thead><tr><th>Assignment</th><th>Due</th><th>Your submission</th><th>Action</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td><b>{row.title}</b><small>{row.subject_name} · {row.class_name} {row.section}</small><small>{row.description}</small>{row.provenance&&<small>Roster: {row.provenance==='at_publication'?'At publication':'Recovered history'}</small>}{row.score!=null&&<small>Score: {row.score} / {row.max_score}</small>}{row.feedback&&<p>{row.feedback}</p>}</td><td>{date(row.due_at)}<small>{row.status}</small></td><td><textarea rows="2" value={value(row, 'content')} onChange={e => edit(row, 'content', e.target.value)} placeholder="Write your answer" disabled={(row.submission_status === 'graded' || row.status !== 'published')} /><input value={value(row, 'attachment_url')} onChange={e => edit(row, 'attachment_url', e.target.value)} placeholder="Attachment URL (optional)" disabled={(row.submission_status === 'graded' || row.status !== 'published')} /><OfflineAttachment draftKey={draftKey(row)} category="homework" disabled={busy === row.id || (row.submission_status === 'graded' || row.status !== 'published')}/></td><td><button className="button button-small" onClick={() => submit(row)} disabled={busy === row.id || (row.submission_status === 'graded' || row.status !== 'published')}><Send size={14} />{(row.submission_status === 'graded' || row.status !== 'published') ? (row.submission_status==='graded'?'Graded':'Read only') : busy === row.id ? 'Saving…' : 'Submit homework'}</button><HomeworkHistory key={`${studentId}:${row.id}`} assignmentId={row.id} studentId={studentId}/>{row.submission_status && <small className="portal-action-status">Status: {row.submission_status}</small>}</td></tr>)}</tbody></table></div></section>
}

function PortalFees({ rows, onChanged }) {
  useEffect(() => { const c = new BroadcastChannel('school-fee-updates'); c.onmessage = onChanged; return () => c.close() }, [onChanged])
  return <section className="data-panel portal-action-panel"><div className="panel-title"><div><span>Account statements</span><h2>Fee payments</h2></div><b>{rows.length} invoices</b></div><div className="table-wrap"><table><thead><tr><th>Fee</th><th>Due</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Action</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{row.fee_name}<small>{row.collection_status === 'pending_approval' ? `Payment verification pending: ${row.pending_collection_amount}` : row.status}</small></td><td>{date(row.due_date)}</td><td>₹{row.amount}</td><td>₹{row.paid_amount}</td><td><b>₹{row.balance}</b>{Number(row.pending_collection_amount) > 0 && <small>Pending approval: ₹{row.pending_collection_amount}</small>}</td><td>{Number(row.balance) > 0 && row.collection_status !== 'pending_approval' ? <button className="button button-small" onClick={() => openFeePayment(row.id)}><CreditCard size={14} />Pay fee</button> : row.collection_status === 'pending_approval' ? <span className="status-pill">Awaiting approval</span> : <span className="status-pill">Paid</span>}<button className="button button-small button-ghost" onClick={() => openFeePayment(row.id)}>Track payment</button>{row.last_payment_id && <button className="button button-small button-ghost" onClick={() => schoolApi.downloadFeeReceipt(row.last_payment_id)}><Download size={14} />Receipt</button>}</td></tr>)}</tbody></table></div></section>
}

function PortalDocuments({ rows, studentId }) {
  const [busy, setBusy] = useState(null), [error, setError] = useState('')
  async function download(row) {
    setBusy(row.exam_id); setError('')
    try { await schoolApi.downloadPortalReportCard(row.exam_id, studentId) } catch (e) { setError(e.message) } finally { setBusy(null) }
  }
  return <section className="data-panel portal-action-panel"><div className="panel-title"><div><span>Published records</span><h2>Downloadable documents</h2></div><b>{rows.length} documents</b></div>{error && <div className="form-error">{error}</div>}<div className="table-wrap"><table><thead><tr><th>Document</th><th>Academic year</th><th>Exam period</th><th>Class</th><th>Action</th></tr></thead><tbody>{rows.map(row => <tr key={row.exam_id}><td><b>Report card</b><small>{row.exam_name}</small></td><td>{row.academic_year}</td><td>{date(row.start_date)} — {date(row.end_date)}</td><td>{row.class_name} {row.section}</td><td><button className="button button-small" onClick={() => download(row)} disabled={busy === row.exam_id}><Download size={14} />{busy === row.exam_id ? 'Preparing…' : 'Download'}</button></td></tr>)}</tbody></table></div></section>
}

function PortalNotifications({ rows, unreadCount = 0, onChanged }) {
  const [busy, setBusy] = useState(null), [error, setError] = useState('')

  async function markRead(notificationId) {
    setBusy(notificationId); setError('')
    try { await schoolApi.markPortalNotificationRead(notificationId); onChanged() }
    catch (e) { setError(e.message) } finally { setBusy(null) }
  }

  async function markAllRead() {
    setBusy('all'); setError('')
    try { await schoolApi.markAllPortalNotificationsRead(); onChanged() }
    catch (e) { setError(e.message) } finally { setBusy(null) }
  }

  return <section className="data-panel portal-notifications"><div className="panel-title"><div><span>School communication</span><h2>Notification inbox</h2></div><div className="portal-notification-toolbar"><b>{unreadCount} unread</b>{unreadCount > 0 && <button className="button button-small" onClick={markAllRead} disabled={busy === 'all'}><CheckCheck size={14}/>{busy === 'all' ? 'Updating…' : 'Mark all read'}</button>}</div></div>{error && <div className="form-error">{error}</div>}{!rows.length ? <div className="empty-state"><Bell/><h3>Your inbox is clear</h3><p>School announcements and reminders will appear here.</p></div> : <div className="portal-notification-list">{rows.map(row => <article key={row.id} className={row.is_read ? 'portal-notification' : 'portal-notification unread'}><span className="portal-notification-icon"><Bell size={17}/></span><div className="portal-notification-copy"><div><b>{row.title}</b>{!row.is_read && <span className="portal-unread-badge">New</span>}</div><p>{row.message}</p><NotificationRecord row={row}/><small>{date(row.created_at)}{row.status ? ` · ${row.status}` : ''}</small></div>{!row.is_read && <button className="button button-small" onClick={() => markRead(row.id)} disabled={busy === row.id}>{busy === row.id ? 'Saving…' : 'Mark read'}</button>}</article>)}</div>}</section>
}

function PortalMessages({ studentId,user }) {
  return <MessagingCenter key={studentId} studentId={studentId} user={user}/>
}

function headers(tab) {
  return { attendance:['Date','Status','Remarks'], timetable:['Day','Time','Subject','Teacher','Room'], assignments:['Assignment','Subject','Due','Submission','Score'], results:['Exam','Subject','Marks','Grade'], fees:['Fee','Due date','Amount','Paid','Balance','Status'], library:['Book','Author','Due date','Status','Fine'] }[tab] || []
}

function Cells({ tab, row }) {
  if (tab==='attendance') return <><td>{date(row.attendance_date)}</td><td>{row.status}</td><td>{row.remarks || '—'}</td></>
  if (tab==='timetable') return <><td>{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][row.weekday]}</td><td>{row.start_time} - {row.end_time}</td><td>{row.subject_name}</td><td>{row.teacher_name}</td><td>{row.room || '—'}</td></>
  if (tab==='assignments') return <><td><b>{row.title}</b><small>{row.description}</small></td><td>{row.subject_name}</td><td>{date(row.due_at)}</td><td>{row.submission_status || 'Not submitted'}</td><td>{row.score ?? '—'}</td></>
  if (tab==='results') return <><td>{row.exam_name}<small>{row.academic_year} · {row.class_name} {row.section}</small></td><td>{row.subject_name}</td><td>{row.marks_obtained ?? row.result_status ?? 'Pending'} / {row.max_marks}</td><td>{row.grade || '—'}</td></>
  if (tab==='fees') return <><td>{row.fee_name}</td><td>{date(row.due_date)}</td><td>₹{row.amount}</td><td>₹{row.paid_amount}</td><td>₹{row.balance}</td><td>{row.status}</td></>
  return <><td>{row.title}</td><td>{row.author}</td><td>{date(row.due_date)}</td><td>{row.status}</td><td>₹{row.fine_amount}</td></>
}
