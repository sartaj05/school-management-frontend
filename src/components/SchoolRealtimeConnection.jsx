import { useEffect } from 'react'
import { schoolChatRealtimeUrl } from '../lib/api'

/** One tenant-scoped socket dispatches change signals; REST remains authoritative. */
export default function SchoolRealtimeConnection({ enabled = true }) {
  useEffect(() => {
    if (!enabled) return undefined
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
          } else if (message.type === 'notification_changed') {
            window.dispatchEvent(new Event('eduflow:notification-changed'))
          } else if (message.type === 'ping' && socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'pong' }))
          } else if (message.type === 'reauthenticate') {
            socket?.close()
          }
        } catch { /* REST remains the recovery path for malformed or missed events. */ }
      }
      socket.onerror = () => socket?.close()
      socket.onclose = () => { clearTimers(); reconnect() }
    }
    connect()
    return () => {
      disposed = true
      clearTimers()
      socket?.close()
    }
  }, [enabled])
  return null
}
