export const testStudent = {
  id: 'stu-hv-001', username: 'hocvien.test', fullName: 'Đỗ Minh Quân',
  email: 'hocvien@ec.test', phone: '0900000001', createdAt: '2026-01-01',
}

export function authFixture() {
  let account
  let current
  let enrolled = false
  let grades = []
  const calls = []
  const denied = () => Response.json({ code: 'UNAUTHORIZED', message: 'Sai mật khẩu' }, { status: 401 })
  return {
    calls,
    setEnrolled(value) { enrolled = value },
    setGrades(value) { grades = value },
    signIn(id = testStudent.id) {
      current = { ...testStudent, studentId: id, userId: 'account-' + id,
        portalType: 'CLIENT', scopeType: 'CLIENT', accountType: 'STUDENT', role: 'STUDENT' }
    },
    async fetch(url, options) {
      const path = new URL(url).pathname
      const input = JSON.parse(options.body ?? '{}')
      calls.push(path)
      if (path === '/api/v1/public/consultations') return Response.json({ leadId: 'web-lead' }, { status: 201 })
      if (path === '/api/v1/students/me/portal-overview') {
        if (!current || !options.headers.Authorization) return denied()
        const student = { ...current, id: current.studentId, studentCode: 'HV-01',
          learningStatus: enrolled ? 'STUDYING' : 'WAITING_PLACEMENT',
          entryScore: { lc: 0, rc: 0, total: 0 }, goalScore: { lc: 0, rc: 0, total: 0 } }
        const course = { classCode: 'FD-01', courseId: 'foundation', courseName: 'Foundation', branchName: 'West' }
        return Response.json({ student, hasEnrollment: enrolled, referenceToday: '2026-12-17',
          enrollmentId: enrolled ? 'e1' : null,
          classInfo: enrolled ? { ...course, id: 'f01', startDate: '2026-12-20', totalSessions: 10 } : null,
          enrollments: enrolled ? [{ ...course, enrollmentId: 'e1', classId: 'f01', academicStatus: 'STUDYING' }] : [],
          sessions: [], assignments: [], grades, attendance: [], academicRequests: [] })
      }
      if (path === '/api/v1/auth/logout') {
        current = null
        return Response.json({ message: 'ok' })
      }
      if (path === '/api/v1/auth/register') {
        const { fullName, email, phone, username } = input
        account = { user: { fullName, email, phone, username, studentId: 'new-id', userId: 'new-user',
          accountType: 'STUDENT', portalType: 'CLIENT', scopeType: 'CLIENT', role: 'STUDENT' }, password: input.password }
        current = account.user
      } else if (path === '/api/v1/auth/login') {
        if (input.identifier === 'admin@ec.test') {
          return Response.json({ code: 'PORTAL_MISMATCH', message: 'Mở cổng nhân sự để tiếp tục.' }, { status: 403 })
        }
        if (input.password !== account?.password || input.identifier !== account?.user.username) return denied()
        current = account.user
      } else if (path === '/api/v1/auth/me') {
        return current && options.headers.Authorization ? Response.json(current) : denied()
      } else if (path !== '/api/v1/auth/refresh') throw new Error('Unexpected API request ' + path)
      return current ? Response.json({ user: current, accessToken: 'test-access' }) : denied()
    },
  }
}
