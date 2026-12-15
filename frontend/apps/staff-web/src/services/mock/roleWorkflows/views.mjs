import { schedules } from './seed.mjs'
export function check(ok, message, status = 422) {
  if (!ok) throw Object.assign(new Error(message), { status })
}
export function find(items, id, key = 'id') {
  const item = items.find((v) => v[key] === id)
  check(item, 'Không tìm thấy bản ghi trong dữ liệu thử.', 404)
  return item
}
export const newId = (prefix) => prefix + '-' + crypto.randomUUID()
export function change(row, fields, version) {
  if (version != null) check(row.version === version, 'Dữ liệu vừa thay đổi. Vui lòng mở lại.', 409)
  Object.assign(row, fields, { version: (row.version ?? 0) + 1 })
  return row
}
export const fold = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
export function list(items, q, keys = ['name', 'fullName', 'email', 'code'], filters = []) {
  const filtered = items.filter(
    (row) =>
      (!q.q || keys.some((k) => fold(row[k]).includes(fold(q.q)))) &&
      filters.every((k) => !q[k] || String(row[k]) === q[k]),
  )
  const size = Math.max(1, Number(q.pageSize) || filtered.length || 1),
    offset = Math.max(0, (Number(q.page) || 1) - 1) * size
  return {
    items: filtered.slice(offset, offset + size),
    filteredTotal: filtered.length,
    total: items.length,
  }
}
export function inMonth(date, q) {
  return (
    (!q.month || Number(date.slice(5, 7)) === Number(q.month)) &&
    (!q.year || Number(date.slice(0, 4)) === Number(q.year))
  )
}
export function comboView(db, c) {
  const orderedCourses = c.courseIds.map((id) => find(db.courses, id))
  return { ...c, comboId: c.id, orderedCourses, firstCourseId: c.courseIds[0] }
}
export function classView(db, c) {
  const course = find(db.courses, c.courseId),
    branch = find(db.branches, c.branchId),
    teacher = db.staff.find((u) => u.id === c.teacherId)
  const occupancy = db.enrollments.filter(
    (e) => e.classId === c.id && e.status === 'ENROLLED',
  ).length
  const shift = schedules.find((s) => s.scheduleId === c.scheduleId)?.label ?? c.scheduleId
  return {
    ...c,
    classId: c.id,
    classCode: c.code,
    courseName: course.name,
    course: course.name,
    branch: branch.name,
    branchName: branch.name,
    teacher: teacher?.fullName ?? '',
    teacherName: teacher?.fullName ?? '',
    roomLabel: c.room,
    occupancy,
    enrolledCount: occupancy,
    maxCapacity: c.capacity,
    studyMode: 'Offline',
    schedule: shift,
    timeSlot: shift,
    startsOn: c.startDate,
    totalSessions: course.sessionsCount,
    completedSessions: c.teachingStatus === 'COMPLETED' ? course.sessionsCount : 2,
    canApprove: c.approvalStatus !== 'APPROVED',
    isPublished: c.approvalStatus === 'APPROVED',
  }
}
export function enrollmentView(db, e) {
  const l = find(db.students ?? db.leads, e.studentId ?? e.leadId),
    c = classView(db, find(db.classes, e.classId))
  return {
    ...e,
    ...c,
    id: e.id,
    status: e.status,
    version: e.version,
    enrollmentId: e.id,
    registrationId: e.id,
    studentId: l.id,
    studentCode: l.studentCode,
    fullName: l.fullName,
    email: l.email,
    phone: l.phone,
    productName: e.comboId ? find(db.combos, e.comboId).name : c.courseName,
    canReassign: e.academicStatus === 'STUDYING' && e.status === 'ENROLLED',
  }
}
export function queueView(db, item) {
  const row = enrollmentView(db, find(db.enrollments, item.enrollmentId))
  return {
    ...row,
    ...item,
    queueId: item.id,
    desiredCourse: find(db.courses, item.targetCourseId).name,
    previousBranch: row.branch,
    desiredBranch: find(db.branches, item.desiredBranchId).name,
    scheduleId: '',
    status: item.type === 'HOLD' ? 'Chờ duyệt bảo lưu' : 'Chờ xếp lớp',
    canApprove: item.type === 'HOLD',
    canPlace: item.type !== 'HOLD',
  }
}
export function planView(db, session) {
  const c = classView(db, find(db.classes, session.classId)),
    lesson = find(db.syllabi, session.syllabusId)
  return {
    ...session,
    sessionId: session.id,
    sessionNumber: lesson.sessionNumber,
    classCode: c.code,
    room: c.room,
    time: c.schedule.split(' · ')[1],
    topic: lesson.title,
    content: lesson.content,
  }
}
export function gradeView(grade) {
  const parts = grade.partBreakdown,
    lc = parts.p1 + parts.p2 + parts.p3 + parts.p4,
    rc = parts.p5 + parts.p6 + parts.p7s + parts.p7d
  const scale = (n) => Math.min(495, Math.max(5, Math.round(n * 0.99) * 5))
  return {
    ...grade,
    listeningRaw: lc,
    readingRaw: rc,
    listeningScore: scale(lc),
    readingScore: scale(rc),
    totalScore: scale(lc) + scale(rc),
  }
}

export function classList(db, q) {
  const records = db.classes
    .map((c) => classView(db, c))
    .filter(
      (c) =>
        (!q.scheduleId ||
          c.scheduleId === q.scheduleId ||
          c.scheduleId.startsWith(q.scheduleId + '-') ||
          c.timeSlot.includes(q.scheduleId)) &&
        inMonth(c.startDate, q) &&
        (q.availableOnly !== 'true' ||
          (c.recruitmentStatus === 'OPEN' &&
            c.approvalStatus === 'APPROVED' &&
            c.occupancy < c.capacity)),
    )
  return list(
    records,
    q,
    ['code', 'courseName'],
    ['courseId', 'branchId', 'recruitmentStatus', 'teachingStatus'],
  ).items
}
