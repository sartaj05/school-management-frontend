import { useEffect, useState } from 'react'
import { RefreshCw, RotateCcw, Search } from 'lucide-react'
import { schoolApi } from '../lib/api'
import './SubscriptionPaymentOperations.css'

const money = minor => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(minor || 0) / 100)
const displayStatus = status => ({ created: 'Pending', paid: 'Paid', failed: 'Failed', expired: 'Expired', initiating: 'Submitting', review_required: 'Needs review' }[status] || status || '—')
const dateTime = value => value ? new Date(value).toLocaleString() : '—'

export default function SubscriptionPaymentOperations() {
  const [result, setResult] = useState(null)
  const [filters, setFilters] = useState({ q: '', status: '', plan: '' })
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [refundTarget, setRefundTarget] = useState(null)
  const [refundValues, setRefundValues] = useState({ amount_inr: '', reason: '' })

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (!active) return null
      setLoading(true); setError('')
      return schoolApi.superAdminSubscriptionPayments({ ...filters, page, per_page: 25 })
    })
      .then(value => { if (active) setResult(value) })
      .catch(failure => { if (active) setError(failure.message || 'Could not load subscription payments.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [filters, page, revision])

  function updateFilter(name, value) {
    setFilters(current => ({ ...current, [name]: value }))
    setPage(1)
  }

  function openRefund(payment) {
    const remaining = Number(payment.refundable_minor ?? (Number(payment.amount_minor) - Number(payment.total_refunded_minor || 0)))
    setRefundTarget(payment)
    setRefundValues({ amount_inr: (remaining / 100).toFixed(2), reason: '' })
  }

  async function submitRefund(event) {
    event.preventDefault()
    if (!refundTarget) return
    setBusy(true); setError('')
    try {
      await schoolApi.refundSubscriptionPayment(refundTarget.id, refundValues)
      setRefundTarget(null)
      setRevision(value => value + 1)
    } catch (failure) { setError(failure.message || 'Could not submit the refund.') }
    finally { setBusy(false) }
  }

  const summary = result?.summary || {}
  const totalPages = Math.max(1, Math.ceil(Number(result?.total || 0) / Number(result?.per_page || 25)))

  return <section className="data-panel subscription-operations">
    <div className="panel-title"><div><span>Platform operations</span><h2>Subscription payments</h2></div><button className="button button-small button-ghost" disabled={loading} onClick={() => setRevision(value => value + 1)}><RefreshCw size={15}/>Refresh</button></div>
    <p>Review collected payments, pending and failed orders, and Razorpay refunds by school and plan.</p>
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="subscription-ops-summary">
      <article><small>Collected</small><b>{money(summary.collected_minor)}</b></article>
      <article><small>Pending orders</small><b>{summary.pending_count || 0}</b></article>
      <article><small>Failed verification</small><b>{summary.failed_count || 0}</b></article>
      <article><small>Refunded</small><b>{money(summary.refunded_minor)}</b></article>
      <article><small>Refunds pending</small><b>{summary.refund_pending_count || 0}</b></article>
    </div>

    <div className="subscription-ops-breakdowns">
      <section><h3>Collected by plan</h3><div className="table-wrap"><table><thead><tr><th>Plan</th><th>Paid</th><th>Pending</th><th>Failed</th><th>Collected</th></tr></thead><tbody>{(result?.by_plan || []).map(row => <tr key={row.plan}><td>{row.plan}</td><td>{row.paid_count}</td><td>{row.pending_count}</td><td>{row.failed_count}</td><td>{money(row.collected_minor)}</td></tr>)}{!result?.by_plan?.length && <tr><td colSpan="5">No subscription payments yet.</td></tr>}</tbody></table></div></section>
      <section><h3>Collected by school</h3><div className="table-wrap"><table><thead><tr><th>School</th><th>Payments</th><th>Paid</th><th>Collected</th></tr></thead><tbody>{(result?.by_school || []).map(row => <tr key={row.school_id}><td><b>{row.school_name}</b><small>{row.domain}</small></td><td>{row.payment_count}</td><td>{row.paid_count}</td><td>{money(row.collected_minor)}</td></tr>)}{!result?.by_school?.length && <tr><td colSpan="4">No schools found.</td></tr>}</tbody></table></div></section>
    </div>

    <div className="subscription-ops-filters">
      <label><Search size={15}/><input aria-label="Search school, plan or receipt" placeholder="Search school, plan or receipt" value={filters.q} onChange={event => updateFilter('q', event.target.value)}/></label>
      <label>Status<select value={filters.status} onChange={event => updateFilter('status', event.target.value)}><option value="">All statuses</option><option value="created">Pending</option><option value="paid">Paid</option><option value="failed">Failed</option><option value="expired">Expired</option></select></label>
      <label>Plan<select value={filters.plan} onChange={event => updateFilter('plan', event.target.value)}><option value="">All plans</option><option value="standard">Standard</option><option value="premium">Premium</option><option value="enterprise">Enterprise</option></select></label>
    </div>
    <div className="table-wrap"><table><thead><tr><th>Date</th><th>School</th><th>Plan</th><th>Amount</th><th>Payment</th><th>Refunds</th><th>Receipt / reference</th><th>Action</th></tr></thead><tbody>
      {(result?.data || []).map(payment => {
        const refunded = Number(payment.total_refunded_minor || 0)
        const refundable = Number(payment.refundable_minor ?? (Number(payment.amount_minor) - refunded))
        return <tr key={payment.id}>
          <td>{dateTime(payment.created_at)}</td>
          <td><b>{payment.school_name}</b><small>{payment.domain}</small></td>
          <td>{payment.plan} · {payment.period_months} mo.</td>
          <td>{money(payment.amount_minor)}</td>
          <td><span className={`subscription-ops-status is-${payment.status}`}>{displayStatus(payment.status)}</span>{payment.failure_reason && payment.status === 'failed' && <small>{payment.failure_reason}</small>}{payment.last_reconciled_at && <small>Checked {dateTime(payment.last_reconciled_at)}</small>}</td>
          <td>{refunded ? `${money(refunded)} refunded` : '—'}{Number(payment.pending_refund_minor || 0) > 0 && <small>{money(payment.pending_refund_minor)} pending</small>}{payment.latest_refund_status && <small>{displayStatus(payment.latest_refund_status)} · {payment.latest_refund_reason}</small>}</td>
          <td>{payment.receipt}<small>{payment.provider_payment_id || payment.provider_order_id || 'No provider reference'}</small></td>
          <td>{payment.status === 'paid' && refundable > 0 ? <button className="button button-small button-ghost" disabled={busy} onClick={() => openRefund(payment)}><RotateCcw size={14}/>Refund</button> : '—'}</td>
        </tr>
      })}
      {!loading && !result?.data?.length && <tr><td colSpan="8">No payments match these filters.</td></tr>}
      {loading && <tr><td colSpan="8">Loading subscription payments…</td></tr>}
    </tbody></table></div>
    <div className="subscription-ops-pager"><span>{result?.total || 0} payment records · page {page} of {totalPages}</span><div><button disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><button disabled={loading || page >= totalPages} onClick={() => setPage(value => value + 1)}>Next</button></div></div>

    {refundTarget && <div className="subscription-refund-backdrop" role="presentation"><form className="subscription-refund-dialog" onSubmit={submitRefund} role="dialog" aria-modal="true" aria-labelledby="refund-title">
      <h3 id="refund-title">Refund subscription payment</h3>
      <p>{refundTarget.school_name} · {refundTarget.plan} · Remaining {money(refundTarget.refundable_minor ?? (Number(refundTarget.amount_minor) - Number(refundTarget.total_refunded_minor || 0)))}</p>
      <label>Refund amount (INR)<input required type="number" min="0.01" max={Number(refundTarget.refundable_minor ?? (Number(refundTarget.amount_minor) - Number(refundTarget.total_refunded_minor || 0))) / 100} step="0.01" value={refundValues.amount_inr} onChange={event => setRefundValues(current => ({ ...current, amount_inr: event.target.value }))}/></label>
      <label>Reason<input required maxLength="255" value={refundValues.reason} onChange={event => setRefundValues(current => ({ ...current, reason: event.target.value }))}/></label>
      <p className="field-help">Razorpay will process this refund. Subscription access is not changed automatically.</p>
      <div className="subscription-refund-actions"><button type="button" className="button button-ghost" disabled={busy} onClick={() => setRefundTarget(null)}>Cancel</button><button className="button" disabled={busy}>{busy ? 'Submitting…' : 'Submit refund'}</button></div>
    </form></div>}
  </section>
}
