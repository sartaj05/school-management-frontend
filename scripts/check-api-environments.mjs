import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function validateApiEnvironmentUrls(stagingValue, productionValue, { requireBoth = false } = {}) {
  const staging = String(stagingValue ?? '').trim()
  const production = String(productionValue ?? '').trim()
  const problems = []
  if (requireBoth && (!staging || !production)) {
    problems.push('STAGING_API_BASE_URL and PRODUCTION_API_BASE_URL are both required.')
  }

  const parsed = {}
  for (const [name, value] of [['staging', staging], ['production', production]]) {
    if (!value) continue
    try {
      const url = new URL(value)
      if (url.protocol !== 'https:' || !url.pathname.endsWith('/api/v1') || url.search || url.hash || url.username || url.password) {
        problems.push(`${name} API URL must be an HTTPS /api/v1 URL without credentials, query, or fragment.`)
      }
      parsed[name] = url
    } catch {
      problems.push(`${name} API URL must be absolute HTTPS.`)
    }
  }
  if (parsed.staging && parsed.production && parsed.staging.origin === parsed.production.origin) {
    problems.push('Staging and production API URLs must use different origins.')
  }
  return problems
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const problems = validateApiEnvironmentUrls(
    process.env.STAGING_API_BASE_URL,
    process.env.PRODUCTION_API_BASE_URL,
    { requireBoth: process.argv.includes('--require-both') },
  )
  if (problems.length) {
    for (const problem of problems) console.error(problem)
    process.exit(1)
  }
  console.log('Staging and production API URL configuration is valid.')
}

