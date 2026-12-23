export const NAVIGATION_GROUPS = [
  { label: 'Home', icon: 'home', rootPage: 'overview', pages: ['overview', 'portal'] },
  { label: 'People', icon: 'people', rootPage: 'people', pages: ['people', 'students', 'teachers', 'parents', 'users', 'staffHr', 'portalLinks'] },
  { label: 'Academics', icon: 'academics', rootPage: 'academics', pages: ['academics', 'classes', 'subjects', 'teacherAssignments', 'timetable', 'assignments', 'exams', 'onlineExams', 'studentSupport', 'library', 'smartClassroom', 'documents'] },
  { label: 'Tools', icon: 'tools', rootPage: null, pages: ['onboarding', 'schools', 'branches', 'academicYears', 'admissions', 'attendance', 'attendanceReports', 'calendar', 'meetings', 'messages', 'notifications', 'transport', 'hostel', 'inventory', 'leave', 'pickup', 'serviceRequests', 'fees', 'feeCollection', 'scholarships', 'expenses', 'finance', 'payroll'] },
  { label: 'Settings', icon: 'settings', rootPage: 'settings', pages: ['analytics', 'reports', 'scheduledReports', 'audit', 'publicWebsite', 'settings', 'demoRequests', 'platformAlerts', 'subscriptionPayments', 'maintenance'] },
]

export function visibleNavigationGroups(nav, allowedPages, featureAccess = {}) {
  return NAVIGATION_GROUPS.map(group => ({
    ...group,
    items: nav.filter(([, , key]) => group.pages.includes(key)
      && allowedPages.includes(key)
      && featureAccess[key] !== false),
  })).filter(group => group.items.length > 0)
}

export function navigationBreadcrumb(nav, page) {
  const group = NAVIGATION_GROUPS.find(item => item.pages.includes(page))
  const current = nav.find(([, , key]) => key === page)
  if (!group || !current) return null
  const parent = group.rootPage ? nav.find(([, , key]) => key === group.rootPage) : null
  return {
    section: group.label,
    currentLabel: current[1],
    parentLabel: parent?.[1] || group.label,
    parentPage: parent ? group.rootPage : null,
  }
}
