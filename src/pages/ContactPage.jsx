import { useEffect, useState } from 'react'
import { Mail, MapPin, Phone, Clock, Headphones } from 'lucide-react'
import PublicLayout from '../components/PublicLayout'
import { api } from '../lib/api'
import { translateUi } from '../lib/i18n'
import { configuredContactValue } from '../lib/publicContact'

export default function ContactPage({ language = 'en' }) {
  const [content, setContent] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', school_name: '', role: '', region: '', school_type: 'not_specified', student_count_band: 'not_specified', phone: '', message: '', website: '', contact_consent: false })
  const t = value => translateUi(language, value)
  const contactEmail = configuredContactValue(content?.contact_email)
  const contactPhone = configuredContactValue(content?.contact_phone)
  const contactAddress = configuredContactValue(content?.contact_address)
  const contactHours = configuredContactValue(content?.contact_hours)
  const supportEmail = configuredContactValue(content?.support_email)
  const supportPhone = configuredContactValue(content?.support_phone)

  async function submit(event) {
    event.preventDefault()
    setBusy(true); setError(''); setMessage('')
    try {
      const result = await api('/public/demo-requests', { method: 'POST', body: JSON.stringify(form) })
      setMessage(result.message || t('Your demo request has been received.'))
      setForm({ name: '', email: '', school_name: '', role: '', region: '', school_type: 'not_specified', student_count_band: 'not_specified', phone: '', message: '', website: '', contact_consent: false })
    } catch (requestError) { setError(requestError.message) } finally { setBusy(false) }
  }

  useEffect(() => {
    const load = async () => {
      try {
        const result = await api('/public/content')
        setContent(result.data || null)
      } catch (err) {
        setError(err.message)
      }
    }
    load()
  }, [])

  return (
    <PublicLayout language={language}>
      <main className="contact-page container">
        <section className="contact-hero">
          <span className="section-kicker">{t('Contact us')}</span>
          <h1>{t("We're here to help your school grow.")}</h1>
          <p>{content?.contact_message || t('We would love to hear from you and help your school grow.')}</p>
        </section>

        <section className="contact-grid">
          <article className="data-panel contact-card">
            <div className="panel-title">
              <div><span>{t('Get in touch')}</span><h2>{t('Contact details')}</h2></div>
            </div>
            <ul className="contact-list">
              {contactEmail && <li><Mail size={18} /><div><small>{t('Email')}</small><b>{contactEmail}</b></div></li>}
              {contactPhone && <li><Phone size={18} /><div><small>{t('Phone')}</small><b>{contactPhone}</b></div></li>}
              {contactAddress && <li><MapPin size={18} /><div><small>{t('Address')}</small><b>{contactAddress}</b></div></li>}
              {contactHours && <li><Clock size={18} /><div><small>{t('Hours')}</small><b>{contactHours}</b></div></li>}
              {(supportEmail || supportPhone) && <li><Headphones size={18} /><div><small>{t('Technical support')}</small>{supportEmail && <b>{supportEmail}</b>}{supportPhone && <b>{supportPhone}</b>}</div></li>}
              {!contactEmail && !contactPhone && !contactAddress && !supportEmail && !supportPhone && <li className="contact-unconfigured">{t('Use the demo request form and we will follow up with you.')}</li>}
            </ul>
          </article>

          <article className="data-panel contact-card highlight-card">
            <div className="panel-title">
              <div><span>{t('Questions?')}</span><h2>{t('Send us a note')}</h2></div>
            </div>
            <p>{t('Request a guided demo. Share your school details and we will follow up to arrange a time.')}</p>
            <form className="demo-request-form" onSubmit={submit}>
              <label>{t('Your name')}<input required maxLength={120} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
              <label>{t('Work email')}<input type="email" required maxLength={254} value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></label>
              <label>{t('School name')}<input required maxLength={180} value={form.school_name} onChange={event => setForm({ ...form, school_name: event.target.value })} /></label>
              <label>{t('Your role')}<input required maxLength={100} placeholder={t('Principal, administrator, owner…')} value={form.role} onChange={event => setForm({ ...form, role: event.target.value })} /></label>
              <label>{t('State or region (optional)')}<input maxLength={100} value={form.region} onChange={event => setForm({ ...form, region: event.target.value })} /></label>
              <label>{t('School type (optional)')}<select value={form.school_type} onChange={event => setForm({ ...form, school_type: event.target.value })}><option value="not_specified">Prefer not to say</option><option value="private">Private</option><option value="government">Government</option><option value="aided">Aided</option><option value="other">Other</option></select></label>
              <label>{t('Approximate student count (optional)')}<select value={form.student_count_band} onChange={event => setForm({ ...form, student_count_band: event.target.value })}><option value="not_specified">Prefer not to say</option><option value="under_250">Under 250</option><option value="250_999">250–999</option><option value="1000_2999">1,000–2,999</option><option value="3000_plus">3,000+</option></select></label>
              <label>{t('Phone (optional)')}<input type="tel" maxLength={40} value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></label>
              <label>{t('What would you like to see?')}<textarea maxLength={2000} rows={3} value={form.message} onChange={event => setForm({ ...form, message: event.target.value })} /></label>
              <label className="demo-consent"><input type="checkbox" required checked={form.contact_consent} onChange={event => setForm({ ...form, contact_consent: event.target.checked })} /><span>{t('You may contact me to arrange this demo. Please do not include student or sensitive personal information in this form.')}</span></label>
              <label className="demo-honeypot" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={event => setForm({ ...form, website: event.target.value })} /></label>
              <button className="button" type="submit" disabled={busy}>{busy ? t('Sending…') : t('Request a demo')}</button>
            </form>
            {message && <div className="success-notice" role="status">{message}</div>}
          </article>
        </section>

        {error && <div className="form-error" role="alert">{error}</div>}
      </main>
    </PublicLayout>
  )
}
