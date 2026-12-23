const API_BASE = import.meta.env?.VITE_API_BASE_URL || '/api/v1'

export function schoolChatRealtimeUrl() {
  const url = new URL(API_BASE, window.location.origin)
  url.pathname = `${url.pathname.replace(/\/$/, '')}/messages/realtime`
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.search = ''
  url.hash = ''
  return url.toString()
}

export function schoolLogoUrl(logoPath) {
  if (!logoPath) return ''
  const normalized = logoPath.replaceAll('\\', '/')
  const relativePath = normalized.includes('uploads/') ? normalized.split('uploads/').pop() : normalized
  const encodedPath = relativePath.split('/').map(encodeURIComponent).join('/')
  return `${API_BASE}/school/uploads/${encodedPath}`
}

export class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data }
}

function safeErrorMessage(value, fallback) {
  return String(value || fallback)
    .replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted token]')
    .replace(/\b(password|token|secret|api[_-]?key|authorization)\s*([:=])\s*[^\s,;]+/gi, '$1$2[redacted]')
    .replace(/https?:\/\/[^\s?#]+\?[^\s]+/gi, value => `${value.split('?')[0]}?[redacted query]`)
}

let refreshPromise = null
let sessionGeneration = 0
let observedRefreshToken
let observedAccessToken
let observedSessionId

function currentSessionGeneration() {
  const refreshToken = sessionStorage.getItem('school_refresh_token')
  const accessToken = sessionStorage.getItem('school_access_token')
  const sessionId = sessionStorage.getItem('school_session_id')
  if (refreshToken !== observedRefreshToken || accessToken !== observedAccessToken || sessionId !== observedSessionId) {
    observedAccessToken = accessToken
    observedSessionId = sessionId
    observedRefreshToken = refreshToken
    sessionGeneration += 1
  }
  return sessionGeneration
}

export function beginSession() {
  sessionStorage.setItem('school_session_id', crypto.randomUUID())
}

function requireSession(generation) {
  if (generation !== currentSessionGeneration()) throw new ApiError('School account changed. Please retry from the current account.', 409)
}

async function authenticatedFetch(path, options = {}) {
  const { retry = true, accountScope, sessionGuard = currentSessionGeneration(), ...fetchOptions } = options
  requireSession(sessionGuard)
  const token = sessionStorage.getItem('school_access_token')
  if (accountScope) {
    let currentScope
    try { const c = JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))); currentScope = `${c.schema_context}:${c.sub}` } catch { /* Signed out. */ }
    if (currentScope !== accountScope) throw new ApiError('School account changed. Reopen this draft.', 409)
  }
  const isForm = fetchOptions.body instanceof FormData
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      headers: {
        ...(!isForm && fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...fetchOptions.headers,
      },
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new ApiError(
      'The school API could not be reached. Check the deployed API URL, Flask health, and CORS settings.',
      503,
      { code: 'api_unreachable' },
    )
  }
  requireSession(sessionGuard)
  const refreshToken = sessionStorage.getItem('school_refresh_token')
  if (response.status === 401 && retry && refreshToken && path !== '/auth/refresh') {
    // A concurrent request may already have refreshed this same session while
    // this response was in flight. Retry once with its current credentials.
    if (token !== sessionStorage.getItem('school_access_token')) {
      return authenticatedFetch(path, { ...fetchOptions, accountScope, sessionGuard, retry: false })
    }
    try {
      if (!refreshPromise || refreshPromise.generation !== sessionGuard) {
        const flight = { generation: sessionGuard }
        flight.promise = refreshAccessToken(refreshToken, sessionGuard).finally(() => {
          if (refreshPromise === flight) refreshPromise = null
        })
        refreshPromise = flight
      }
      await refreshPromise.promise
      requireSession(sessionGuard)
      return authenticatedFetch(path, { ...fetchOptions, accountScope, sessionGuard, retry: false })
    } catch (error) {
      requireSession(sessionGuard)
      if (sessionStorage.getItem('school_refresh_token') !== refreshToken) throw new ApiError('School account changed. Reopen this draft.', 409)
      const temporary = !error.status || [408, 425, 429].includes(error.status) || (error.status >= 500 && error.data?.code !== 'invalid_response')
      if (temporary) {
        throw new ApiError('Session refresh is temporarily unavailable. Please retry when the connection is restored.', error.status || 503, { code: 'refresh_unavailable' })
      }
      sessionStorage.removeItem('school_access_token')
      sessionStorage.removeItem('school_refresh_token')
      sessionStorage.removeItem('school_session')
      sessionStorage.removeItem('school_session_id')
      window.dispatchEvent(new Event('school-session-expired'))
      throw error
    }
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    requireSession(sessionGuard)
    const isLogin = path === '/auth/login' || path === '/super-admin/login'
    const sentToken = fetchOptions.headers?.Authorization || (token ? `Bearer ${token}` : null)
    if (response.status === 401 && !refreshToken && token && !isLogin && sentToken === `Bearer ${token}`) {
      for (const key of ['school_access_token', 'school_refresh_token', 'school_session', 'school_session_id']) sessionStorage.removeItem(key)
      window.dispatchEvent(new Event('school-session-expired'))
    }
    throw new ApiError(safeErrorMessage(data.error || data.message || data.msg, `Request failed (HTTP ${response.status}). Please try again.`), response.status, data)
  }
  return { response, sessionGuard }
}

export async function api(path, options = {}) {
  const { validateResponse, ...requestOptions } = options
  const { response, sessionGuard } = await authenticatedFetch(path, requestOptions)
  return readJsonResponse(response, sessionGuard, validateResponse)
}

function invalidResponse() {
  return new ApiError('The server returned an invalid response. Check whether the operation completed before trying again.', 502, { code: 'invalid_response' })
}

async function readJsonResponse(response, sessionGuard, validateResponse) {
  if (response.status === 204) {
    requireSession(sessionGuard)
    if (validateResponse) throw invalidResponse()
    return {}
  }
  let data
  try { data = await response.json() } catch {
    requireSession(sessionGuard)
    throw invalidResponse()
  }
  requireSession(sessionGuard)
  if (!data || typeof data !== 'object' || (!Array.isArray(data) && !Object.keys(data).length)) throw invalidResponse()
  if (data.success === false) throw new ApiError(safeErrorMessage(data.message || data.error, 'The operation was not completed.'), response.status, data)
  if (validateResponse && !validateResponse(data)) throw invalidResponse()
  return data
}

const hasToken = value => typeof value === 'string' && value.trim().length > 0
const loginResponse = data => hasToken(data.token) && data.user && typeof data.user === 'object' && hasToken(data.user.role)
const creationResponse = data => data.success === true && hasToken(data.message)

