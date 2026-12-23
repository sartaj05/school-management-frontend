import { createElement } from 'react'

export default function ErrorState({ title, message, retryLabel = 'Try again', onRetry }) {
  return createElement(
    'div',
    { className: 'api-notice', role: 'alert' },
    createElement('b', null, title),
    createElement('span', null, message),
    createElement('button', { type: 'button', onClick: onRetry }, retryLabel),
  )
}
