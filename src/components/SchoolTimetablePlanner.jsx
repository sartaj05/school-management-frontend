import { useEffect, useState } from 'react'
import { api, downloadApi } from '../lib/api'
import { confirmPopup } from '../lib/confirmPopup'
import { registerUnsavedGuard } from '../lib/unsavedChanges'
import './SchoolTimetablePlanner.css'

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const requirement = () => ({ class_id: '', subject_id: '', teacher_id: '', periods: 1, room: '' })
const emptyConfig = () => ({ slots: [], requirements: [requirement()], teachers: {}, replace_existing: false })
const localDate = () => {
  const day = new Date()
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
}
const dateAt = (base, offset) => {
  const day = new Date(`${base}T12:00:00`)
  if (Number.isNaN(day.getTime())) return 'choose a start date'
  day.setDate(day.getDate() + Number(offset))
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
}

export default function SchoolTimetablePlanner({ onPublished, initialKind = 'weekly' }) {
  const [kind, setKind] = useState(initialKind)
  const [options, setOptions] = useState({ classes: [], subjects: [], teachers: [] })
  const [config, setConfig] = useState(emptyConfig), [name, setName] = useState('')
  const [templates, setTemplates] = useState([]), [source, setSource] = useState('')
  const [slot, setSlot] = useState({ weekday: 0, day_offset: 0, start_time: '09:00', end_time: '10:00' })
  const [baseDate, setBaseDate] = useState(localDate)
  const [preview, setPreview] = useState(null), [edited, setEdited] = useState(false)
  const [schedule, setSchedule] = useState([])
  const [versions, setVersions] = useState([]), [comparison, setComparison] = useState(null)
  const [busy, setBusy] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState('')
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    let live = true
    Promise.all([api('/timetable-builder/options'), api(`/school-timetables/suggestion?kind=${kind}`), api('/school-timetables/exam-schedule'), api(`/school-timetables/versions?kind=${kind}`)])
      .then(([o, suggestion, published, history]) => {
        if (!live) return
        setOptions(o); setTemplates(suggestion.templates); setSource(suggestion.source)
        setName(suggestion.name); setConfig(suggestion.configuration || emptyConfig())
        setSchedule(published.periods); setError(''); setBusy(false)
        setVersions(history.data || [])
      }).catch(e => { if (live) { setError(e.message); setBusy(false) } })
    return () => { live = false }
  }, [kind])

  useEffect(() => {
    if (!dirty) return
    const leave = () => confirmPopup({ title: 'Leave timetable changes?', message: 'Save your school format or publish the reviewed timetable before leaving to keep your work.', confirmLabel: 'Leave page', cancelLabel: 'Keep editing' })
    const release = registerUnsavedGuard(leave)
    const unload = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', unload)
    return () => { release(); window.removeEventListener('beforeunload', unload) }
  }, [dirty])

  async function discard() {
    return !dirty || await confirmPopup({ title: 'Replace the current draft?', message: 'Unsaved timetable edits will be discarded.', confirmLabel: 'Replace draft' })
  }
  async function chooseKind(value) {
    if (!await discard()) return
    setBusy(true); setDirty(false); setPreview(null); setEdited(false); setNotice(''); setKind(value)
  }
  async function chooseTemplate(value) {
    if (!value || !await discard()) return
    const template = templates.find(t => t.id === Number(value))
    setConfig(template.configuration); setName(template.name); setSource('saved_format'); setComparison(null)
    setPreview(null); setEdited(false); setDirty(false); setNotice(''); setError('')
  }
  async function newFormat() {
    if (!await discard()) return
    setConfig(emptyConfig()); setName(''); setSource('first_setup'); setPreview(null); setComparison(null)
    setEdited(false); setDirty(false); setNotice(''); setError('')
  }
  function update(next) { setConfig(next); setPreview(null); setEdited(false); setDirty(true); setNotice('') }
  function updateRequirement(index, key, value) {
    update({ ...config, preferred_periods: undefined, requirements: config.requirements.map((r, i) => i === index ? { ...r, [key]: value } : r) })
  }
  function availability(id, windows) {
    const policy = { ...config.teachers?.[id] }
    if (windows.length) policy.availability = windows
    else delete policy.availability
    update({ ...config, teachers: { ...config.teachers, [id]: policy } })
  }
  function payload() { return { kind, name, configuration: { ...config, ...(kind === 'exam' ? { base_date: baseDate } : {}) } } }
  async function saveFormat() {
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await api('/school-timetables/templates', { method: 'POST', body: JSON.stringify(payload()) })
      setNotice(result.message); setDirty(Boolean(preview))
      const resultList = await api(`/school-timetables/suggestion?kind=${kind}`)
      setTemplates(resultList.templates)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function generate(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice(''); setPreview(null)
    try {
      const result = await api('/school-timetables/preview', { method: 'POST', body: JSON.stringify(payload()) })
      setPreview(result); setEdited(false); setDirty(true); setNotice(result.message)
      setComparison(null)
      api(`/school-timetables/plans/${result.id}/comparison`).then(setComparison).catch(() => {})
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  function editRow(index, fields) {
    setPreview({ ...preview, periods: preview.periods.map((p, i) => i === index ? { ...p, ...fields } : p) })
    setEdited(true); setDirty(true); setNotice('')
  }
  async function saveRows() {
    setBusy(true); setError('')
    try {
      const result = await api(`/school-timetables/plans/${preview.id}`, { method: 'PUT', body: JSON.stringify({ revision: preview.revision, periods: preview.periods }) })
      setPreview({ ...preview, ...result }); setEdited(false); setNotice(result.message)
      api(`/school-timetables/plans/${preview.id}/comparison`).then(setComparison).catch(() => {})
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function publish() {
    if (!await confirmPopup({ title: 'Publish this school timetable?', message: `${preview.replace_count ? `${preview.replace_count} existing periods will be archived and replaced. ` : 'The reviewed periods will be added. '}This format and the reviewed placements will be saved for this school.`, confirmLabel: 'Publish timetable' })) return
    setBusy(true); setError('')
    try {
      const result = await api(`/school-timetables/plans/${preview.id}/publish`, { method: 'POST', body: JSON.stringify({ revision: preview.revision }) })
      setNotice(result.message); setPreview(null); setDirty(false); setEdited(false)
      const [suggestion, published, history] = await Promise.all([api(`/school-timetables/suggestion?kind=${kind}`), api('/school-timetables/exam-schedule'), api(`/school-timetables/versions?kind=${kind}`)])
      setTemplates(suggestion.templates); setConfig(suggestion.configuration); setSource('saved_format'); setSchedule(published.periods)
      setVersions(history.data || []); setComparison(null)
      await onPublished?.()
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  const className = id => { const c = options.classes.find(x => String(x.id) === String(id)); return c ? `${c.class_name} ${c.section || ''}` : `Unavailable class #${id}` }
  const subjectName = id => options.subjects.find(x => String(x.id) === String(id))?.name || `Unavailable subject #${id}`
  const teacherName = id => options.teachers.find(x => String(x.id) === String(id))?.full_name || `Unavailable teacher #${id}`
  const dayKey = kind === 'weekly' ? 'weekday' : 'day_offset'
  const slotLabel = s => `${kind === 'weekly' ? days[s.weekday] : `Day ${Number(s.day_offset) + 1} (${dateAt(baseDate, s.day_offset)})`} ${s.start_time}–${s.end_time}`
  const slots = config.slots.map(s => ({ ...s, ...(kind === 'exam' ? { session_date: dateAt(baseDate, s.day_offset) } : {}) }))
  const previewSlot = p => slots.findIndex(s => s[kind === 'weekly' ? 'weekday' : 'session_date'] === p[kind === 'weekly' ? 'weekday' : 'session_date'] && s.start_time.slice(0, 5) === p.start_time.slice(0, 5) && s.end_time.slice(0, 5) === p.end_time.slice(0, 5))
  async function compareVersion(id) {
    setBusy(true); setError('')
    try { setComparison(await api(`/school-timetables/plans/${id}/comparison`)) }
    catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function restoreVersion(version) {
    if (!await discard()) return
    if (!await confirmPopup({ title: `Restore ${version.name}?`, message: 'This creates a new draft against the current timetable. Review its changes and publish it to apply.', confirmLabel: 'Create restore preview' })) return
    setBusy(true); setError(''); setComparison(null)
    try {
      const result = await api(`/school-timetables/versions/${version.id}/restore`, { method: 'POST', body: JSON.stringify({}) })
      setKind(result.kind); setName(result.name); setPreview(result); setEdited(false); setDirty(true); setNotice(result.message)
      setComparison(await api(`/school-timetables/plans/${result.id}/comparison`))
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  return <details className="data-panel school-timetable-planner" open>
    <summary>School timetable planner</summary>
    <p>Set your school’s own class or exam format once. Next time, start from its saved days, times, rooms and assignments, then make small changes.</p>
    {busy && <p role="status">Loading or saving this school’s timetable…</p>}
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="success-notice" role="status">{notice}</p>}
    <fieldset disabled={busy}><legend>School format</legend><div className="field-grid">
      <label>Timetable type<select value={kind} onChange={e => chooseKind(e.target.value)}><option value="weekly">Weekly classes</option><option value="exam">Dated exams / college exams</option></select></label>
      <label>Saved school formats<select value="" onChange={e => chooseTemplate(e.target.value)}><option value="">Choose a saved version</option>{templates.map(t => <option key={t.id} value={t.id}>{t.name} · version {t.id}</option>)}</select></label>
    </div><button type="button" onClick={newFormat}>New school format</button></fieldset>
    <p>{source === 'saved_format' ? 'Suggested from this school’s saved format. Review any changed or unavailable assignments.' : source === 'current_timetable' ? 'Suggested from this school’s current weekly timetable. Replacement is selected below; review it before publishing.' : 'First setup: choose this school’s working days or exam dates, time slots and teaching assignments. Leave breaks out of the available slots.'}</p>
    <form onSubmit={generate}><fieldset disabled={busy}><legend>Timetable details</legend><div className="field-grid">
      <label>Timetable / format name<input required maxLength={120} value={name} onChange={e => { setName(e.target.value); setPreview(null); setDirty(true) }} /></label>
      {kind === 'exam' && <label>Exam cycle start date<input required type="date" value={baseDate} onChange={e => { setBaseDate(e.target.value); setPreview(null); setDirty(true) }} /></label>}
    </div><label><input type="checkbox" checked={config.replace_existing} onChange={e => update({ ...config, replace_existing: e.target.checked })} />Replace existing {kind === 'weekly' ? 'weekly periods for the selected classes' : 'exam periods for the selected classes on the configured dates'}</label>
    <p>{kind === 'weekly' ? 'Other classes remain unchanged. Active cover assignments must be resolved before replacing their periods.' : 'Exam schedules use calendar dates. Publishing an exam schedule does not change marks, results or weekly lessons.'}</p></fieldset>

    <fieldset disabled={busy}><legend>{kind === 'weekly' ? 'Lessons to schedule' : 'Exam papers to schedule'}</legend>
      {config.requirements.map((r, i) => <div className="field-grid" key={i}>
        <label>Class {i + 1}<select required value={r.class_id} onChange={e => updateRequirement(i, 'class_id', e.target.value)}><option value="">Choose class</option>{options.classes.map(c => <option key={c.id} value={c.id}>{c.class_name} {c.section}</option>)}</select></label>
        <label>Subject {i + 1}<select required value={r.subject_id} onChange={e => updateRequirement(i, 'subject_id', e.target.value)}><option value="">Choose subject</option>{options.subjects.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>{kind === 'weekly' ? 'Teacher' : 'Invigilator'} {i + 1}<select required value={r.teacher_id} onChange={e => updateRequirement(i, 'teacher_id', e.target.value)}><option value="">Choose teacher</option>{options.teachers.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select></label>
        <label>Room {i + 1}<input maxLength={80} value={r.room} onChange={e => updateRequirement(i, 'room', e.target.value)} /></label>
        <label>Periods {i + 1}<input required type="number" min={1} max={40} value={r.periods} onChange={e => updateRequirement(i, 'periods', e.target.value)} /></label>
        <button type="button" disabled={config.requirements.length === 1} onClick={() => update({ ...config, preferred_periods: undefined, requirements: config.requirements.filter((_, n) => n !== i) })}>Remove requirement {i + 1}</button>
      </div>)}<button type="button" disabled={config.requirements.length >= 100} onClick={() => update({ ...config, requirements: [...config.requirements, requirement()], preferred_periods: undefined })}>Add requirement</button>
    </fieldset>

    <fieldset disabled={busy}><legend>School time slots</legend><div className="field-grid">
      {kind === 'weekly' ? <label>Slot day<select value={slot.weekday} onChange={e => setSlot({ ...slot, weekday: Number(e.target.value) })}>{days.map((day, i) => <option key={day} value={i}>{day}</option>)}</select></label> : <label>Days after cycle start<input type="number" min={0} max={365} value={slot.day_offset} onChange={e => setSlot({ ...slot, day_offset: e.target.value })} /></label>}
      <label>Slot start<input type="time" value={slot.start_time} onChange={e => setSlot({ ...slot, start_time: e.target.value })} /></label>
      <label>Slot end<input type="time" value={slot.end_time} onChange={e => setSlot({ ...slot, end_time: e.target.value })} /></label>
      <button type="button" disabled={config.slots.length >= 100 || !slot.start_time || !slot.end_time || slot.start_time >= slot.end_time || slot.day_offset === ''} onClick={() => update({ ...config, slots: [...config.slots, { [dayKey]: Number(slot[dayKey]), start_time: slot.start_time, end_time: slot.end_time }] })}>Add school slot</button>
    </div><ul>{config.slots.map((s, i) => <li key={i}>{slotLabel(s)} <button type="button" onClick={() => update({ ...config, slots: config.slots.filter((_, n) => n !== i) })}>Remove school slot {i + 1}</button></li>)}</ul>
    <p>Use different slot lengths for short periods, practicals or exams. Omit lunch, assembly and other breaks.</p></fieldset>

    {kind === 'weekly' && <fieldset disabled={busy}><legend>Teacher workload</legend>{[...new Set(config.requirements.map(r => r.teacher_id).filter(Boolean))].map(id => <div key={id} className="field-grid"><b>{teacherName(id)}</b>{[['max_daily', 'Maximum per day', 8, 24], ['max_weekly', 'Maximum per week', 40, 100]].map(([key, title, fallback, max]) => <label key={key}>{title} · {teacherName(id)}<input type="number" min={1} max={max} required value={config.teachers?.[id]?.[key] ?? fallback} onChange={e => update({ ...config, teachers: { ...config.teachers, [id]: { ...config.teachers?.[id], [key]: e.target.value } } })} /></label>)}</div>)}</fieldset>}
    {kind === 'weekly' && <fieldset disabled={busy}><legend>Optional teacher availability</legend><p>Without availability windows, all configured school slots are allowed for that teacher.</p>{[...new Set(config.requirements.map(r => r.teacher_id).filter(Boolean))].map(id => {
      const windows = config.teachers?.[id]?.availability || []
      return <section key={id}><b>{teacherName(id)}</b>{windows.map((w, i) => <div className="field-grid" key={i}>
        <label>Available day {i + 1} · {teacherName(id)}<select value={w.weekday} onChange={e => availability(id, windows.map((x, j) => j === i ? { ...x, weekday: Number(e.target.value) } : x))}>{days.map((day, n) => <option key={day} value={n}>{day}</option>)}</select></label>
        {['start_time', 'end_time'].map(key => <label key={key}>{key === 'start_time' ? 'Available from' : 'Available until'} {i + 1} · {teacherName(id)}<input required type="time" value={w[key]} onChange={e => availability(id, windows.map((x, j) => j === i ? { ...x, [key]: e.target.value } : x))} /></label>)}
        <button type="button" onClick={() => availability(id, windows.filter((_, j) => i !== j))}>Remove availability {i + 1} · {teacherName(id)}</button>
      </div>)}<button type="button" onClick={() => availability(id, [...windows, { weekday: 0, start_time: '09:00', end_time: '17:00' }])}>Add availability · {teacherName(id)}</button></section>
    })}</fieldset>}
    <div className="page-actions"><button disabled={busy || !config.slots.length}>Suggest timetable</button><button type="button" disabled={busy || !name.trim() || !config.slots.length || Boolean(preview)} onClick={saveFormat}>Save school format</button></div></form>

    {preview && <section><h3>Review suggested timetable</h3><p>{preview.periods.length} periods · {preview.replace_count} existing periods to replace. Adjust a slot or room below. Change teaching requirements above to change assignments.</p>
      <button type="button" disabled={busy} onClick={() => compareVersion(preview.id)}>Compare with current published timetable</button>
      {comparison && <div className="editor-card"><h4>Timetable comparison</h4>{!comparison.current_is_latest && <p className="form-error">The published timetable changed since this preview was generated. Refresh the preview before publishing.</p>}<p>{comparison.added.length} periods added · {comparison.removed.length} periods removed</p><p>Affected classes: {comparison.affected_classes.map(c=>`${c.class_name} ${c.section||''}`.trim()).join(', ')||'None'}</p><p>Affected teachers: {comparison.affected_teachers.map(t=>t.full_name).join(', ')||'None'}</p></div>}
      <div className="table-wrap"><table><thead><tr><th>Class</th><th>Subject</th><th>{kind === 'weekly' ? 'Teacher' : 'Invigilator'}</th><th>{kind === 'weekly' ? 'Day and time' : 'Exam date and time'}</th><th>Room</th></tr></thead><tbody>{preview.periods.map((p, i) => <tr key={i}>
        <td>{className(p.class_id)}</td><td>{subjectName(p.subject_id)}</td><td>{teacherName(p.teacher_id)}</td>
        <td><select aria-label={`Preview slot ${i + 1}`} disabled={busy} value={previewSlot(p)} onChange={e => { const s = slots[Number(e.target.value)]; editRow(i, { [kind === 'weekly' ? 'weekday' : 'session_date']: s[kind === 'weekly' ? 'weekday' : 'session_date'], start_time: s.start_time, end_time: s.end_time }) }}>{slots.map((s, j) => <option key={j} value={j}>{slotLabel(s)}</option>)}</select></td>
        <td><input aria-label={`Preview room ${i + 1}`} disabled={busy} maxLength={80} value={p.room} onChange={e => editRow(i, { room: e.target.value })} /></td>
      </tr>)}</tbody></table></div>
      {edited && <p>Validate your edited rows before publishing. Class, teacher and room conflicts are checked again.</p>}
      <button disabled={busy || !edited} onClick={saveRows}>Validate preview changes</button> <button disabled={busy || edited} onClick={publish}>Publish reviewed timetable</button>
    </section>}
    {kind === 'exam' && <section><h3>Published exam timetable</h3><button type="button" disabled={!schedule.length} onClick={()=>downloadApi('/timetable/pdf?kind=exam','exam-timetable.pdf').catch(e=>setError(e.message))}>Download exam timetable PDF</button>{schedule.length ? <div className="table-wrap"><table><thead><tr><th>Timetable</th><th>Date / time</th><th>Class</th><th>Subject</th><th>Invigilator</th><th>Room</th></tr></thead><tbody>{schedule.map(p => <tr key={p.id}><td>{p.timetable_name}</td><td>{p.session_date}<br />{p.start_time.slice(0, 5)}–{p.end_time.slice(0, 5)}</td><td>{p.class_name} {p.section}</td><td>{p.subject_name}</td><td>{p.teacher_name}</td><td>{p.room}</td></tr>)}</tbody></table></div> : <p>No exam timetable has been published for this school.</p>}</section>}
    <section><h3>Published timetable versions</h3>{versions.length ? versions.map(version=><article className="editor-card" key={version.id}><b>{version.name}</b><p>{version.period_count} periods · Published {new Date(version.published_at).toLocaleString()}</p><button type="button" disabled={busy} onClick={()=>compareVersion(version.id)}>Compare with current</button> <button type="button" disabled={busy} onClick={()=>restoreVersion(version)}>Restore as preview</button></article>) : <p>No published versions are available yet.</p>}{comparison && !preview && <article className="editor-card"><h4>Version comparison</h4><p>{comparison.added.length} periods added · {comparison.removed.length} periods removed</p><p>Affected classes: {comparison.affected_classes.map(c=>`${c.class_name} ${c.section||''}`.trim()).join(', ')||'None'}</p><p>Affected teachers: {comparison.affected_teachers.map(t=>t.full_name).join(', ')||'None'}</p></article>}</section>
  </details>
}