async function downloadBlobApi(path, filename) {
  const { response, sessionGuard } = await authenticatedFetch(path)
  const blob = await response.blob()
  requireSession(sessionGuard)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const disposition = response.headers.get('content-disposition') || ''
  const storedName = disposition.match(/filename="?([^";]+)"?/i)?.[1]?.split(/[\\/]/).pop()?.replace(/[\r\n]/g, '')
  link.href = url; link.download = storedName || filename
  document.body.appendChild(link); link.click(); link.remove()
  // Keep the blob alive until the browser has started reading the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function downloadApi(path, filename) {
  const privateFile = path.match(/^\/documents\/files\/(\d+)\/?$/)
  if (!privateFile) return downloadBlobApi(path, filename)

  try {
    const signed = await api(`/documents/files/${privateFile[1]}/download-url`, {
      cache: 'no-store',
      validateResponse: data => typeof data.url === 'string' && data.url.length > 0,
    })
    const url = new URL(signed.url, window.location.origin)
    if (!['http:', 'https:'].includes(url.protocol)) throw invalidResponse()
    const link = document.createElement('a')
    link.href = url.toString()
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.download = filename || ''
    document.body.appendChild(link)
    link.click()
    link.remove()
  } catch (error) {
    // Local storage has no presigned URL support; preserve its authenticated stream path.
    if (error.status === 409) return downloadBlobApi(path, filename)
    throw error
  }
}

export async function blobApi(path, options = {}) {
  const { response, sessionGuard } = await authenticatedFetch(path, options)
  const blob = await response.blob()
  requireSession(sessionGuard)
  return blob
}


