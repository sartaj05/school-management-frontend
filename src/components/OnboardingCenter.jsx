import { CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { schoolApi } from '../lib/api'
import './OnboardingCenter.css'

const entities = [
  { value: 'students', label: 'Students', hint: 'Admission number, name, class, section and contact details' },
  { value: 'teachers', label: 'Teachers', hint: 'Teacher profile plus a temporary login password' },
  { value: 'classes', label: 'Classes', hint: 'Class name, section, class teacher and description' },
  { value: 'users', label: 'Users', hint: 'Login accounts for staff, students and parents' },
  { value: 'parents', label: 'Parents', hint: 'Parent contacts and optional student relationships' },
  { value: 'fees', label: 'Fee records', hint: 'Fee invoices, paid amounts and payment references' },
]

export default function OnboardingCenter({ dashboard, onNavigate }) {
  const [entity, setEntity] = useState('students')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [mapping, setMapping] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [timetableCount, setTimetableCount] = useState(null)
  const [readinessStats, setReadinessStats] = useState(dashboard?.stats || {})

  useEffect(() => {
    let active = true
    Promise.all([schoolApi.dashboard(), schoolApi.timetable()]).then(([overview, timetable]) => {
      const rows = Array.isArray(timetable?.data) ? timetable.data : Array.isArray(timetable?.timetable) ? timetable.timetable : []
      if (active) { setReadinessStats(overview?.stats || {}); setTimetableCount(rows.length) }
    }).catch(() => { if (active) setTimetableCount(0) })
    return () => { active = false }
  }, [])

  function chooseEntity(value) {
    setEntity(value); setFile(null); setPreview(null); setMapping({}); setError(''); setMessage('')
  }

  async function checkFile(event) {
    event?.preventDefault()
    if (!file) { setError('Choose a CSV or XLSX file first.'); return }
    setBusy(true); setError(''); setMessage(''); setPreview(null)
    try { setPreview(await schoolApi.onboardingPreview(entity, file, mapping)) } catch (requestError) { setError(requestError.message); setPreview(requestError.data?.code === 'IMPORT_MAPPING_REQUIRED' ? requestError.data : null) } finally { setBusy(false) }
  }

  async function importFile() {
    if (!file || !preview?.success) return
    setBusy(true); setError(''); setMessage('')
    try { const result = await schoolApi.onboardingImport(entity, file, mapping); setMessage(result.message); setPreview(null); setFile(null); setMapping({}) } catch (requestError) { setError(requestError.message) } finally { setBusy(false) }
  }

  async function exportData() {
    setBusy(true); setError(''); setMessage('')
    try { await schoolApi.exportSchoolData(); setMessage('School data archive downloaded. The export was recorded in the audit log.') }
    catch (requestError) { setError(requestError.message || 'Could not export school data.') }
    finally { setBusy(false) }
  }

  const selected = entities.find(item => item.value === entity)
  const errors = preview?.errors || []
  const stats = readinessStats
  const setupSteps = [
    { label: 'Create classes and sections', page: 'classes', complete: Number(stats.total_classes) > 0 },
    { label: 'Add teachers and staff', page: 'teachers', complete: Number(stats.total_teachers) > 0 },
    { label: 'Import or add students', page: 'students', complete: Number(stats.total_students) > 0 },
    { label: 'Set up the timetable', page: 'timetable', complete: timetableCount > 0 },
    { label: 'Connect parent accounts', page: 'parents', complete: Number(stats.total_parents) > 0 },
  ]
  const completedSteps = setupSteps.filter(step => step.complete).length
  return <section className="onboarding-center">
    <section className="data-panel onboarding-hero"><div><span>School setup</span><h2>Bring your school online faster.</h2><p>Download a template, fill it in Excel or Google Sheets, preview every row, then import clean records safely.</p></div><FileSpreadsheet /></section>
    <section className="data-panel onboarding-checklist"><div className="panel-title"><div><span>Launch checklist</span><h2>Get your workspace ready</h2></div><b>{completedSteps} of {setupSteps.length} complete</b></div><div className="onboarding-checklist-grid">{setupSteps.map((step, index) => <article key={step.page} className={step.complete ? 'complete' : ''}><span>{step.complete ? <CheckCircle2 size={18}/> : index + 1}</span><div><strong>{step.label}</strong><small>{step.complete ? 'Ready' : 'Next setup step'}</small></div>{!step.complete && <button className="button button-ghost button-small" type="button" onClick={() => onNavigate?.(step.page)}>Open</button>}</article>)}</div></section>
    <section className="data-panel onboarding-export"><div><span>Data portability</span><h2>Export core school records</h2><p>Download an audited ZIP archive of student, parent, teacher, class, subject, attendance, and relationship CSV files.</p></div><button className="button button-small button-ghost" type="button" onClick={exportData} disabled={busy}><Download size={16}/>{busy ? 'Preparing export...' : 'Download school data'}</button></section>
    <section className="data-panel onboarding-card"><div className="panel-title"><div><span>Bulk data import</span><h2>Import school records</h2></div><b>Up to 1,000 rows</b></div>
      <div className="onboarding-body">
        <div className="onboarding-type-grid">{entities.map(item => <button type="button" key={item.value} className={entity === item.value ? 'selected' : ''} onClick={() => chooseEntity(item.value)}><FileSpreadsheet /><strong>{item.label}</strong><small>{item.hint}</small></button>)}</div>
        <div className="onboarding-template-row"><p>Use the exact column names from the selected template. Required fields are checked before anything is saved.</p><button type="button" className="button button-ghost button-small" onClick={() => schoolApi.onboardingTemplate(entity)}><Download size={16} />Download {selected.label} template</button></div>
        <form className="onboarding-upload" onSubmit={checkFile}><label><Upload size={19} /><span>{file ? file.name : 'Choose a UTF-8 CSV or XLSX file'}</span><input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={event => { setFile(event.target.files?.[0] || null); setPreview(null); setMapping({}); setError(''); setMessage('') }} /></label><button className="button button-small" disabled={busy || !file}>{busy ? 'Checking…' : 'Preview file'}</button></form>
        {preview?.code === 'IMPORT_MAPPING_REQUIRED' && <div className="onboarding-column-mapper"><h3>Match required fields</h3><p>Choose the column in your file that contains each required value. Recognized names are mapped automatically.</p>{preview.required_fields.map(field => <label key={field}>{field.replaceAll('_', ' ')} *<select value={Object.entries(mapping).find(([, target]) => target === field)?.[0] || ''} onChange={event => { const source = event.target.value; setMapping(current => { const next = Object.fromEntries(Object.entries(current).filter(([, target]) => target !== field)); if (source) next[source] = field; return next }) }}><option value="">Select a source column</option>{preview.headers.map(header => <option key={header} value={header}>{header}</option>)}</select></label>)}<button className="button button-small" type="button" onClick={() => checkFile()} disabled={busy || preview.required_fields.some(field => !Object.values(mapping).includes(field))}>{busy ? 'Checking...' : 'Preview mapped file'}</button></div>}
        {error && <div className="form-error onboarding-message"><XCircle size={16} />{error}</div>}
        {message && <div className="success-notice onboarding-message"><CheckCircle2 size={16} />{message}</div>}
        {preview && <div className="onboarding-preview"><div className="onboarding-preview-head"><div><strong>{preview.valid_rows || 0} valid rows</strong><small>{preview.row_count || 0} total rows checked</small></div>{preview.success ? <button className="button button-small" type="button" onClick={importFile} disabled={busy}>{busy ? 'Importing…' : 'Import records'}</button> : <span className="status-pill inactive">Fix {errors.length} row{errors.length === 1 ? '' : 's'}</span>}</div>{errors.length > 0 && <div className="onboarding-errors">{errors.map(item => <div key={item.row}><b>Row {item.row}</b><span>{item.errors.join(' · ')}</span></div>)}</div>}{preview.success && <div className="onboarding-ready"><CheckCircle2 /><span>{preview.message}</span></div>}</div>}
      </div>
    </section>
  </section>
}
