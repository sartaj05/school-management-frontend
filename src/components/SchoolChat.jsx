import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, MessageCircle, Plus, Search, Send, UsersRound } from 'lucide-react'
import { api, downloadApi, schoolChatRealtimeUrl } from '../lib/api'
import './SchoolChat.css'
import './SchoolChatGroups.css'

function timeLabel(value) {
  if (!value) return ''
  return new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function syncReadReceipts(setMessages, row, userId) {
  if (!row?.partner_read_at) return
  setMessages(current => {
    let changed = false
    const next = current.map(item => {
      if (item.sender_user_id !== Number(userId)) return item
      const read = new Date(row.partner_read_at) >= new Date(item.created_at)
      if (read === item.read_by_recipient) return item
      changed = true
      return { ...item, read_by_recipient: read }
    })
    return changed ? next : current
  })
}

export default function SchoolChat({ user, initialConversationId }) {
  const [chats, setChats] = useState([])
  const [contacts, setContacts] = useState([])
  const [selected, setSelected] = useState(initialConversationId || null)
  const [conversation, setConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [newContact, setNewContact] = useState(null)
  const [search, setSearch] = useState('')
  const [pane, setPane] = useState('chats')
  const [draft, setDraft] = useState('')
  const [attachment, setAttachment] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [groupTitle, setGroupTitle] = useState('')
  const [groupSelection, setGroupSelection] = useState([])
  const [memberDialog, setMemberDialog] = useState(false)
  const [groupMembers, setGroupMembers] = useState([])
  const [groupContacts, setGroupContacts] = useState([])
  const [memberSelection, setMemberSelection] = useState([])
  const latestId = useRef(0)
  const messageList = useRef(null)

  const loadChats = useCallback(async () => {
    const result = await api(`/messages/direct/conversations?${new URLSearchParams({ q: search })}`)
    setChats(result.data || [])
    const active = result.data?.find(row => row.id === selected)
    syncReadReceipts(setMessages, active, user?.id)
  }, [search, selected, user?.id])

  useEffect(() => {
    let live = true
    const refresh = async () => {
      if (document.hidden) return
      try {
        const result = await api(`/messages/direct/conversations?${new URLSearchParams({ q: search })}`)
        if (live) {
          setChats(result.data || [])
          const active = result.data?.find(row => row.id === selected)
          syncReadReceipts(setMessages, active, user?.id)
        }
      } catch (failure) { if (live) setError(failure.message) }
    }
    refresh()
    const timer = setInterval(refresh, 60000)
    window.addEventListener('eduflow:school-chat-changed', refresh)
    return () => { live = false; clearInterval(timer); window.removeEventListener('eduflow:school-chat-changed', refresh) }
  }, [search, selected, user?.id])

  useEffect(() => {
    if (pane !== 'contacts' && pane !== 'group') return undefined
    let live = true
    const timer = setTimeout(() => api(`/messages/direct/contacts?${new URLSearchParams({ q: search, limit: pane === 'group' ? '50' : '30' })}`)
      .then(result => { if (live) setContacts(result.data || []) })
      .catch(failure => { if (live) setError(failure.message) }), 200)
    return () => { live = false; clearTimeout(timer) }
  }, [pane, search])

  useEffect(() => {
    if (!selected) { latestId.current = 0; return undefined }
    let live = true
    let running = false
    latestId.current = 0
    const refresh = async () => {
      if (running || document.hidden) return
      running = true
      try {
        const after = latestId.current ? `?after_id=${latestId.current}` : ''
        const result = await api(`/messages/direct/conversations/${selected}${after}`)
        if (!live) return
        setConversation(result.conversation)
        if (result.data?.length) {
          setMessages(current => [...current, ...result.data.filter(item => item.id > latestId.current)])
          latestId.current = Math.max(latestId.current, ...result.data.map(item => item.id))
        }
      } catch (failure) { if (live) setError(failure.message) }
      finally { running = false }
    }
    refresh()
    const timer = setInterval(refresh, 60000)
    window.addEventListener('eduflow:school-chat-changed', refresh)
    return () => { live = false; clearInterval(timer); window.removeEventListener('eduflow:school-chat-changed', refresh) }
  }, [selected])

  useEffect(() => {
    let disposed = false
    let socket
    let reconnectTimer
    let heartbeatTimer
    let authTimer
    let attempts = 0
    const clearTimers = () => {
      clearTimeout(reconnectTimer)
      clearTimeout(authTimer)
      clearInterval(heartbeatTimer)
    }
    const reconnect = () => {
      if (disposed || reconnectTimer) return
      const delay = Math.min(30000, 1000 * (2 ** Math.min(attempts, 5)))
      attempts += 1
      reconnectTimer = setTimeout(() => { reconnectTimer = null; connect() }, delay)
    }
    const connect = () => {
      if (disposed) return
      const token = sessionStorage.getItem('school_access_token')
      if (!token) { reconnect(); return }
      try { socket = new WebSocket(schoolChatRealtimeUrl()) }
      catch { reconnect(); return }
      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'authenticate', token }))
        authTimer = setTimeout(() => socket?.close(), 8000)
      }
      socket.onmessage = event => {
        try {
          const message = JSON.parse(event.data)
          if (message.type === 'ready') {
            attempts = 0
            clearTimeout(authTimer)
            heartbeatTimer = setInterval(() => {
              if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }))
            }, 20000)
          } else if (message.type === 'chat_changed') {
            window.dispatchEvent(new Event('eduflow:school-chat-changed'))
          } else if (message.type === 'ping' && socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'pong' }))
          } else if (message.type === 'reauthenticate') {
            socket?.close()
          }
        } catch { /* Ignore malformed events and keep the authenticated API as fallback. */ }
      }
      socket.onerror = () => socket?.close()
      socket.onclose = () => {
        clearTimers()
        reconnect()
      }
    }
    connect()
    return () => {
      disposed = true
      clearTimers()
      socket?.close()
    }
  }, [])

  useEffect(() => {
    messageList.current?.scrollTo({ top: messageList.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  async function send(event) {
    event.preventDefault()
    const body = draft.trim()
    if ((!body && !attachment) || busy) return
    setBusy(true)
    setError('')
    try {
      const result = selected
        ? await api(`/messages/direct/conversations/${selected}/messages`, { method: 'POST', body: JSON.stringify({ body, attachment_file_id: attachment?.id }) })
        : await api('/messages/direct/conversations', { method: 'POST', body: JSON.stringify({ recipient_user_id: newContact.id, body, attachment_file_id: attachment?.id }) })
      setDraft('')
      setAttachment(null)
      if (!selected) { setSelected(result.conversation_id); setNewContact(null); setPane('chats') }
      await loadChats()
    } catch (failure) { setError(failure.message || 'Message could not be sent. Please retry.') }
    finally { setBusy(false) }
  }

  async function uploadAttachment(file) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const form = new FormData()
      form.append('category', 'message')
      form.append('file', file)
      const result = await api('/documents/files', { method: 'POST', body: form })
      setAttachment({ id: result.file.id, name: result.file.original_filename })
    } catch (failure) { setError(failure.message || 'Attachment upload failed.') }
    finally { setBusy(false) }
  }

  async function createGroup(event) {
    event.preventDefault()
    if (busy || !groupTitle.trim() || !groupSelection.length) return
    setBusy(true)
    setError('')
    try {
      const result = await api('/messages/groups', {
        method: 'POST',
        body: JSON.stringify({ title: groupTitle.trim(), member_user_ids: groupSelection }),
      })
      setSelected(result.conversation_id)
      setConversation({ id: result.conversation_id, kind: 'group', title: groupTitle.trim(), partner_name: groupTitle.trim(), partner_role: 'Group', member_role: 'owner' })
      setGroupTitle('')
      setGroupSelection([])
      setPane('chats')
    } catch (failure) { setError(failure.message || 'Group could not be created.') }
    finally { setBusy(false) }
  }

  async function showGroupMembers() {
    if (!selected || conversation?.kind !== 'group') return
    setBusy(true)
    setError('')
    try {
      const [detail, people] = await Promise.all([
        api(`/messages/direct/conversations/${selected}`),
        api('/messages/direct/contacts?limit=50'),
      ])
      setConversation(detail.conversation)
      setGroupMembers(detail.conversation.members || [])
      setGroupContacts(people.data || [])
      setMemberSelection([])
      setMemberDialog(true)
    } catch (failure) { setError(failure.message || 'Group membership could not be loaded.') }
    finally { setBusy(false) }
  }

  async function addGroupMembers() {
    if (!selected || !memberSelection.length || busy) return
    setBusy(true)
    try {
      await api(`/messages/groups/${selected}/members`, {
        method: 'POST', body: JSON.stringify({ member_user_ids: memberSelection }),
      })
      const detail = await api(`/messages/direct/conversations/${selected}`)
      setConversation(detail.conversation)
      setGroupMembers(detail.conversation.members || [])
      setMemberSelection([])
    } catch (failure) { setError(failure.message || 'Members could not be added.') }
    finally { setBusy(false) }
  }

  async function removeGroupMember(memberId) {
    if (!selected || busy) return
    setBusy(true)
    try {
      await api(`/messages/groups/${selected}/members/${memberId}`, { method: 'DELETE' })
      setGroupMembers(current => current.filter(member => member.id !== memberId))
    } catch (failure) { setError(failure.message || 'Member could not be removed.') }
    finally { setBusy(false) }
  }

  function openChat(row) {
    setSelected(row.id)
    setConversation({ ...row, partner_id: row.partner_id, partner_name: row.partner_name, partner_role: row.partner_role })
    setMessages([])
    latestId.current = 0
    setNewContact(null)
    setDraft('')
    setAttachment(null)
    setError('')
  }

  function startChat(contact) {
    const existing = chats.find(row => row.kind === 'direct' && row.partner_id === contact.id)
    if (existing) openChat(existing)
    else {
      setSelected(null)
      setNewContact(contact)
      setConversation({ partner_id: contact.id, partner_name: contact.name, partner_role: contact.role })
      setMessages([])
      setDraft('')
      setAttachment(null)
    }
    setPane('chats')
    setError('')
  }

  const active = conversation || (newContact && { partner_name: newContact.name, partner_role: newContact.role })

  return <section className={`school-chat${active ? ' has-active-chat' : ''}`} aria-label="School chat">
    <aside className="school-chat-sidebar">
      <div className="school-chat-sidebar-head"><div><span>YOUR SCHOOL</span><h3>School chat</h3></div><div className="school-chat-head-actions"><button type="button" aria-label="Start a new chat" onClick={() => { setPane('contacts'); setSearch(''); setNewContact(null); setSelected(null); setConversation(null); setMessages([]); setAttachment(null) }}><Plus size={18}/></button><button type="button" aria-label="Create a group chat" onClick={() => { setPane('group'); setSearch(''); setGroupSelection([]); setGroupTitle(''); setNewContact(null); setSelected(null); setConversation(null); setMessages([]); setAttachment(null) }}><UsersRound size={17}/></button></div></div>
      <div className="school-chat-search"><Search size={16}/><input aria-label="Search chats or school contacts" placeholder="Search people or chats" value={search} onChange={event => setSearch(event.target.value)}/></div>
      <div className="school-chat-tabs"><button type="button" className={pane === 'chats' ? 'active' : ''} onClick={() => setPane('chats')}>Chats</button><button type="button" className={pane === 'contacts' ? 'active' : ''} onClick={() => setPane('contacts')}>People</button><button type="button" className={pane === 'group' ? 'active' : ''} onClick={() => { setPane('group'); setGroupSelection([]) }}>New group</button></div>
      <div className="school-chat-list">
        {pane === 'chats' ? <>
          {chats.map(row => <button type="button" key={row.id} className={`school-chat-list-item${selected === row.id ? ' selected' : ''}`} onClick={() => openChat(row)}>
            <span className="school-chat-avatar">{row.kind === 'group' ? <UsersRound size={17}/> : row.partner_name?.slice(0, 1)?.toUpperCase() || 'U'}</span><span className="school-chat-list-copy"><b>{row.partner_name}</b><small>{row.last_message || (row.kind === 'group' ? `${row.member_count} members` : row.partner_role)}</small></span><span className="school-chat-list-meta">{row.unread_count > 0 && <i>{row.unread_count}</i>}<small>{timeLabel(row.last_message_at)}</small></span>
          </button>)}
          {!chats.length && <div className="school-chat-empty">No chats yet. Choose <b>School contacts</b> to message someone.</div>}
        </> : pane === 'group' ? <>
          <form className="school-chat-group-form" onSubmit={createGroup}>
            <label>Group name<input value={groupTitle} maxLength={100} onChange={event => setGroupTitle(event.target.value)} placeholder="e.g. Class 8A parents" required/></label>
            <p>Select at least one other active school member. You’ll be the group owner.</p>
            <button type="submit" disabled={busy || !groupTitle.trim() || !groupSelection.length}>{busy ? 'Creating…' : `Create group (${groupSelection.length + 1})`}</button>
          </form>
          {contacts.map(contact => <label key={contact.id} className="school-chat-group-choice"><input type="checkbox" checked={groupSelection.includes(contact.id)} onChange={event => setGroupSelection(current => event.target.checked ? [...current, contact.id] : current.filter(id => id !== contact.id))}/><span className="school-chat-avatar">{contact.name?.slice(0, 1)?.toUpperCase() || 'U'}</span><span className="school-chat-list-copy"><b>{contact.name}</b><small>{contact.role}</small></span></label>)}
          {!contacts.length && <div className="school-chat-empty">No active school contacts match this search.</div>}
        </> : <>
          {contacts.map(contact => <button type="button" key={contact.id} className="school-chat-list-item" onClick={() => startChat(contact)}>
            <span className="school-chat-avatar">{contact.name?.slice(0, 1)?.toUpperCase() || 'U'}</span><span className="school-chat-list-copy"><b>{contact.name}</b><small>{contact.role}</small></span><MessageCircle size={16}/>
          </button>)}
          {!contacts.length && <div className="school-chat-empty">No active school contacts match this search.</div>}
        </>}
      </div>
      <div className="school-chat-self">Signed in as <b>{user?.name || 'School member'}</b></div>
    </aside>
    <div className="school-chat-main">
      {active ? <>
        <header className="school-chat-header"><button className="school-chat-back" type="button" onClick={() => { setSelected(null); setNewContact(null); setConversation(null); setMessages([]); setPane('chats'); setAttachment(null) }} aria-label="Back to chat list"><ChevronLeft size={19}/></button><span className="school-chat-avatar">{active.kind === 'group' ? <UsersRound size={17}/> : active.partner_name?.slice(0, 1)?.toUpperCase() || 'U'}</span><div><b>{active.partner_name}</b><small>{active.kind === 'group' ? `${active.member_count || active.members?.length || ''} members · Same school` : `${active.partner_role} · Same school`}</small></div>{active.kind === 'group' && active.member_role === 'owner' && <button className="school-chat-manage" type="button" onClick={showGroupMembers}>Members</button>}</header>
        {error && <p className="school-chat-error" role="alert">{error}</p>}
        <div className="school-chat-messages" ref={messageList} aria-live="polite">
          {!messages.length && <div className="school-chat-first-message">Start a conversation with {active.partner_name}.</div>}
          {messages.map(message => <article key={message.id} className={`school-chat-message${message.sender_user_id === Number(user?.id) ? ' own' : ''}`}><b>{message.sender_name}</b>{message.body && <p>{message.body}</p>}{message.attachment_file_id && <button type="button" className="school-chat-attachment" onClick={() => downloadApi(`/documents/files/${message.attachment_file_id}`, message.attachment_filename || 'chat-attachment').catch(failure => setError(failure.message))}>📎 {message.attachment_filename || 'Download attachment'}</button>}<small>{timeLabel(message.created_at)}{message.sender_user_id === Number(user?.id) ? ` · ${message.read_by_recipient ? 'Read' : 'Sent'}` : ''}</small></article>)}
        </div>
        <form className="school-chat-compose" onSubmit={send}>{attachment && <div className="school-chat-attachment-pending">📎 {attachment.name}<button type="button" disabled={busy} onClick={() => setAttachment(null)}>Remove</button></div>}<textarea aria-label="Write a message" placeholder="Write a message…" value={draft} maxLength={2000} rows={2} disabled={busy} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form.requestSubmit() } }}/><label className="school-chat-attach-button" title="Attach a photo or PDF"><input aria-label="Attach a photo or PDF" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" disabled={busy} onChange={event => { uploadAttachment(event.target.files?.[0]); event.target.value = '' }}/><span>Attach</span></label><button type="submit" aria-label="Send message" disabled={busy || (!draft.trim() && !attachment)}><Send size={17}/></button></form>
      </> : <div className="school-chat-welcome"><span><MessageCircle size={27}/></span><h3>Chat with your school</h3><p>Start a private conversation with any active member of your school.</p><button type="button" onClick={() => { setPane('contacts'); setSearch('') }}>Browse school contacts</button></div>}
    </div>
    {memberDialog && <div className="school-chat-dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setMemberDialog(false) }}><section className="school-chat-dialog" role="dialog" aria-modal="true" aria-labelledby="school-chat-members-title"><header><h3 id="school-chat-members-title">Manage group members</h3><button type="button" onClick={() => setMemberDialog(false)} aria-label="Close members dialog">×</button></header><p>Only the group owner can change membership.</p><div className="school-chat-member-list">{groupMembers.map(member => <div key={member.id}><span><b>{member.name}</b><small>{member.role} · {member.member_role}</small></span>{member.member_role !== 'owner' && <button type="button" disabled={busy} onClick={() => removeGroupMember(member.id)}>Remove</button>}</div>)}</div><h4>Add active school members</h4><div className="school-chat-member-options">{groupContacts.filter(person => !groupMembers.some(member => member.id === person.id)).map(person => <label key={person.id}><input type="checkbox" checked={memberSelection.includes(person.id)} onChange={event => setMemberSelection(current => event.target.checked ? [...current, person.id] : current.filter(id => id !== person.id))}/>{person.name} <small>{person.role}</small></label>)}</div><button className="school-chat-add-members" type="button" disabled={busy || !memberSelection.length} onClick={addGroupMembers}>{busy ? 'Saving…' : 'Add selected members'}</button></section></div>}
  </section>
}
