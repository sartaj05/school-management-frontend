const placeholders = new Set([
  'hello@eduflow.com',
  'support@eduflow.com',
  '+91 98765 43210',
  'Main Campus Road, School District, India',
  'Mon - Sat, 9:00 AM - 6:00 PM',
])

export function configuredContactValue(value) {
  const normalized = String(value || '').trim()
  return placeholders.has(normalized) ? '' : normalized
}
