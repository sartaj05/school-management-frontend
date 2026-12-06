import { useCallback, useEffect, useRef, useState } from 'react'
import { CreditCard, Download, RefreshCw } from 'lucide-react'
import { schoolApi } from '../lib/api'
import './SubscriptionBilling.css'

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = resolve
    script.onerror = () => reject(new Error('Could not load the secure payment form.'))
    document.body.appendChild(script)
  })
}

const inr = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(value || 0))
const date = value => value ? new Date(value).toLocaleDateString() : '—'
const paymentStatus = item => {
  if (item.status === 'created') return 'Pending confirmation'
  if (item.status === 'failed') return 'Failed'
  if (item.status === 'expired') return 'Expired'
  if (item.status === 'paid') return item.last_reconciled_at ? 'Paid · reconciled' : 'Paid'
  return item.status
}

export default function SubscriptionBilling() {
  const [billing, setBilling] = useState(null)
  const [asOf, setAsOf] = useState(null)
  const [plan, setPlan] = useState('standard')
  const [months, setMonths] = useState(12)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const orderAttempt = useRef(null)

  const load = useCallback(async () => {
    await Promise.resolve()
    setLoading(true); setError('')
    try {
      const result = await schoolApi.subscriptionBilling()
      setBilling(result)
      setAsOf(Date.now())
      const configuredPlans = result.plans || []
      const currentPlan = result.subscription?.plan
      setPlan(configuredPlans.some(item => item.key === currentPlan) ? currentPlan : configuredPlans[0]?.key || 'standard')
    } catch (failure) { setError(failure.message || 'Could not load subscription billing.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  async function renew() {
    setBusy(true); setError(''); setNotice('')
    try {
      const periodMonths = Number(months)
      if (!orderAttempt.current || orderAttempt.current.plan !== plan || orderAttempt.current.months !== periodMonths) {
        orderAttempt.current = { key: crypto.randomUUID(), plan, months: periodMonths }
      }
      const order = await schoolApi.createSubscriptionOrder(plan, periodMonths, orderAttempt.current.key)
      orderAttempt.current = null
      await loadRazorpay()
      const checkout = new window.Razorpay({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency,
        name: 'School Portal',
        description: `${plan} plan · ${months} months`,
        order_id: order.order_id,
        handler: async result => {
          try {
            const verified = await schoolApi.verifySubscriptionPayment({
              order_id: result.razorpay_order_id,
              payment_id: result.razorpay_payment_id,
              signature: result.razorpay_signature,
            })
            setNotice(verified.message || 'Subscription renewed.')
            await load()
          } catch (failure) {
            const message = failure.message || 'Payment verification failed.'
            await load()
            setError(message)
          }
          finally { setBusy(false) }
        },
        modal: { ondismiss: () => setBusy(false) },
        theme: { color: '#51419a' },
      })
      checkout.on('payment.failed', failure => {
        setError(failure.error?.description || 'The payment was not completed.')
        setBusy(false)
      })
      checkout.open()
    } catch (failure) {
      setError(failure.message || 'Could not start subscription payment.')
      setBusy(false)
    }
  }

  if (loading) return <section className="data-panel"><div className="history-loading">Loading subscription billing…</div></section>
  const subscription = billing?.subscription || {}
  const selectedPlan = billing?.plans?.find(item => item.key === plan)
  const trialing = (subscription.effective_status || subscription.status) === 'trialing'
  const trialEnd = subscription.trial_ends_at ? new Date(subscription.trial_ends_at) : null
  const trialDaysLeft = trialEnd && asOf !== null && !Number.isNaN(trialEnd.getTime()) ? Math.max(0, Math.ceil((trialEnd.getTime() - asOf) / 86400000)) : null
  return <section className="data-panel subscription-billing">
    <div className="panel-title"><div><span>School account</span><h2>Subscription and billing</h2></div><CreditCard/></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    {notice && <div className="success-notice" role="status">{notice}</div>}
    <div className="subscription-billing-summary"><div><small>Current plan</small><b>{subscription.effective_plan || subscription.plan || '—'}</b></div><div><small>Access status</small><b>{subscription.effective_status || subscription.status || '—'}</b></div><div><small>Access through</small><b>{date(subscription.plan_ends_at || subscription.trial_ends_at)}</b></div></div>
    {trialing && <div className="api-notice trial-conversion-notice"><b>{trialDaysLeft === null ? 'Your school is on a trial.' : trialDaysLeft === 0 ? 'Your trial ends today.' : `${trialDaysLeft} days left in your trial.`}</b><span>Choose a plan and period below to convert the trial. Your school setup and records stay in place.</span></div>}
    {!billing?.pricing_available && <div className="api-notice"><b>Online renewals are not configured yet.</b><span>The school can still review subscription dates and payment history. Ask the platform administrator to configure plan prices and Razorpay.</span></div>}
    <div className="subscription-renewal-form"><label>Plan<select value={plan} onChange={event => setPlan(event.target.value)}>{billing?.plans?.map(item => <option key={item.key} value={item.key}>{item.name}{item.price_per_month_inr ? ` · ${inr(item.price_per_month_inr)}/month` : ''}</option>)}</select></label><label>Period<select value={months} onChange={event => setMonths(Number(event.target.value))}><option value={1}>1 month</option><option value={3}>3 months</option><option value={6}>6 months</option><option value={12}>12 months</option></select></label><div className="subscription-renewal-total"><small>Estimated total</small><b>{selectedPlan?.price_per_month_inr ? inr(Number(selectedPlan.price_per_month_inr) * months) : 'Price unavailable'}</b></div><button className="button" disabled={busy || !billing?.pricing_available || !selectedPlan?.price_per_month_inr} onClick={renew}><CreditCard size={16}/>{busy ? 'Waiting for payment…' : trialing ? 'Choose plan and convert trial' : 'Renew subscription'}</button><button className="button button-small button-ghost" disabled={busy} onClick={load}><RefreshCw size={15}/>Refresh</button></div>
    <div className="panel-title subscription-payment-heading"><div><span>Receipts and renewals</span><h3>Payment history</h3></div><b>{billing?.payments?.length || 0} records</b></div>
    {billing?.payments?.some(item => item.status === 'created') && <p className="api-notice">A payment is awaiting confirmation. Use Refresh to check its latest status; a successful provider payment will renew access automatically.</p>}
    {!billing?.payments?.length ? <p>No subscription payments have been recorded.</p> : <div className="table-wrap"><table><thead><tr><th>Date</th><th>Plan</th><th>Period</th><th>Amount</th><th>Status</th><th>Access end</th><th>Receipt</th></tr></thead><tbody>{billing.payments.map(item => <tr key={item.id}><td>{date(item.created_at)}</td><td>{item.plan}</td><td>{item.period_months} month(s)</td><td>{inr(item.amount_inr)}</td><td><span className={`subscription-payment-status is-${item.status}`}>{paymentStatus(item)}</span>{item.status === 'failed' && item.failure_reason && <small className="subscription-payment-error">{item.failure_reason}</small>}</td><td>{date(item.access_ends_at)}</td><td>{item.status === 'paid' ? <button className="button button-small button-ghost" onClick={() => schoolApi.downloadSubscriptionReceipt(item.id)}><Download size={14}/>Download</button> : '—'}</td></tr>)}</tbody></table></div>}
  </section>
}
