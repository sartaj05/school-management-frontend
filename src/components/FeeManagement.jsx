import PaymentAdjustments from './PaymentAdjustments'
import BankReconciliation from './BankReconciliation'
import FeeDues from './FeeDues'
import FeeReminderRules from './FeeReminderRules'
import { openFeePayment } from '../lib/feePayment'
import SchoolPaymentSettings from './SchoolPaymentSettings'
import { BellRing, CircleDollarSign, Download, Plus, Receipt, RotateCcw, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import { schoolApi } from '../lib/api'
import { confirmPopup } from '../lib/confirmPopup'
import FeeCollectionRequests from './FeeCollectionRequests'
import { useFilterReset } from './FilterResetContext'

const today = new Date().toISOString().slice(0, 10)
const empty = { name: '', class_id: '', academic_year: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`, amount: '', due_date: today, description: '' }
const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(Number(value) || 0)
const statusLabel = value => String(value || 'pending').replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase())

export default function FeeManagement({ user }) {
  const [structures, setStructures] = useState([]), [invoices, setInvoices] = useState([]), [classes, setClasses] = useState([]), [summary, setSummary] = useState({})
  const [form, setForm] = useState(empty), [status, setStatus] = useState('all')
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('')
  async function load(selected = status) { setBusy(true); setError(''); try { const [a, b, c, d] = await Promise.all([schoolApi.feeStructures(), schoolApi.feeInvoices(selected), schoolApi.feeSummary(), schoolApi.feeStructureOptions()]); setStructures(a.data || []); setInvoices(b.data || []); setSummary(c.summary || {}); setClasses(d.data || []) } catch (e) { setError(e.message) } finally { setBusy(false) } }
  useEffect(() => { const timer = setTimeout(() => load('all'), 0); return () => clearTimeout(timer) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = new BroadcastChannel('school-fee-updates'); c.onmessage = () => load(); return () => c.close() }, [status]) // eslint-disable-line react-hooks/exhaustive-deps
  function clearFilters() { setStatus('all'); load('all') }
  useFilterReset(clearFilters, Number(status !== 'all'))
  const field = (name, value) => setForm(current => ({ ...current, [name]: value }))
  async function create(event) { event.preventDefault(); setBusy(true); setError(''); try { const result = await schoolApi.createFeeStructure({ ...form, class_id: Number(form.class_id), amount: Number(form.amount) }); setMessage(result.message); setForm(empty); await load() } catch (e) { setError(e.message) } finally { setBusy(false) } }
  async function generate(item) { if (!await confirmPopup({ title: `Generate ${item.name} invoices?`, message: 'One invoice will be created for every active student in this class.', confirmLabel: 'Generate invoices', tone: 'primary' })) return; setBusy(true); try { const result = await schoolApi.generateFeeInvoices(item.id); setMessage(result.message); await load() } catch (e) { setError(e.message) } finally { setBusy(false) } }
  async function receipt(item) { setBusy(true); setError(''); try { await schoolApi.downloadAdminFeeReceipt(item.last_payment_id); setMessage('Receipt downloaded.') } catch (e) { setError(e.message) } finally { setBusy(false) } }
  async function refund(item) { if (!await confirmPopup({ title: 'Request refund?', message: `Request a full gateway refund of ${item.last_payment_amount}.`, confirmLabel: 'Request refund', tone: 'danger' })) return; setBusy(true); setError(''); try { const result = await schoolApi.refundFeePayment(item.last_payment_id, { amount: Number(item.last_payment_amount) }); setMessage(result.message); await load() } catch (e) { setError(e.message) } finally { setBusy(false) } }
  async function remind(item) { if (!await confirmPopup({ title: `Queue reminder for ${item.student_name}?`, message: `Outstanding balance: ${item.balance}`, confirmLabel: 'Queue reminder', tone: 'primary' })) return; setBusy(true); try { const result = await schoolApi.queueFeeReminder(item.id, {}); setMessage(result.message) } catch (e) { setError(e.message) } finally { setBusy(false) } }
  return <div className="fee-management">
    <FeeDues />
    {user?.role === 'School Admin' && <FeeReminderRules />}
    <BankReconciliation user={user} />
    <PaymentAdjustments user={user} />
    {user?.role === 'School Admin' && <SchoolPaymentSettings />}
    <div className="stat-grid compact">{[['Billed', summary.total_billed || 0], ['Collected', summary.total_collected || 0], ['Outstanding', summary.total_outstanding || 0], ['Overdue', summary.overdue_count || 0]].map(([label, value]) => <article key={label}><small>{label}</small><b>{label === 'Overdue' ? value : money(value)}</b><span>{label === 'Overdue' ? 'invoices' : 'total amount · INR'}</span></article>)}</div>
    <form className="editor-card" onSubmit={create}><div className="editor-heading"><CircleDollarSign /><div><h3>Create fee structure</h3><p>Define the fee, class, amount and payment deadline.</p></div></div><div className="field-grid three"><label>Fee name *<input required value={form.name} onChange={e => field('name', e.target.value)} /></label><label>Class *<select required value={form.class_id} onChange={e => field('class_id', e.target.value)}><option value="">Select class</option>{classes.map(x => <option key={x.id} value={x.id}>{x.class_name}</option>)}</select></label><label>Academic year *<input required value={form.academic_year} onChange={e => field('academic_year', e.target.value)} /></label><label>Amount (₹) *<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e => field('amount', e.target.value)} /><small className="field-help">Enter the fee amount in Indian rupees (INR).</small></label><label>Due date *<input required type="date" value={form.due_date} onChange={e => field('due_date', e.target.value)} /></label><label>Description<input value={form.description} onChange={e => field('description', e.target.value)} /></label></div><button className="button button-small" disabled={busy}><Plus />Create fee</button></form>
    {error && <div className="form-error" role="alert">{error}</div>}{message && <div className="success-notice" role="status">{message}</div>}
    <section className="data-panel"><div className="panel-title"><div><span>Fee setup</span><h2>Fee structures</h2></div><b>{structures.length} fees</b></div><div className="fee-structure-list">{structures.map(item => <article key={item.id}><div><b>{item.name}</b><small>{item.class_name} / {item.academic_year} / due {item.due_date}</small></div><strong>{money(item.amount)}</strong><button className="refresh-button" onClick={() => generate(item)} disabled={busy}><Receipt />Generate invoices</button></article>)}</div></section>
    <section className="data-panel"><div className="panel-title"><div><span>Collection register</span><h2>Student invoices</h2></div><select aria-label="Invoice status filter" value={status} onChange={e => { setStatus(e.target.value); load(e.target.value) }}>{['all','pending','partial','paid','overdue'].map(x => <option key={x}>{x}</option>)}</select></div><div className="table-wrap fee-table"><table><thead><tr><th>Student</th><th>Fee</th><th>Due</th><th>Paid / Balance (INR)</th><th>Status</th><th>Actions</th></tr></thead><tbody>{invoices.map(item => <tr key={item.id}><td><b>{item.student_name}</b><small>{item.admission_no}</small></td><td>{item.fee_name}<small>{item.class_name}</small></td><td>{item.due_date}</td><td><b>{money(item.paid_amount)}</b><small>Balance: {money(item.balance)}</small></td><td><span className={`delivery-status ${item.status}`}>{statusLabel(item.status)}</span>{item.gateway_status && <small>Gateway: {statusLabel(item.gateway_status)}</small>}</td><td><div className="student-row-actions">{!['paid','cancelled'].includes(item.status) && <><button onClick={() => openFeePayment(item.id)}><Save />Payment</button><button onClick={() => remind(item)}><BellRing />Reminder</button></>}<button onClick={() => openFeePayment(item.id)}>Track payment</button>{item.last_payment_id && <button onClick={() => receipt(item)} disabled={busy}><Download />Receipt</button>}{item.gateway_status === 'paid' && item.last_payment_id && <button onClick={() => refund(item)} disabled={busy}><RotateCcw />Refund</button>}</div></td></tr>)}</tbody></table></div>{invoices.length === 0 && <div className="empty-state"><Receipt /><h3>No invoices found</h3><p>Generate invoices from a fee structure.</p></div>}</section>
    {user?.role === 'School Admin' && <FeeCollectionRequests admin onReviewed={() => load()} />}
  </div>
}
