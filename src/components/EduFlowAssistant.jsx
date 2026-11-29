import { useEffect, useRef, useState } from 'react'
import { Bot, ChevronDown, MessageCircle, Send, Sparkles, X } from 'lucide-react'
import { schoolApi } from '../lib/api'
import './EduFlowAssistant.css'

const starterSuggestions = role => {
  if (['Parent', 'Student'].includes(role)) return ['How is attendance this month?', 'What fees are due?', 'Show my timetable']
  if (role === 'Teacher') return ['Show my timetable', 'How do I record attendance?', 'How do I review assignments?']
  if (['School Admin', 'Accounts Staff'].includes(role)) return ['Show school overview', 'Show fee summary', 'How do I publish the timetable?']
  if (role === 'super_admin') return ['Show platform overview', 'How do I manage schools?', 'How do I review subscription payments?']
  return ['How do I use attendance?', 'How do I find reports?', 'How do I contact school support?']
}

const welcome = {
  role: 'assistant',
  text: 'Hi! I’m EduFlow Assistant. Ask me about your attendance, fees, timetable, exams, or assignments. I only use school records your account is allowed to see, and I never change records or process payments in chat.',
  mode: 'offline',
}

export default function EduFlowAssistant({ user }) {
  const [open, setOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([welcome])
  const [suggestions, setSuggestions] = useState(() => starterSuggestions(user?.role))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const historyRef = useRef(null)
  const formRef = useRef(null)

  useEffect(() => {
    historyRef.current?.scrollTo({ top: historyRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy, open])

  useEffect(() => {
    if (open) formRef.current?.querySelector('textarea')?.focus()
  }, [open])

  async function sendQuestion(value = question) {
    const clean = value.trim()
    if (!clean || busy) return
    setQuestion('')
    setError('')
    setSuggestions([])
    setMessages(current => [...current, { role: 'user', text: clean }])
    setBusy(true)
    try {
      const response = await schoolApi.assistantQuery(clean)
      setMessages(current => [...current, { role: 'assistant', text: response.answer, mode: response.mode }])
      setSuggestions(response.suggestions || [])
    } catch (failure) {
      setError(failure.message || 'The assistant is unavailable. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    sendQuestion()
  }

  return <>
    {open && <section className="eduflow-assistant" aria-label="EduFlow Assistant">
      <header className="eduflow-assistant-head">
        <span className="eduflow-assistant-mark"><Sparkles size={18}/></span>
        <div><b>EduFlow Assistant</b><small>{user?.role || 'School workspace'} · private data answers</small></div>
        <button type="button" aria-label="Minimize assistant" onClick={() => setOpen(false)}><ChevronDown size={19}/></button>
      </header>
      <div className="eduflow-assistant-privacy">School questions use role-scoped records. When enabled, general help questions go to the configured AI provider. School records stay in this portal; chat history is not saved.</div>
      <div className="eduflow-assistant-messages" ref={historyRef} aria-live="polite">
        {messages.map((item, index) => <article className={`eduflow-assistant-message is-${item.role}`} key={`${index}-${item.role}`}>
          <p>{item.text}</p>
          {item.role === 'assistant' && item.mode && <small>{item.mode === 'database' ? 'From your permitted school data' : item.mode === 'ai' ? 'AI help' : 'Built-in help'}</small>}
        </article>)}
        {busy && <article className="eduflow-assistant-message is-assistant" aria-label="Assistant is thinking"><p className="eduflow-assistant-typing">EduFlow is preparing an answer…</p></article>}
        {error && <p className="eduflow-assistant-error" role="alert">{error}</p>}
        {!busy && suggestions.length > 0 && <div className="eduflow-assistant-suggestions" aria-label="Suggested questions">
          {suggestions.map(item => <button type="button" key={item} onClick={() => sendQuestion(item)}>{item}</button>)}
        </div>}
      </div>
      <form className="eduflow-assistant-compose" onSubmit={submit} ref={formRef}>
        <textarea aria-label="Ask EduFlow Assistant" placeholder="Ask a school question…" value={question} maxLength={600} rows={2} disabled={busy} onChange={event => setQuestion(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit(event) } }}/>
        <button type="submit" aria-label="Send question" disabled={busy || !question.trim()}><Send size={17}/></button>
      </form>
      <footer className="eduflow-assistant-foot">Don’t share passwords, OTPs, or payment details.</footer>
    </section>}
    <button className={`eduflow-assistant-launcher${open ? ' is-open' : ''}`} type="button" aria-label={open ? 'Close EduFlow Assistant' : 'Open EduFlow Assistant'} aria-expanded={open} onClick={() => setOpen(value => !value)}>
      {open ? <X size={21}/> : <><MessageCircle size={20}/><span>Ask EduFlow</span><Bot size={18}/></>}
    </button>
  </>
}
