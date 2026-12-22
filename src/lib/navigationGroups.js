export const NAVIGATION_GROUPS = [
  { label: 'Home', icon: 'home', pages: ['overview', 'portal'] },
  { label: 'People', icon: 'people', pages: ['people', 'students', 'teachers', 'parents', 'users', 'staffHr', 'portalLinks'] },
  { label: 'Academics', icon: 'academics', pages: ['academics', 'classes', 'subjects', 'teacherAssignments', 'timetable', 'assignments', 'exams', 'onlineExams', 'studentSupport', 'library', 'smartClassroom', 'documents'] },
  { label: 'Tools', icon: 'tools', pages: ['onboarding', 'schools', 'branches', 'academicYears', 'admissions', 'attendance', 'attendanceReports', 'calendar', 'meetings', 'messages', 'notifications', 'transport', 'hostel', 'inventory', 'leave', 'pickup', 'serviceRequests', 'fees', 'feeCollection', 'scholarships', 'expenses', 'finance', 'payroll'] },
  { label: 'Settings', icon: 'settings', pages: ['analytics', 'reports', 'scheduledReports', 'audit', 'publicWebsite', 'settings', 'demoRequests', 'platformAlerts', 'subscriptionPayments', 'maintenance'] },
]

export function visibleNavigationGroups(nav, allowedPages, featureAccess = {}) {
  return NAVIGATION_GROUPS.map(group => ({
    ...group,
    items: nav.filter(([, , key]) => group.pages.includes(key)
      && allowedPages.includes(key)
      && featureAccess[key] !== false),
  })).filter(group => group.items.length > 0)
}
