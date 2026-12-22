import { createElement } from 'react'
import { Inbox } from 'lucide-react'

export default function EmptyState({ Icon = Inbox, title, message, actionLabel, onAction }) {
  return createElement(
    'div',
    { className: 'empty-state', role: 'status' },
    createElement(Icon, { 'aria-hidden': 'true' }),
    createElement('h3', null, title),
    createElement('p', null, message),
    actionLabel && onAction
      ? createElement('button', { type: 'button', className: 'text-action', onClick: onAction }, actionLabel)
      : null,
  )
}
