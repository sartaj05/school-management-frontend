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

const offlineSuggestions = [
  'How do I record attendance?',
  'How do I publish the timetable?',
  'How do I review assignments?',
]

function offlineAnswer(question, role) {
  const text = question.toLowerCase()
  const personalData = /\b(my|our|this month|today|current|how many|what is due|which students|student's|student’s|attendance percentage|fee balance|payment status)\b/.test(text)
    || /\b(show|list|give me)\s+(my|our|school|platform|attendance|fees|students|teachers|parents|subscriptions)\b/.test(text)
  if (personalData) {
    return 'I can’t read school records while the school API is unreachable, so I won’t guess. Reconnect the school API and ask again, or open the relevant portal page to view the current records.'
  }
  if (/attendance|present|absent/.test(text)) {
    return role === 'Parent' || role === 'Student'
      ? 'To check attendance, open your student portal and choose Attendance. Teachers can record attendance from the Attendance module by selecting a class and date.'
      : 'Open Attendance, choose the class and date, mark each student present or absent, then save. Use Attendance Reports to review saved records.'
  }
  if (/timetable|schedule|period/.test(text)) {
    return role === 'School Admin'
      ? 'Open the Timetable module to review the school schedule. To create a schedule, use the timetable planner, review the preview for conflicts, then publish it.'
      : 'Open Timetable in your portal to view the schedule. If a published time looks wrong, contact the school office.'
  }
  if (/exam|test|question bank/.test(text)) {
    return 'Open Online Exams to see available exams. Teachers can prepare questions and create exams; students can start an exam during its scheduled window.'
  }
  if (/fee|payment|invoice|receipt/.test(text)) {
    return 'Open Fees in the student or parent portal to review invoices and payment options. For a payment confirmation or receipt issue, contact the school accounts office.'
  }
  if (/assignment|homework|submission/.test(text)) {
    return 'Open Assignments in your portal to review due work and submit an answer or attachment. Teachers can review submissions from the Assignments module.'
  }
  if (/pickup|gate pass/.test(text)) {
    return 'Open Pickup Passes to add or approve a pickup person and request a time-limited gate pass. School staff verify the pass code and pickup identity at checkout.'
  }
  if (/service request|certificate|profile correction|fee query/.test(text)) {
    return 'Open Service Requests to submit a request and follow its status and comments. School administrators can assign requests to staff and set a due date.'
  }
  if (/message|chat|contact/.test(text)) {
    return 'Open School Chat to find an eligible school user and send a direct message. Your account and school permissions determine who appears in the directory.'
  }
  if (/how do i|where|help|use|open|find/.test(text)) {
    return 'I can give general guidance about attendance, timetables, exams, fees, assignments, pickup passes, and service requests. School-record answers need the school API connection.'
  }
  return 'I couldn’t match that to the built-in help topics. Try asking how to use attendance, timetables, exams, fees, assignments, pickup passes, or service requests. School-record answers need the school API connection.'
}

export default function EduFlowAssistant({ user }) {
  const [open, setOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([welcome])
  const [suggestions, setSuggestions] = useState(() => starterSuggestions(user?.role))
  const [busy, setBusy] = useState(false)
  const [apiUnavailable, setApiUnavailable] = useState(false)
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
    setSuggestions([])
    setMessages(current => [...current, { role: 'user', text: clean }])
    setBusy(true)
    try {
      const response = await schoolApi.assistantQuery(clean)
      setApiUnavailable(false)
      setMessages(current => [...current, { role: 'assistant', text: response.answer, mode: response.mode, source: response.source, asOf: response.as_of }])
      setSuggestions(response.suggestions || [])
    } catch {
      setApiUnavailable(true)
      setMessages(current => [...current, { role: 'assistant', text: offlineAnswer(clean, user?.role), mode: 'offline' }])
      setSuggestions(offlineSuggestions)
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
      {apiUnavailable && <div className="eduflow-assistant-connection" role="status">School API unavailable. Built-in guidance is active; personal school records and AI answers need a connection.</div>}
      <div className="eduflow-assistant-messages" ref={historyRef} aria-live="polite">
        {messages.map((item, index) => <article className={`eduflow-assistant-message is-${item.role}`} key={`${index}-${item.role}`}>
          <p>{item.text}</p>
          {item.role === 'assistant' && item.mode && <small>{item.mode === 'database' ? `From permitted ${item.source?.scope === 'linked_student' ? 'linked student' : item.source?.scope === 'platform' ? 'platform' : 'school'} records${item.asOf ? ` · As of ${new Date(item.asOf).toLocaleString()}` : ''}` : item.mode === 'ai' ? 'AI help · general guidance' : 'Built-in help'}</small>}
        </article>)}
        {busy && <article className="eduflow-assistant-message is-assistant" aria-label="Assistant is thinking"><p className="eduflow-assistant-typing">EduFlow is preparing an answer…</p></article>}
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
