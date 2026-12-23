import { useEffect, useState } from 'react'
import { api } from '../lib/api'

export default function TeacherSubstitutions({ requestId }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [selection, setSelection] = useState({})
  const path = requestId ? `/leave/requests/${requestId}/substitutions` : '/leave/substitutions'

  useEffect(() => {
    let active = true
    api(path).then(result => {
      if (active) { setData(result); setError('') }
    }).catch(failure => { if (active) setError(failure.message) })
    return () => { active = false }
  }, [path, refresh])

  async function change(row, remove = false) {
    setBusy(true); setError('')
    try {
      await api(remove ? `/leave/substitutions/${row.cover_id || row.id}` : path, {
        method: remove ? 'DELETE' : 'POST',
        ...(remove ? {} : { body: JSON.stringify({ period_id: row.period_id, lesson_date: row.lesson_date, substitute_teacher_id: Number(selection[`${row.period_id}:${row.lesson_date}`]) }) }),
      })
      setRefresh(value => value + 1)
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  async function reassign(row) {
    setBusy(true); setError('')
    try {
      await api(`/leave/requests/${row.leave_request_id}/substitutions`, {
        method: 'POST',
        body: JSON.stringify({ period_id: row.period_id, lesson_date: row.lesson_date, substitute_teacher_id: Number(selection[`${row.period_id}:${row.lesson_date}`]) }),
      })
      setRefresh(value => value + 1)
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  async function respond(row, response) {
    setBusy(true); setError('')
    try {
      await api(`/leave/substitutions/${row.id}/response`, { method: 'POST', body: JSON.stringify({ response }) })
      setRefresh(value => value + 1)
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  return <section className="editor-card">
    <h3>{requestId ? 'Affected classes and substitute teachers' : 'Cover lessons · next 30 days'}</h3>
    <button disabled={busy} onClick={() => setRefresh(value => value + 1)}>Refresh cover lessons</button>
    {error && <p role="alert">{error}</p>}
    {data && !data.data?.length && <p>{requestId ? 'No active lessons fall on working days in this leave period.' : 'No cover lessons scheduled.'}</p>}
    {data?.data?.map(row => {
      const key = `${row.period_id || row.id}:${row.lesson_date}`
      const assignmentKey = `${row.period_id}:${row.lesson_date}`
      return <article key={key} style={{ padding: '16px 0', borderBottom: '1px solid #ddd' }}>
        <strong>{row.class_name} {row.section} · {row.subject_name}</strong>
        <p>{row.lesson_date} · {row.start_time}–{row.end_time}</p>
        <p>Substitute: {row.substitute_name || 'Not assigned'}{row.absent_teacher && ` · Covering ${row.absent_teacher}`}</p>
        {row.response_status && <p>Teacher response: <strong>{row.response_status}</strong>{row.response_note && ` · ${row.response_note}`}</p>}
        {!data.can_edit && row.can_respond && row.response_status === 'pending' && <div>
          <button disabled={busy} onClick={() => respond(row, 'accepted')}>Accept cover</button>
          <button disabled={busy} onClick={() => respond(row, 'declined')}>Decline cover</button>
        </div>}
        {data.can_edit && requestId && <>
          <label>Substitute teacher<select aria-label="Substitute teacher" value={selection[assignmentKey] || ''} disabled={busy} onChange={event => setSelection(current => ({ ...current, [assignmentKey]: event.target.value }))}>
            <option value="">Select teacher</option>{data.teachers?.map(teacher => <option key={teacher.id} value={teacher.id}>{teacher.full_name}</option>)}
          </select></label>
          <button disabled={busy || !selection[assignmentKey]} onClick={() => change(row)}>{row.cover_id ? 'Reassign cover' : 'Assign substitute'}</button>
          {row.cover_id && <button disabled={busy} onClick={() => change(row, true)}>Remove cover</button>}
        </>}
        {data.can_edit && !requestId && <>
          <label>Reassign to<select aria-label="Reassign substitute teacher" value={selection[assignmentKey] || ''} disabled={busy} onChange={event => setSelection(current => ({ ...current, [assignmentKey]: event.target.value }))}>
            <option value="">Select teacher</option>{data.teachers?.map(teacher => <option key={teacher.id} value={teacher.id}>{teacher.full_name}</option>)}
          </select></label>
          <button disabled={busy || !selection[assignmentKey]} onClick={() => reassign(row)}>Reassign cover</button>
          <button disabled={busy} onClick={() => change(row, true)}>Remove cover</button>
        </>}
      </article>
    })}
  </section>
}
