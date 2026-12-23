const raw = process.env.VITE_API_BASE_URL?.trim()

if (!raw) {
  console.error('VITE_API_BASE_URL is required for the Render frontend build.')
  process.exit(1)
}

let apiUrl
try {
  apiUrl = new URL(raw)
} catch {
  console.error('VITE_API_BASE_URL must be an absolute HTTPS URL ending in /api/v1.')
  process.exit(1)
}

const pathname = apiUrl.pathname
const host = apiUrl.hostname.toLowerCase()
const placeholderHost = host === 'example.com' || host.endsWith('.example.com') ||
  host.endsWith('.example.org') || host.endsWith('.invalid') || host === 'localhost' ||
  host.endsWith('.local') || host.endsWith('.test') || host.includes('placeholder') ||
  host.includes('your-api') || host.includes('demo')
if (apiUrl.protocol !== 'https:' || !pathname.endsWith('/api/v1') || pathname.endsWith('/') || apiUrl.search || apiUrl.hash || apiUrl.username || apiUrl.password || placeholderHost) {
  console.error('VITE_API_BASE_URL must be an absolute HTTPS URL ending in /api/v1.')
  process.exit(1)
}

console.log(`Render API URL configured: ${apiUrl.origin}${pathname}`)
