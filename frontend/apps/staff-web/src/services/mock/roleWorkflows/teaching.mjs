import { day } from './seed.mjs'
import {
  find,
  check,
  newId,
  change,
  list,
  inMonth,
  classView,
  planView,
  gradeView,
  enrollmentView,
} from './views.mjs'
export function teaching({ db, user, path, method, body: b, q }) {
  const [, , section, id, op, target] = path.split('/')
  const assigned = (c) => c.teacherId === user.id
  const getClass = (key) => {
    const c = find(db.classes, key)
    check(assigned(c), 'Bạn chưa được phân công lớp này.', 403)
    return c
  }
  const cls = db.classes.filter(assigned),
    sessionIds = new Set(cls.map((c) => c.id))
  const sessions = db.sessions.filter((s) => sessionIds.has(s.classId)).map((s) => planView(db, s))
  const roster = (classId) =>
    db.enrollments
      .filter((e) => e.classId === classId && e.status === 'ENROLLED')
      .map((e) => enrollmentView(db, e))
  if (section === 'classes')
    return list(
      cls.map((c) => classView(db, c)),
      q,
      ['code', 'courseName'],
      ['teachingStatus'],
    )
  if (section === 'dashboard')
    return {
      todaySessions: sessions.filter((s) => s.date === (q.today || day())),
      activeClasses: cls
        .filter((c) => c.teachingStatus === 'TEACHING')
        .map((c) => classView(db, c)),
    }
  if (section === 'schedule')
    return q.tab === 'OPEN'
      ? {
          classes: db.classes
            .filter((c) => !c.teacherId && inMonth(c.startDate, q))
            .map((c) => ({
              ...classView(db, c),
              requestStatus: db.requests.find((r) => r.classId === c.id && r.teacherId === user.id)
                ?.status,
            })),
        }
      : { sessions: sessions.filter((s) => inMonth(s.date, q)) }
  if (section === 'teaching-requests' && method === 'POST') {
    const c = find(db.classes, b.classId)
    check(
      !c.teacherId && !db.requests.some((r) => r.classId === c.id && r.teacherId === user.id),
      'Lớp đã có giảng viên hoặc bạn đã nộp đơn.',
      409,
    )
    const row = { id: newId('req'), classId: c.id, teacherId: user.id, status: 'PENDING' }
    db.requests.push(row)
    return row
  }
  if (section === 'teaching-plans') {
    getClass(q.classId)
    return list(
      sessions.filter(
        (s) => s.classId === q.classId && (q.todayOnly !== 'true' || s.date === day()),
      ),
      q,
      ['sessionNumber', 'topic', 'content'],
    )
  }
  if (section === 'attendance') {
    const s = find(db.sessions, id || b.sessionId)
    getClass(s.classId)
    const people = roster(s.classId)
    const marks = db.attendance.filter((a) => a.sessionId === s.id)
    if (method === 'GET')
      return {
        entries: people.map((r) => ({
          ...r,
          status: '',
          ...marks.find((a) => a.studentId === r.studentId),
        })),
      }
    check(
      b.entries?.every(
        (e) =>
          people.some((p) => p.studentId === e.studentId) &&
          ['Present', 'Late', 'Excused', 'Unexcused'].includes(e.status),
      ),
      'Dòng điểm danh không hợp lệ.',
    )
    for (const e of b.entries) {
      const old = marks.find((a) => a.studentId === e.studentId)
      if (old) change(old, { status: e.status, note: e.note })
      else db.attendance.push({ ...e, sessionId: s.id, version: 1 })
    }
    return { sessionId: s.id }
  }
  if (section === 'assignments') {
    if (method === 'GET') {
      getClass(q.classId)
      const students = roster(q.classId)
      const assignments = db.assignments
        .filter((a) => a.classId === q.classId)
        .map((a) => ({ ...a, assignmentId: a.id }))
      if (q.assignmentId) find(assignments, q.assignmentId)
      return {
        assignments,
        studentCount: students.length,
        roster: q.assignmentId
          ? students.map((e) => {
              const review = db.reviews.find(
                (r) => r.assignmentId === q.assignmentId && r.enrollmentId === e.id,
              )
              return {
                ...e,
                ...review,
                submissionUrl: review?.hasSubmission ? new URL('/demo-submission.txt', location.origin).href : null,
              }
            })
          : [],
      }
    }
    if (method === 'POST') {
      getClass(b.classId)
      check(
        b.richContent && Number.isInteger(b.assignmentNumber) && b.assignmentNumber > 0,
        'Thiếu nội dung hoặc số thứ tự.',
      )
      check(
        !db.assignments.some(
          (a) => a.classId === b.classId && a.assignmentNumber === b.assignmentNumber,
        ),
        'Số bài tập bị trùng.',
        409,
      )
      const a = { ...b, id: newId('hw'), version: 1 }
      db.assignments.push(a)
      const enrolledStudents = roster(b.classId)
      for (const student of enrolledStudents) {
        if (!db.reviews.some((r) => r.assignmentId === a.id && r.enrollmentId === student.id)) {
          db.reviews.push({
            assignmentId: a.id,
            enrollmentId: student.id,
            gradeStatus: '',
            comment: '',
            hasSubmission: false,
            version: 1,
          })
        }
      }
      return { ...a, assignmentId: a.id, assignedCount: enrolledStudents.length }
    }
    if (method === 'PUT' && id && !op) {
      const a = find(db.assignments, id)
      getClass(a.classId)
      check(
        b.richContent && Number.isInteger(b.assignmentNumber) && b.assignmentNumber > 0,
        'Thiếu nội dung hoặc số thứ tự.',
      )
      check(
        !db.assignments.some(
          (other) =>
            other.id !== a.id &&
            other.classId === a.classId &&
            other.assignmentNumber === b.assignmentNumber,
        ),
        'Số bài tập bị trùng.',
        409,
      )
      const updated = change(
        a,
        { assignmentNumber: b.assignmentNumber, richContent: b.richContent },
        b.version,
      )
      return { ...updated, assignmentId: updated.id }
    }
    if (method === 'PUT' && op === 'grades') {
      const a = find(db.assignments, id)
      getClass(a.classId)
      find(roster(a.classId), target)
      const old = db.reviews.find((r) => r.assignmentId === id && r.enrollmentId === target)
      if (old) return change(old, b, b.version)
      const row = { ...b, assignmentId: id, enrollmentId: target, version: 1 }
      db.reviews.push(row)
      return row
    }
  }
  if (section === 'grades') {
    if (method === 'GET') {
      getClass(q.classId)
      return {
        rows: roster(q.classId).map((e) => {
          const g = db.grades.find(
            (r) => r.enrollmentId === e.id && r.classId === q.classId && r.category === q.category,
          )
          return { ...e, ...(g ? gradeView(g) : {}) }
        }),
      }
    }
    const prior = id ? find(db.grades, id, 'gradeId') : null,
      c = getClass(prior?.classId ?? b.classId),
      category = prior?.category ?? b.category,
      entry = prior ? b : b.entries?.[0],
      person = find(roster(c.id), prior?.enrollmentId ?? entry?.enrollmentId)
    const limits = { p1: 6, p2: 25, p3: 39, p4: 30, p5: 30, p6: 16, p7s: 29, p7d: 25 },
      parts = entry.partBreakdown
    check(
      parts &&
        Object.entries(limits).every(
          ([k, n]) => Number.isInteger(parts[k]) && parts[k] >= 0 && parts[k] <= n,
        ),
      'Điểm từng Part không hợp lệ.',
    )
    const g = prior
      ? change(prior, { partBreakdown: parts }, b.version)
      : {
          gradeId: newId('grade'),
          classId: c.id,
          enrollmentId: person.id,
          category,
          partBreakdown: parts,
          version: 1,
        }
    if (!prior) db.grades.push(g)
    if (category === 'FINAL' && !db.queue.some((r) => r.enrollmentId === person.id)) {
      const combo = db.combos.find((r) => r.id === person.comboId),
        next = combo?.courseIds[combo.courseIds.indexOf(c.courseId) + 1]
      const passed = gradeView(g).totalScore >= find(db.courses, c.courseId).passingScore
      db.queue.push({
        id: newId('queue'),
        enrollmentId: person.id,
        type: passed ? 'CONTINUE' : 'RETAKE',
        targetCourseId: passed && next ? next : c.courseId,
        desiredBranchId: c.branchId,
        commitment: person.commitment,
        version: 1,
      })
    }
    return gradeView(g)
  }
}
