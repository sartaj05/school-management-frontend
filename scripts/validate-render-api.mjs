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
if (apiUrl.protocol !== 'https:' || !pathname.endsWith('/api/v1') || pathname.endsWith('/') || apiUrl.search || apiUrl.hash) {
  console.error('VITE_API_BASE_URL must be an absolute HTTPS URL ending in /api/v1.')
  process.exit(1)
}

console.log(`Render API URL configured: ${apiUrl.origin}${pathname}`)
