import { seed, schedules } from './seed.mjs'
import { check, enrollmentView, list } from './views.mjs'
import { academic } from './academic.mjs'
import { teaching } from './teaching.mjs'

const key = 'ec_role_workflows_v1'
const demoIds = { 'acc-stf-004': 'giaovu', 'acc-stf-007': 'giangvien' }
const courseIds = { 'foundation-toeic': 'foundation', 'beginners-toeic': 'plus', 'camp-bomb-toeic': 'advanced', 'submarine-toeic': 'submarine' }
const courseId = id => courseIds[id] ?? id

export function getStudentEnrollments(studentId) {
  const stored = localStorage.getItem(key)
  if (!studentId || !stored) return []
  const db = JSON.parse(stored)
  const statuses = { STUDYING: 'active', ON_HOLD: 'hold', COMPLETED: 'completed' }
  return db.enrollments
    .filter(e => e.clientStudentId === studentId && e.status === 'ENROLLED' && statuses[e.academicStatus])
    .map(e => {
      const row = enrollmentView(db, e)
      const course = db.courses.find(c => c.id === row.courseId)
      return {
        id: e.id, enrollmentCode: e.id, studentId, studentCode: row.studentCode || '',
        courseId: row.courseId, courseName: row.courseName, classId: row.classId, classCode: row.classCode,
        branchId: row.branchId, branchName: row.branchName, teacherName: row.teacherName,
        roomName: row.room, schedule: row.schedule, startDate: row.startDate, totalSessions: row.totalSessions,
        status: statuses[e.academicStatus], enrolledAt: e.registeredAt, agreedTuitionVnd: e.tuitionVnd,
        entryScore: e.entryTestScore ?? null, goalScore: course.passingScore,
      }
    })
}

function mergeCatalog(db) {
  const courses = JSON.parse(localStorage.getItem('ec_staff_mock_courses_v6') || '[]')
  for (const row of courses) {
    const id = courseId(row.id)
    const values = { id, name: row.name, minEntryScore: row.minEntryScore, passingScore: row.passingScore,
      sessionsCount: row.sessionsCount, listedTuitionVnd: row.listedTuitionVnd, status: row.status.toUpperCase(),
      shortDescription: row.shortDescription }
    const saved = db.courses.find(course => course.id === id)
    if (saved) Object.assign(saved, values)
    else db.courses.push({ ...values, version: 1 })
  }
  for (const combo of JSON.parse(localStorage.getItem('ec_staff_course_combos_v1') || '[]')) {
    const row = { ...combo, courseIds: combo.courseIds.map(courseId) }
    const existing = db.combos.find(item => item.id === row.id)
    if (existing) Object.assign(existing, row)
    else db.combos.push(row)
  }
}

export function runWorkflow(session, method, resource, params = {}, body = {}, token) {
  const path = resource.replace(/^\//, '')
  const q = Object.fromEntries(Object.entries(params).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]))
  const execute = () => {
    const stored = localStorage.getItem(key)
    const db = stored ? JSON.parse(stored) : seed()
    mergeCatalog(db)
    const user = { id: demoIds[session.user.id] ?? session.user.id, fullName: session.user.displayName, role: session.role }
    const roster = db.staff.find(person => person.id === user.id)
    if (!roster) db.staff.push(user)
    else roster.fullName = user.fullName
    const once = operation => {
      if (!token) return operation()
      const replayKey = [user.id, method, path, token].join('/')
      db.replays ??= {}
      const previous = db.replays[replayKey]
      const signature = JSON.stringify(body)
      if (previous) {
        check(previous.signature === signature, 'Nội dung đăng ký đã thay đổi.', 409)
        return previous.result
      }
      const result = operation()
      db.replays[replayKey] = { signature, result }
      return result
    }
    const ctx = { db, user, path, method, body, q, once }
    let result
    if (method === 'GET' && path === 'public/branches') result = db.branches.filter(b => b.isActive)
    else if (method === 'GET' && path === 'public/schedules/references') result = { schedules }
    else if (session.role === 'ACADEMIC' && method === 'GET' && path === 'staff/courses') {
      result = list(db.courses.filter(c => q.context !== 'CLASS_CREATE' || c.status === 'ACTIVE'), q)
    } else if (session.role === 'TEACHER' && path.startsWith('staff/teacher/')) result = teaching(ctx)
    else if (session.role === 'ACADEMIC' && path.startsWith('staff/academic/')) result = academic(ctx)
    check(result !== undefined, 'Không thể thực hiện thao tác với vai trò hiện tại.', 403)
    if (method !== 'GET') localStorage.setItem(key, JSON.stringify(db))
    return result
  }
  return method !== 'GET' && globalThis.navigator?.locks
    ? navigator.locks.request(key, execute) : execute()
}