async function refreshAccessToken(refreshToken, generation) {
  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${refreshToken}` },
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    requireSession(generation)
    throw new ApiError(safeErrorMessage(data.message || data.error || data.msg, 'Unable to refresh your session.'), response.status, data)
  }
  const data = await readJsonResponse(response, generation, data => hasToken(data.token) && hasToken(data.refresh_token))
  if (sessionStorage.getItem('school_refresh_token') !== refreshToken) throw new ApiError('School account changed during session refresh.', 409)
  sessionStorage.setItem('school_access_token', data.token)
  sessionStorage.setItem('school_refresh_token', data.refresh_token)
  observedRefreshToken = data.refresh_token
  observedAccessToken = data.token
  const session = JSON.parse(sessionStorage.getItem('school_session') || '{}')
  sessionStorage.setItem('school_session', JSON.stringify({ ...session, token: data.token, refresh_token: data.refresh_token }))
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event('school-session-refreshed'))
  }
  return data
}

async function revokeToken(path, token) {
  // Logout owns captured credentials and must survive local logout/account switches.
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new ApiError('Server logout could not be confirmed.', response.status)
}

export const schoolApi = {
  assistantQuery: (question) => api('/assistant/query', { method: 'POST', body: JSON.stringify({ question }) }),
  schoolLogin: (values) => api('/auth/login', { method: 'POST', body: JSON.stringify(values), validateResponse: loginResponse }),
  mfaStatus: () => api('/auth/mfa/status'),
  mfaSetup: () => api('/auth/mfa/setup', { method: 'POST' }),
  mfaEnable: (code) => api('/auth/mfa/enable', { method: 'POST', body: JSON.stringify({ code }) }),
  mfaDisable: (code) => api('/auth/mfa/disable', { method: 'POST', body: JSON.stringify({ code }) }),
  mfaRegenerateRecoveryCodes: (code) => api('/auth/mfa/recovery/regenerate', { method: 'POST', body: JSON.stringify({ code }) }),
  mfaAdminReset: (schoolId, userId) => api(`/super-admin/schools/${schoolId}/users/${userId}/mfa/reset`, { method: 'POST' }),
  publicContent: () => api('/public/content'),
  publicPlans: () => api('/public/plans'),
  updatePublicContent: (values) => api('/public/content', { method: 'PUT', body: values instanceof FormData ? values : toFormData(values) }),
  changePassword: (values) => api('/auth/change-password', { method: 'POST', body: JSON.stringify(values) }),
  forgotPassword: (values) => api('/auth/forgot-password', { method: 'POST', body: JSON.stringify(values) }),
  resetPassword: (values) => api('/auth/reset-password', { method: 'POST', body: JSON.stringify(values) }),
  logout: (refreshToken) => revokeToken('/auth/logout', refreshToken),
  logoutAccess: (accessToken) => revokeToken('/auth/logout/access', accessToken),
  profile: () => api('/auth/profile'),
  updateProfile: (values) => api('/auth/profile', { method: 'PUT', body: JSON.stringify(values) }),
  sessions: () => api('/auth/sessions'),
  revokeSession: (sessionId) => api(`/auth/sessions/${sessionId}`, { method: 'DELETE' }),
  superAdminLogin: (values) => api('/super-admin/login', { method: 'POST', body: JSON.stringify(values), validateResponse: loginResponse }),
  dashboard: () => api('/dashboard/home'),
  globalSearch: (query) => api(`/search?q=${encodeURIComponent(query)}`),
  featureAccess: () => api('/school/feature-access'),
  syncCheckpoint: () => api('/sync/checkpoint'),
  academicYears: () => api('/academic-years'),
  academicYearEnrollments: year => api(`/academic-years/${encodeURIComponent(year)}/enrollments`),
  createAcademicYear: (values) => api('/academic-years', { method: 'POST', body: JSON.stringify(values) }),
  archiveAcademicYear: (year) => api(`/academic-years/${encodeURIComponent(year)}/archive`, { method: 'PATCH' }),
  promoteStudents: (values) => api('/academic-years/promote', { method: 'POST', body: JSON.stringify(values) }),
  academicEnrollments: (year) => api(`/academic-years/${encodeURIComponent(year)}/enrollments`),
  people: () => api('/master/people'),
  academics: () => api('/master/academics'),
  settings: () => api('/master/settings'),
  schools: () => api('/school/list'),
  superAdminSchools: (filters = {}) => api(`/super-admin/schools?${new URLSearchParams(filters)}`),
  schoolAdminOptions: () => api('/super-admin/schools/admin-options'),
  superAdminSubscriptionPayments: (filters = {}) => api(`/super-admin/subscription-payments?${new URLSearchParams(filters)}`),
  platformAlerts: (status = 'all') => api(`/super-admin/platform-alerts?status=${encodeURIComponent(status)}`),
  markPlatformAlertRead: (alertId) => api(`/super-admin/platform-alerts/${alertId}/read`, { method: 'PATCH' }),
  markAllPlatformAlertsRead: () => api('/super-admin/platform-alerts/read-all', { method: 'POST' }),
  refundSubscriptionPayment: (paymentId, values) => api(`/super-admin/subscription-payments/${paymentId}/refund`, { method: 'POST', body: JSON.stringify(values) }),
  school: (schoolId) => api(`/school/${schoolId}`),
  subscriptionHistory: (schoolId, page = 1) => api(`/super-admin/schools/${schoolId}/subscription/history?page=${page}`),
  schoolSubscription: (schoolId) => api(`/super-admin/schools/${schoolId}/subscription`),
  updateSchoolSubscription: (schoolId, values) => api(`/super-admin/schools/${schoolId}/subscription`, { method: 'PATCH', body: JSON.stringify(values) }),
  subscriptionBilling: () => api('/school/subscription/billing'),
  createSubscriptionOrder: (plan, periodMonths, idempotencyKey) => api('/school/subscription/billing/orders', { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify({ plan, period_months: periodMonths }) }),
  verifySubscriptionPayment: values => api('/school/subscription/billing/verify', { method: 'POST', body: JSON.stringify(values) }),
  downloadSubscriptionReceipt: paymentId => downloadApi(`/school/subscription/billing/payments/${paymentId}/receipt`, `subscription-receipt-${paymentId}.pdf`),
  updateSchool: (schoolId, values) => api(`/school/${schoolId}`, { method: 'PUT', body: values instanceof FormData ? values : JSON.stringify(values) }),
  updateSchoolStatus: (schoolId, status) => api(`/school/${schoolId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  exportSchoolData: () => downloadApi('/school/data-export', 'school-data-export.zip'),
  createSchool: (values) => api('/school/setup', { method: 'POST', body: toFormData(values), validateResponse: creationResponse }),
  branches: (filters = {}) => api('/branches?' + new URLSearchParams(filters)),
  createBranch: (values) => api('/branches', { method: 'POST', body: JSON.stringify(values) }),
  updateBranchStatus: (branchId, status) => api('/branches/' + branchId + '/status', { method: 'PATCH', body: JSON.stringify({ status }) }),
  branchAccess: (branchId) => api('/branches/' + branchId + '/access'),
  saveBranchAccess: (branchId, values) => api('/branches/' + branchId + '/access', { method: 'POST', body: JSON.stringify(values) }),
  revokeBranchAccess: (branchId, accessId) => api('/branches/' + branchId + '/access/' + accessId, { method: 'DELETE' }),
  branchScope: () => api('/branches/my-scope'),
  consolidatedBranches: (groupName) => api('/branches/consolidated?group_name=' + encodeURIComponent(groupName)),
  students: (filters = {}) => api(`/student/all?${new URLSearchParams(filters)}`),
  studentDirectoryPage: ({ q = '', search = '', status = '', class_name = '', page = 1, per_page = 10 } = {}) => api(`/student/all?${new URLSearchParams({ q: q || search, status, class_name, page, per_page })}`),
  student: (studentId) => api(`/student/${studentId}`),
  updateStudent: (studentId, values) => api(`/student/${studentId}`, { method: 'PUT', body: JSON.stringify(values) }),
  deleteStudent: (studentId) => api(`/student/${studentId}`, { method: 'DELETE' }),
  teachers: (filters = {}) => api(`/teacher/all?${new URLSearchParams(filters)}`),
  teacherDirectoryPage: ({ q = '', search = '', status = '', department = '', page = 1, per_page = 10 } = {}) => api(`/teacher/all?${new URLSearchParams({ q: q || search, status, department, page, per_page })}`),
  teacherProfilePhoto: () => blobApi('/teacher/profile-photo'),
  teacher: (teacherId) => api(`/teacher/${teacherId}`),
  updateTeacher: (teacherId, values) => api(`/teacher/${teacherId}`, { method: 'PUT', body: JSON.stringify(values) }),
  deleteTeacher: (teacherId) => api(`/teacher/${teacherId}`, { method: 'DELETE' }),
  parents: (filters = {}) => api(`/parent/all?${new URLSearchParams(filters)}`),
  parentDirectoryPage: ({ q = '', search = '', status = '', page = 1, per_page = 100 } = {}) => api(`/parent/all?${new URLSearchParams({ q: q || search, status, page, per_page })}`),
  parent: (parentId) => api(`/parent/${parentId}`),
  updateParent: (parentId, values) => api(`/parent/${parentId}`, { method: 'PUT', body: JSON.stringify(values) }),
  createParentPortalAccount: (parentId, values) => api(`/parent/${parentId}/portal-account`, { method: 'POST', body: JSON.stringify(values) }),
  deleteParent: (parentId) => api(`/parent/${parentId}`, { method: 'DELETE' }),
  parentStudents: (parentId) => api(`/parent/${parentId}/students`),
  studentParents: (studentId) => api(`/parent/students/${studentId}/parents`),
  linkParentStudent: (parentId, values) => api(`/parent/${parentId}/students`, { method: 'POST', body: JSON.stringify(values) }),
  unlinkParentStudent: (parentId, studentId) => api(`/parent/${parentId}/students/${studentId}`, { method: 'DELETE' }),
  classes: (filters = {}) => api(`/class/all?${new URLSearchParams(filters)}`),
  schoolClass: (classId) => api(`/class/${classId}`),
  updateClass: (classId, values) => api(`/class/${classId}`, { method: 'PUT', body: JSON.stringify(values) }),
  deleteClass: (classId) => api(`/class/${classId}`, { method: 'DELETE' }),
  subjects: () => api('/subjects'),
  subject: (subjectId) => api(`/subjects/${subjectId}`),
  createSubject: (values) => api('/subjects', { method: 'POST', body: JSON.stringify(values) }),
  updateSubject: (subjectId, values) => api(`/subjects/${subjectId}`, { method: 'PUT', body: JSON.stringify(values) }),
  deleteSubject: (subjectId) => api(`/subjects/${subjectId}`, { method: 'DELETE' }),
  timetable: (filters = '') => api(`/timetable${filters ? `?${filters}` : ''}`),
  teacherAgenda: (from, to) => api(`/timetable/my-agenda?${new URLSearchParams({ from, to })}`),
  timetablePeriod: (periodId) => api(`/timetable/${periodId}`),
  createTimetablePeriod: (values) => api('/timetable', { method: 'POST', body: JSON.stringify(values) }),
  updateTimetablePeriod: (periodId, values) => api(`/timetable/${periodId}`, { method: 'PUT', body: JSON.stringify(values) }),
  deleteTimetablePeriod: (periodId) => api(`/timetable/${periodId}`, { method: 'DELETE' }),
  teacherClassAssignments: (filters = '') => api(`/teacher-class-assignment/list${filters ? `?${filters}` : ''}`),
  teacherClassAssignment: (assignmentId) => api(`/teacher-class-assignment/${assignmentId}`),
  createTeacherClassAssignment: (values) => api('/teacher-class-assignment/create', { method: 'POST', body: JSON.stringify(values) }),
  updateTeacherClassAssignment: (assignmentId, values) => api(`/teacher-class-assignment/${assignmentId}`, { method: 'PUT', body: JSON.stringify(values) }),
  deleteTeacherClassAssignment: (assignmentId) => api(`/teacher-class-assignment/${assignmentId}`, { method: 'DELETE' }),
  users: (superAdmin = false, filters = {}) => api(superAdmin ? `/super-admin/users?${new URLSearchParams(filters)}` : '/users'),
  updateUser: (userId, values) => api(`/super-admin/users/${userId}`, { method: 'PUT', body: JSON.stringify(values) }),
  updateUserStatus: (userId, values) => api(`/super-admin/users/${userId}/status`, { method: 'PATCH', body: JSON.stringify(values) }),
  updateTenantUser: (userId, values) => api(`/users/${userId}`, { method: 'PUT', body: JSON.stringify(values) }),
  updateTenantUserStatus: (userId, values) => api(`/users/${userId}/status`, { method: 'PATCH', body: JSON.stringify(values) }),
  createUser: (values) => api('/create-school-admin', { method: 'POST', body: JSON.stringify(values), validateResponse: creationResponse }),
  createStudent: (values) => api('/student/create', { method: 'POST', body: toFormData(values), validateResponse: creationResponse }),
  createTeacher: (values) => api('/teacher/create', { method: 'POST', body: toFormData(values) }),
  createParent: (values) => api('/parent/create', { method: 'POST', body: JSON.stringify(values) }),
  createClass: (values) => api('/class/create', { method: 'POST', body: JSON.stringify(values), validateResponse: creationResponse }),
  attendance: (date, className = 'All', section = 'All') => api(`/attendance/get?attendance_date=${date}&class_name=${encodeURIComponent(className)}&section=${encodeURIComponent(section)}`),
  attendanceReport: (filters = '') => api(`/attendance/report${filters ? `?${filters}` : ''}`),
  markAttendance: (values) => api('/attendance/mark', { method: 'POST', body: JSON.stringify(values) }),
  sendNotification: (type, values) => api(`/notifications/${type}`, { method: 'POST', body: JSON.stringify(values) }),
  notificationHistory: (limit = 50) => api(`/notifications/all?limit=${limit}`),
  notificationInbox: (limit = 50) => api(`/notifications/inbox?limit=${encodeURIComponent(limit)}`),
  markNotificationRead: (notificationId) => api(`/notifications/inbox/${notificationId}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () => api('/notifications/inbox/read-all', { method: 'POST' }),
  notificationPreferences: () => api('/notifications/preferences'),
  saveNotificationPreferences: (values) => api('/notifications/preferences', { method: 'PATCH', body: JSON.stringify(values) }),
  notificationsByUser: (userId) => api(`/notifications/user?user_id=${encodeURIComponent(userId)}`),
  notificationQueue: (status = 'all', page = 1, perPage = 25, channel = 'all', search = '') => api(`/notifications/queue?status=${encodeURIComponent(status)}&page=${page}&per_page=${perPage}&channel=${encodeURIComponent(channel)}&search=${encodeURIComponent(search)}`),
  notificationDeliveryAttempts: (notificationId) => api(`/notifications/queue/${notificationId}/attempts`),
  notificationAnalytics: (days = 30) => api(`/notifications/analytics?days=${encodeURIComponent(days)}`),
  notificationTemplates: () => api('/notifications/templates'),
  notificationRecipients: (query = '', role = '') => api(`/notifications/recipients?limit=100&query=${encodeURIComponent(query)}&role=${encodeURIComponent(role)}`),
  notificationProviderHealth: () => api('/notifications/providers/health'),
  notificationProviderTest: (values) => api('/notifications/providers/test', { method: 'POST', body: JSON.stringify(values) }),
  saveNotificationTemplate: (values) => api('/notifications/templates', { method: 'POST', body: JSON.stringify(values) }),
  queueNotification: (values) => api('/notifications/queue', { method: 'POST', body: JSON.stringify(values) }),
  retryNotification: (notificationId) => api(`/notifications/queue/${notificationId}/retry`, { method: 'POST' }),
  cancelNotification: (notificationId) => api(`/notifications/queue/${notificationId}/cancel`, { method: 'POST' }),
  processNotificationQueue: (limit = 25) => api('/notifications/queue/process', { method: 'POST', body: JSON.stringify({ limit }) }),
  notificationRunHistory: () => api('/notifications/queue/runs'),
  runAutomatedAlerts: () => api('/notifications/automation/run', { method: 'POST' }),
  exams: (status = 'all') => api(`/exams?status=${encodeURIComponent(status)}`),
  academicAnalytics: (filters = {}) => api(`/analytics/academic?${new URLSearchParams(filters)}`),
  createExam: (values) => api('/exams', { method: 'POST', body: JSON.stringify(values) }),
  updateExam: (examId, values) => api(`/exams/${examId}`, { method: 'PUT', body: JSON.stringify(values) }),
  publishExam: (examId) => api(`/exams/${examId}/publish`, { method: 'POST' }),
  examStudents: (examId, subjectId) => api(`/exams/${examId}/students?subject_id=${encodeURIComponent(subjectId)}`),
  saveExamMarks: (examId, values) => api(`/exams/${examId}/marks`, { method: 'PUT', body: JSON.stringify(values) }),
  examReportCards: (examId, studentId = '') => api(`/exams/${examId}/report-cards${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  feeStructureOptions: () => api('/fees/structure-options'),
  feeStructures: () => api('/fees/structures'),
  createFeeStructure: (values) => api('/fees/structures', { method: 'POST', body: JSON.stringify(values) }),
  generateFeeInvoices: (structureId) => api(`/fees/structures/${structureId}/generate`, { method: 'POST' }),
  feeInvoices: (status = 'all') => api(`/fees/invoices?status=${encodeURIComponent(status)}`),
  recordFeePayment: (invoiceId, values) => api(`/fees/invoices/${invoiceId}/payments`, { method: 'POST', body: JSON.stringify(values) }),
  refundFeePayment: (paymentId, values = {}) => api(`/fees/payments/${paymentId}/refund`, { method: 'POST', body: JSON.stringify(values) }),
  createFeeGatewayOrder: (invoiceId) => api(`/fees/invoices/${invoiceId}/gateway/order`, { method: 'POST' }),
  verifyFeeGatewayPayment: (invoiceId, values) => api(`/fees/invoices/${invoiceId}/gateway/verify`, { method: 'POST', body: JSON.stringify(values) }),
  downloadAdminFeeReceipt: (paymentId) => downloadApi(`/fees/payments/${paymentId}/receipt?format=pdf`, `fee-receipt-${paymentId}.pdf`),
  feePayments: (invoiceId) => api(`/fees/invoices/${invoiceId}/payments`),
  queueFeeReminder: (invoiceId, values) => api(`/fees/invoices/${invoiceId}/reminder`, { method: 'POST', body: JSON.stringify(values) }),
  feeSummary: () => api('/fees/summary'),
  feeCollectionOptions: () => api('/fees/collection-options'),
  feeCollectionRequests: (status = 'all') => api(`/fees/collection-requests?status=${encodeURIComponent(status)}`),
  submitFeeCollectionRequest: values => api('/fees/collection-requests', { method: 'POST', body: JSON.stringify(values) }),
  reviewFeeCollectionRequest: (requestId, values) => api(`/fees/collection-requests/${requestId}/review`, { method: 'PATCH', body: JSON.stringify(values) }),
  assignments: (status = 'all') => api(`/assignments?status=${encodeURIComponent(status)}`),
  createAssignment: (values) => api('/assignments', { method: 'POST', body: JSON.stringify(values) }),
  updateAssignment: (assignmentId, values) => api(`/assignments/${assignmentId}`, { method: 'PUT', body: JSON.stringify(values) }),
  changeAssignmentStatus: (assignmentId, status) => api(`/assignments/${assignmentId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  assignmentStudents: (assignmentId) => api(`/assignments/${assignmentId}/students`),
  saveAssignmentSubmission: (assignmentId, values) => api(`/assignments/${assignmentId}/submissions`, { method: 'POST', body: JSON.stringify(values) }),
  gradeAssignmentSubmission: (assignmentId, studentId, values) => api(`/assignments/${assignmentId}/submissions/${studentId}/grade`, { method: 'PUT', body: JSON.stringify(values) }),
  libraryBooks: (search = '') => api(`/library/books${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  createLibraryBook: (values) => api('/library/books', { method: 'POST', body: JSON.stringify(values) }),
  updateLibraryBook: (bookId, values) => api(`/library/books/${bookId}`, { method: 'PUT', body: JSON.stringify(values) }),
  issueLibraryBook: (bookId, values) => api(`/library/books/${bookId}/issue`, { method: 'POST', body: JSON.stringify(values) }),
  libraryLoans: (status = 'all') => api(`/library/loans?status=${encodeURIComponent(status)}`),
  returnLibraryBook: (loanId, values) => api(`/library/loans/${loanId}/return`, { method: 'POST', body: JSON.stringify(values) }),
  librarySummary: () => api('/library/summary'),
  portalLinkOptions: (profileType) => api(`/portal/link-options?profile_type=${encodeURIComponent(profileType)}`),
  portalLinks: () => api('/portal/profile-links'),
  createPortalLink: (values) => api('/portal/profile-links', { method: 'POST', body: JSON.stringify(values) }),
  revokePortalLink: (linkId) => api(`/portal/profile-links/${linkId}`, { method: 'DELETE' }),
  portalMe: () => api('/portal/me'),
  portalOverview: (studentId) => api(`/portal/overview${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  portalAttendance: (studentId) => api(`/portal/attendance${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  portalTimetable: (studentId) => api(`/portal/timetable${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  portalSmartClassroom: (studentId) => api(`/portal/smart-classroom${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  portalSmartClassroomStream: (recordingId, studentId) => blobApi(`/portal/smart-classroom/recordings/${recordingId}/stream${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  portalAgenda: (studentId, from, to) => api(`/portal/agenda?${new URLSearchParams({ ...(studentId ? { student_id: studentId } : {}), from, to })}`),
  downloadPortalAgenda: (studentId, from, to) => downloadApi(`/portal/agenda.ics?${new URLSearchParams({ ...(studentId ? { student_id: studentId } : {}), from, to })}`, `student-agenda-${studentId || 'linked'}.ics`),
  portalAssignments: (studentId) => api(`/portal/assignments${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  portalSubmitAssignment: (assignmentId, values) => api(`/portal/assignments/${assignmentId}/submission`, { method: 'POST', body: JSON.stringify(values) }),
  portalResults: (studentId) => api(`/portal/results${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  portalFees: (studentId) => api(`/portal/fees${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  portalPayFee: (invoiceId, values = {}) => api(`/portal/fees/${invoiceId}/pay`, { method: 'POST', body: JSON.stringify(values) }),
  createPortalFeeOrder: (invoiceId) => api(`/portal/fees/${invoiceId}/gateway/order`, { method: 'POST' }),
  verifyPortalFeePayment: (invoiceId, values) => api(`/portal/fees/${invoiceId}/gateway/verify`, { method: 'POST', body: JSON.stringify(values) }),
  downloadFeeReceipt: (paymentId) => downloadApi(`/portal/fees/payments/${paymentId}/receipt?format=pdf`, `fee-receipt-${paymentId}.pdf`),
  portalLibraryLoans: (studentId) => api(`/portal/library-loans${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  portalDocuments: (studentId) => api(`/portal/documents${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  portalNotifications: (limit = 50) => api(`/notifications/inbox?limit=${encodeURIComponent(limit)}`),
  markPortalNotificationRead: (notificationId) => api(`/notifications/inbox/${notificationId}/read`, { method: 'PATCH' }),
  markAllPortalNotificationsRead: () => api('/notifications/inbox/read-all', { method: 'POST' }),
  messageRecipients: (studentId = '') => api(`/messages/recipients${studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''}`),
  messageThreads: () => api('/messages/threads'),
  messageThread: (threadId) => api(`/messages/threads/${threadId}`),
  createMessageThread: (values) => api('/messages/threads', { method: 'POST', body: JSON.stringify(values) }),
  sendMessage: (threadId, values) => api(`/messages/threads/${threadId}/messages`, { method: 'POST', body: JSON.stringify(values) }),
  markMessageThreadRead: (threadId) => api(`/messages/threads/${threadId}/read`, { method: 'PATCH' }),
  downloadPortalReportCard: (examId, studentId) => downloadApi(`/documents/report-cards/${examId}/students/${studentId}?format=pdf`, `report-card-${examId}-${studentId}.pdf`),
  calendarEvents: (filters = '') => api(`/calendar/events${filters ? `?${filters}` : ''}`),
  calendarEvent: (eventId) => api(`/calendar/events/${eventId}`),
  createCalendarEvent: (values) => api('/calendar/events', { method: 'POST', body: JSON.stringify(values) }),
  updateCalendarEvent: (eventId, values) => api(`/calendar/events/${eventId}`, { method: 'PUT', body: JSON.stringify(values) }),
  cancelCalendarEvent: (eventId) => api(`/calendar/events/${eventId}/cancel`, { method: 'POST' }),
  submitAdmission: (values) => api('/admissions/apply', { method: 'POST', body: JSON.stringify(values) }),
  admissionPublicStatus: (values) => api('/admissions/public-status', { method: 'POST', body: JSON.stringify(values) }),
  admissionApplications: (status = 'all', filters = {}) => {
    const params = new URLSearchParams({ status, ...filters })
    Object.keys(filters).forEach(key => { if (!filters[key]) params.delete(key) })
    return api(`/admissions/applications?${params.toString()}`)
  },
  admissionSummary: () => api('/admissions/summary'),
  updateAdmissionApplication: (applicationId, values) => api(`/admissions/applications/${applicationId}`, { method: 'PUT', body: JSON.stringify(values) }),
  admissionFollowUps: (applicationId) => api(`/admissions/applications/${applicationId}/follow-ups`),
  addAdmissionFollowUp: (applicationId, values) => api(`/admissions/applications/${applicationId}/follow-ups`, { method: 'POST', body: JSON.stringify(values) }),
  documents: () => api('/documents/history'),
  documentTemplates: (documentType = '') => api(`/documents/templates${documentType ? `?document_type=${encodeURIComponent(documentType)}` : ''}`),
  createDocumentTemplate: (values) => api('/documents/templates', { method: 'POST', body: JSON.stringify(values) }),
  updateDocumentTemplate: (id, values) => api(`/documents/templates/${id}`, { method: 'PATCH', body: JSON.stringify(values) }),
  downloadAttendanceCsv: (attendanceDate) => downloadApi(`/documents/attendance.csv?attendance_date=${encodeURIComponent(attendanceDate)}`, `attendance-${attendanceDate}.csv`),
  openReportCard: (examId, studentId) => downloadApi(`/documents/report-cards/${examId}/students/${studentId}?format=pdf`, `report-card-${examId}-${studentId}.pdf`),
  staffAttendance: (attendanceDate) => api(`/payroll/attendance?attendance_date=${encodeURIComponent(attendanceDate)}`),
  markStaffAttendance: (values) => api('/payroll/attendance', { method:'POST', body:JSON.stringify(values) }),
  salaryStructures: () => api('/payroll/salary-structures'),
  payslipDocument: (id) => api(`/payroll/payslips/${id}/document`),
  saveSalaryStructure: (values) => api('/payroll/salary-structures', { method:'POST', body:JSON.stringify(values) }),
  runPayroll: (values) => api('/payroll/runs', { method:'POST', body:JSON.stringify(values) }),
  payslips: (month) => api(`/payroll/payslips?payroll_month=${encodeURIComponent(month)}`),
  transportSummary: () => api('/transport/summary'),
  transportReadiness: () => api('/transport/readiness'),
  transportVehicles: () => api('/transport/vehicles'),
  createTransportVehicle: (values) => api('/transport/vehicles', { method: 'POST', body: JSON.stringify(values) }),
  updateTransportVehicle: (vehicleId, values) => api(`/transport/vehicles/${vehicleId}`, { method: 'PUT', body: JSON.stringify(values) }),
  transportRoutes: () => api('/transport/routes'),
  createTransportRoute: (values) => api('/transport/routes', { method: 'POST', body: JSON.stringify(values) }),
  updateTransportRoute: (routeId, values) => api(`/transport/routes/${routeId}`, { method: 'PUT', body: JSON.stringify(values) }),
  createTransportStop: (routeId, values) => api(`/transport/routes/${routeId}/stops`, { method: 'POST', body: JSON.stringify(values) }),
  updateTransportStop: (stopId, values) => api(`/transport/stops/${stopId}`, { method: 'PUT', body: JSON.stringify(values) }),
  deleteTransportStop: (stopId) => api(`/transport/stops/${stopId}`, { method: 'DELETE' }),
  transportAssignments: () => api('/transport/assignments'),
  createTransportAssignment: (values) => api('/transport/assignments', { method: 'POST', body: JSON.stringify(values) }),
  deleteTransportAssignment: (assignmentId) => api(`/transport/assignments/${assignmentId}`, { method: 'DELETE' }),
  transportLocations: () => api('/transport/locations'),
  transportLocationsBatch: (values) => api('/transport/locations/batch', { method: 'POST', body: JSON.stringify(values) }),
  transportAlerts: (limit = 20) => api(`/transport/alerts?limit=${encodeURIComponent(limit)}`),
  driverTransportStatus: () => api('/transport/driver/status'),
  driverTransportLocationsBatch: (values) => api('/transport/driver/locations/batch', { method: 'POST', body: JSON.stringify(values) }),
  driverTransportHeartbeat: (values) => api('/transport/driver/heartbeat', { method: 'POST', body: JSON.stringify(values) }),
  pruneTransportLocations: (days = 90) => api(`/transport/locations/prune?days=${encodeURIComponent(days)}`, { method: 'POST' }),
  updateTransportLocation: (vehicleId, values) => api(`/transport/vehicles/${vehicleId}/location`, { method: 'POST', body: JSON.stringify(values) }),
  inventoryOptions: () => api('/inventory/options'),
  inventorySummary: () => api('/inventory/summary'),
  inventoryItems: (filters = {}) => api(`/inventory/items?${new URLSearchParams(filters)}`),
  inventoryItem: (id) => api(`/inventory/items/${id}`),
  createInventoryCategory: (values) => api('/inventory/categories', { method: 'POST', body: JSON.stringify(values) }),
  createInventoryRoom: (values) => api('/inventory/rooms', { method: 'POST', body: JSON.stringify(values) }),
  createInventoryItem: (values) => api('/inventory/items', { method: 'POST', body: JSON.stringify(values) }),
  updateInventoryItem: (id, values) => api(`/inventory/items/${id}`, { method: 'PUT', body: JSON.stringify(values) }),
  inventoryStock: (id, values) => api(`/inventory/items/${id}/stock`, { method: 'POST', body: JSON.stringify(values) }),
  assignInventoryItem: (id, values) => api(`/inventory/items/${id}/assignments`, { method: 'POST', body: JSON.stringify(values) }),
  returnInventoryAssignment: (id, values) => api(`/inventory/assignments/${id}/return`, { method: 'POST', body: JSON.stringify(values) }),
  startInventoryMaintenance: (id, values) => api(`/inventory/items/${id}/maintenance`, { method: 'POST', body: JSON.stringify(values) }),
  completeInventoryMaintenance: (id, values) => api(`/inventory/maintenance/${id}/complete`, { method: 'POST', body: JSON.stringify(values) }),
  inventoryRecords: (kind, filters = {}) => api(`/inventory/${kind}?${new URLSearchParams(filters)}`),
  inventoryPurchaseSummary: () => api('/inventory/purchase-summary'),
  inventorySuppliers: () => api('/inventory/purchase-suppliers'),
  createInventorySupplier: (values) => api('/inventory/purchase-suppliers', { method: 'POST', body: JSON.stringify(values) }),
  inventoryPurchaseOrders: (filters = {}) => api(`/inventory/purchase-orders?${new URLSearchParams(filters)}`),
  createInventoryPurchaseOrder: (values) => api('/inventory/purchase-orders', { method: 'POST', body: JSON.stringify(values) }),
  updateInventoryPurchaseOrderStatus: (id, values) => api(`/inventory/purchase-orders/${id}/status`, { method: 'PATCH', body: JSON.stringify(values) }),
  receiveInventoryPurchaseOrder: (id, values) => api(`/inventory/purchase-orders/${id}/receive`, { method: 'POST', body: JSON.stringify(values) }),
  meetingOptions: () => api('/meetings/options'),
  meetingSlots: (filters = {}) => api(`/meetings/slots?${new URLSearchParams(filters)}`),
  createMeetingSlot: (values) => api('/meetings/slots', { method: 'POST', body: JSON.stringify(values) }),
  cancelMeetingSlot: (id, values = {}) => api(`/meetings/slots/${id}/cancel`, { method: 'POST', body: JSON.stringify(values) }),
  meetingBookings: (filters = {}) => api(`/meetings/bookings?${new URLSearchParams(filters)}`),
  createMeetingBooking: (values) => api('/meetings/bookings', { method: 'POST', body: JSON.stringify(values) }),
  updateMeetingBookingStatus: (id, values) => api(`/meetings/bookings/${id}/status`, { method: 'PATCH', body: JSON.stringify(values) }),
  auditSummary: () => api('/audit/summary'),
  auditEvents: (filters = {}) => api(`/audit/events?${new URLSearchParams(filters)}`),
  hostelOptions: () => api('/hostel/options'),
  hostelSummary: () => api('/hostel/summary'),
  hostelBuildings: () => api('/hostel/buildings'),
  createHostelBuilding: (values) => api('/hostel/buildings', { method: 'POST', body: JSON.stringify(values) }),
  hostelRooms: () => api('/hostel/rooms'),
  createHostelRoom: (values) => api('/hostel/rooms', { method: 'POST', body: JSON.stringify(values) }),
  createHostelBed: (roomId, values) => api(`/hostel/rooms/${roomId}/beds`, { method: 'POST', body: JSON.stringify(values) }),
  hostelAllocations: () => api('/hostel/allocations'),
  createHostelAllocation: (values) => api('/hostel/allocations', { method: 'POST', body: JSON.stringify(values) }),
  releaseHostelAllocation: (id, values = {}) => api(`/hostel/allocations/${id}/release`, { method: 'POST', body: JSON.stringify(values) }),
  hostelAttendance: (filters = {}) => api(`/hostel/attendance?${new URLSearchParams(filters)}`),
  markHostelAttendance: (values) => api('/hostel/attendance', { method: 'POST', body: JSON.stringify(values) }),
  hostelVisitors: () => api('/hostel/visitors'),
  createHostelVisitor: (values) => api('/hostel/visitors', { method: 'POST', body: JSON.stringify(values) }),
  checkoutHostelVisitor: (id) => api(`/hostel/visitors/${id}/checkout`, { method: 'POST' }),
  scholarshipOptions: () => api('/scholarships/options'),
  scholarshipSummary: () => api('/scholarships/summary'),
  scholarshipPrograms: () => api('/scholarships/programs'),
  createScholarshipProgram: (values) => api('/scholarships/programs', { method: 'POST', body: JSON.stringify(values) }),
  scholarshipApplications: (status = 'all') => api(`/scholarships/applications?status=${encodeURIComponent(status)}`),
  createScholarshipApplication: (values) => api('/scholarships/applications', { method: 'POST', body: JSON.stringify(values) }),
  reviewScholarshipApplication: (id, values) => api(`/scholarships/applications/${id}/review`, { method: 'PATCH', body: JSON.stringify(values) }),
  scholarshipAwards: () => api('/scholarships/awards'),
  createScholarshipAward: (values) => api('/scholarships/awards', { method: 'POST', body: JSON.stringify(values) }),
  revokeScholarshipAward: (id) => api(`/scholarships/awards/${id}/revoke`, { method: 'POST' }),
  expenseOptions: () => api('/expenses/options'),
  expenseSummary: () => api('/expenses/summary'),
  expenseVendors: () => api('/expenses/vendors'),
  createExpenseVendor: (values) => api('/expenses/vendors', { method: 'POST', body: JSON.stringify(values) }),
  expenseCategories: () => api('/expenses/categories'),
  createExpenseCategory: (values) => api('/expenses/categories', { method: 'POST', body: JSON.stringify(values) }),
  expenseBills: (status = 'all') => api(`/expenses/bills?status=${encodeURIComponent(status)}`),
  createExpenseBill: (values) => api('/expenses/bills', { method: 'POST', body: JSON.stringify(values) }),
  updateExpenseBillStatus: (id, values) => api(`/expenses/bills/${id}/status`, { method: 'PATCH', body: JSON.stringify(values) }),
  expensePayments: () => api('/expenses/payments'),
  createExpensePayment: (values) => api('/expenses/payments', { method: 'POST', body: JSON.stringify(values) }),
  financeSummary: (filters = {}) => api(`/finance/summary?${new URLSearchParams(filters)}`),
  financeEntries: (filters = {}) => api(`/finance/entries?${new URLSearchParams(filters)}`),
  downloadFinanceCsv: (filters = {}) => downloadApi(`/finance/export.csv?${new URLSearchParams(filters)}`, 'finance-ledger.csv'),
  downloadFinanceReport: (filters = {}) => downloadApi(`/finance/export.html?${new URLSearchParams(filters)}`, 'finance-ledger-report.html'),
  createFinanceEntry: (values) => api('/finance/entries', { method: 'POST', body: JSON.stringify(values) }),
  reconcileFinanceEntry: (id, values) => api(`/finance/entries/${id}/reconcile`, { method: 'PATCH', body: JSON.stringify(values) }),
  financeSettlements: (filters = {}) => api(`/finance/settlements?${new URLSearchParams(filters)}`),
  createFinanceSettlement: (values) => api('/finance/settlements', { method: 'POST', body: JSON.stringify(values) }),
  closeFinanceSettlement: (id, values) => api(`/finance/settlements/${id}/close`, { method: 'PATCH', body: JSON.stringify(values) }),
  financeSettlementReport: (id) => api(`/finance/settlements/${id}/report`),
  matchFinanceEntry: (id, values) => api(`/finance/entries/${id}/match`, { method: 'PATCH', body: JSON.stringify(values) }),
  leaveOptions: () => api('/leave/options'),
  leaveRequests: (filters = {}) => api(`/leave/requests?${new URLSearchParams(filters)}`),
  createLeaveRequest: (values) => api('/leave/requests', { method: 'POST', body: JSON.stringify(values) }),
  leaveBalances: (filters) => api(`/leave/balances?${new URLSearchParams(filters)}`),
  setLeaveAllowance: (values) => api('/leave/allowances', { method: 'PUT', body: JSON.stringify(values) }),
  updateLeaveStatus: (id, values) => api(`/leave/requests/${id}/status`, { method: 'PATCH', body: JSON.stringify(values) }),
  leaveHistory: (id) => api(`/leave/requests/${id}/history`),
  leaveAllowanceHistory: (filters) => api(`/leave/allowances/history?${new URLSearchParams(filters)}`),
  leavePolicy: (year) => api(`/leave/policy?year=${encodeURIComponent(year)}`),
  saveLeavePolicy: (values) => api('/leave/policy', { method: 'PUT', body: JSON.stringify(values) }),
  leaveHolidays: (year) => api(`/leave/holidays?year=${encodeURIComponent(year)}`),
  createLeaveHoliday: (values) => api('/leave/holidays', { method: 'POST', body: JSON.stringify(values) }),
  deleteLeaveHoliday: (id) => api(`/leave/holidays/${id}`, { method: 'DELETE' }),
  smartClassroomOptions: () => api('/smart-classroom/options'),
  smartClassroomCapabilities: () => api('/smart-classroom/capabilities'),
  smartClassroomSessions: (filters = {}) => api(`/smart-classroom/sessions?${new URLSearchParams(filters)}`),
  createSmartClassroomSession: (values) => api('/smart-classroom/sessions', { method: 'POST', body: JSON.stringify(values) }),
  updateSmartClassroomSession: (id, values) => api(`/smart-classroom/sessions/${id}`, { method: 'PATCH', body: JSON.stringify(values) }),
  uploadSmartClassroomRecording: (id, values) => api(`/smart-classroom/sessions/${id}/recordings`, { method: 'POST', body: values }),
  uploadSmartClassroomChunk: (id, values) => api(`/smart-classroom/sessions/${id}/recordings/chunks`, { method: 'POST', body: values }),
  deleteSmartClassroomRecording: (id) => api(`/smart-classroom/recordings/${id}`, { method: 'DELETE' }),
  hrStaff: (teacherId = '') => api(`/hr/staff${teacherId ? `?teacher_id=${encodeURIComponent(teacherId)}` : ''}`),
  hrDocuments: (teacherId = '') => api(`/hr/documents${teacherId ? `?teacher_id=${encodeURIComponent(teacherId)}` : ''}`),
  createHrDocument: (values) => api('/hr/documents', { method: 'POST', body: JSON.stringify(values) }),
  hrContracts: (teacherId = '') => api(`/hr/contracts${teacherId ? `?teacher_id=${encodeURIComponent(teacherId)}` : ''}`),
  createHrContract: (values) => api('/hr/contracts', { method: 'POST', body: JSON.stringify(values) }),
  hrReviews: (teacherId = '') => api(`/hr/reviews${teacherId ? `?teacher_id=${encodeURIComponent(teacherId)}` : ''}`),
  createHrReview: (values) => api('/hr/reviews', { method: 'POST', body: JSON.stringify(values) }),
  hrSalaryHistory: (teacherId = '') => api(`/hr/salary-history${teacherId ? `?teacher_id=${encodeURIComponent(teacherId)}` : ''}`),
  upgradeAllSchools: () => api('/admin/upgrade-all-schools', { method: 'POST' }),
  operationsStatus: () => api('/admin/operations/status'),
  onboardingPreview: (entity, file, mapping = {}) => { const body = new FormData(); body.append('entity', entity); body.append('file', file); body.append('mapping', JSON.stringify(mapping)); return api('/onboarding/preview', { method: 'POST', body }) },
  onboardingImport: (entity, file, mapping = {}) => { const body = new FormData(); body.append('entity', entity); body.append('file', file); body.append('mapping', JSON.stringify(mapping)); return api('/onboarding/import', { method: 'POST', body }) },
  onboardingTemplate: (entity) => downloadApi(`/onboarding/template?entity=${encodeURIComponent(entity)}`, `${entity}-template.csv`),
  reportCatalog: () => api('/reports/catalog'),
  reportSummary: () => api('/reports/summary'),
  downloadReportCsv: (report, filters = {}) => downloadApi(`/reports/export.csv?report=${encodeURIComponent(report)}&${new URLSearchParams(filters)}`, `${report}-report.csv`),
  downloadReportXlsx: (report, filters = {}) => downloadApi(`/reports/export.xlsx?report=${encodeURIComponent(report)}&${new URLSearchParams(filters)}`, `${report}-report.xlsx`),
  downloadReportPdf: (report, filters = {}) => downloadApi(`/reports/export.pdf?report=${encodeURIComponent(report)}&${new URLSearchParams(filters)}`, `${report}-report.pdf`),
  reportPdfBlob: (report, filters = {}) => blobApi(`/reports/export.pdf?report=${encodeURIComponent(report)}&${new URLSearchParams(filters)}`),
  reportHtml: (report, filters = {}) => blobApi(`/reports/export.html?report=${encodeURIComponent(report)}&${new URLSearchParams(filters)}`),
  scheduledReports: () => api('/scheduled-reports'),
  createScheduledReport: (values) => api('/scheduled-reports', { method: 'POST', body: JSON.stringify(values) }),
  updateScheduledReport: (id, values) => api(`/scheduled-reports/${id}`, { method: 'PATCH', body: JSON.stringify(values) }),
  pauseScheduledReport: (id) => api(`/scheduled-reports/${id}`, { method: 'DELETE' }),
  runScheduledReport: (id) => api(`/scheduled-reports/${id}/run`, { method: 'POST' }),
  scheduledReportRuns: (id) => api(`/scheduled-reports/${id}/runs`),
}

function toFormData(values) {
  const form = new FormData()
  Object.entries(values).forEach(([key, value]) => { if (value !== '' && value != null) form.append(key, value) })
  return form
}
