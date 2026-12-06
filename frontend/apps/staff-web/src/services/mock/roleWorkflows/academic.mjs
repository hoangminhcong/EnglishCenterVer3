import { day, schedules } from './seed.mjs'
import { find, check, newId, change, list, classView, queueView, enrollmentView } from './views.mjs'
import { classList } from './views.mjs'
export function academic({ db, path, method, body: b, q, once }) {
  const [, , section, id, op, sessionId] = path.split('/')
  if (section === 'students')
    return list(
      db.enrollments
        .filter(
          (e) =>
            e.status === 'ENROLLED' &&
            ['STUDYING', 'STOPPED', 'ON_HOLD'].includes(e.academicStatus),
        )
        .map((e) => enrollmentView(db, e)),
      { ...q, academicStatus: q.status },
      ['fullName', 'phone'],
      ['academicStatus', 'branchId'],
    )
  if (section === 'placement-queue') {
    if (method === 'GET')
      return list(
        db.queue.map((r) => queueView(db, r)),
        q,
        ['fullName'],
        ['commitment', 'desiredBranchId'].filter(
          (k) => k !== 'desiredBranchId' || q.desiredBranchId,
        ),
      ).items.filter((r) => !q.branchId || r.desiredBranchId === q.branchId)
    if (method === 'PATCH' && op === 'commitment') {
      check(['VALID', 'LOST'].includes(b.commitment), 'Cam kết không hợp lệ.')
      return change(find(db.queue, id), { commitment: b.commitment }, b.version)
    }
  }
  if (section === 'student-requests' && op === 'status' && method === 'POST') {
    const item = find(db.queue, id, 'requestId')
    check(
      item.type === 'HOLD' && b.decision === 'APPROVE_HOLD' && item.version === b.version,
      'Yêu cầu bảo lưu đã thay đổi.',
      409,
    )
    change(find(db.enrollments, item.enrollmentId), {
      academicStatus: 'ON_HOLD',
      commitment: item.commitment,
    })
    db.queue.splice(db.queue.indexOf(item), 1)
    return { academicStatus: 'ON_HOLD' }
  }
  if (
    ['placement-preview', 'placement-confirm', 'class-transfers'].includes(section) &&
    method === 'POST'
  )
    return once(() => {
      const item = b.queueId ? find(db.queue, b.queueId) : null,
        e = find(db.enrollments, item?.enrollmentId ?? b.enrollmentId),
        old = enrollmentView(db, e),
        target = classView(db, find(db.classes, b.targetClassId ?? b.toClassId))
      check(
        item?.type !== 'HOLD' &&
          target.id !== e.classId &&
          target.courseId === (item?.targetCourseId ?? old.courseId),
        'Chọn lớp đúng khóa và nguyện vọng.',
      )
      check(
        target.recruitmentStatus === 'OPEN' &&
          target.approvalStatus === 'APPROVED' &&
          target.occupancy < target.capacity,
        'Lớp chưa mở hoặc đã hết chỗ.',
        409,
      )
      const data = {
        fullName: old.fullName,
        email: old.email,
        classCode: target.code,
        fromClassId: e.classId,
        course: target.course,
        branch: target.branch,
        schedule: target.schedule,
        occupancy: target.occupancy,
        teacher: target.teacher,
        commitment: item?.commitment ?? e.commitment,
        feeVnd:
          item?.type === 'RETAKE' && item.commitment === 'LOST'
            ? find(db.courses, target.courseId).listedTuitionVnd
            : 0,
        version: item?.version ?? e.version,
      }
      if (section === 'placement-preview') return data
      check(
        data.version === b.version && (!b.fromClassId || b.fromClassId === e.classId),
        'Thông tin xếp lớp đã đổi.',
        409,
      )
      if (item) {
        change(e, { academicStatus: 'COMPLETED' })
        const next = {
          ...e,
          id: newId('enroll'),
          academicStatus: 'STUDYING',
          classId: target.id,
          registeredAt: day(),
          commitment: item.commitment,
          tuitionVnd: data.feeVnd,
          version: 1,
        }
        db.enrollments.push(next)
        db.queue.splice(db.queue.indexOf(item), 1)
        return enrollmentView(db, next)
      }
      change(e, { classId: target.id })
      return enrollmentView(db, e)
    })
  if (section === 'classes') {
    if (method === 'GET') {
      const items = classList(db, q)
      if (q.tab !== 'APPROVAL') return items
      return items.flatMap((c) => {
        const pending = db.requests.filter((r) => r.classId === c.id && r.status === 'PENDING')
        return pending.length
          ? pending.map((r) => ({
              ...c,
              teacher: find(db.staff, r.teacherId).fullName,
              applicationId: r.id,
              canApprove: true,
            }))
          : [c]
      })
    }
    if (!id && method === 'POST') {
      find(db.courses, b.courseId)
      find(db.branches, b.branchId)
      find(schedules, b.scheduleId, 'scheduleId')
      check(/^\d{4}-\d{2}-\d{2}$/.test(b.startDate), 'Ngày khai giảng không hợp lệ.')
      const item = {
        ...b,
        id: newId('cls'),
        code: 'EC-' + (db.classes.length + 1).toString().padStart(2, '0'),
        capacity: 18,
        status: 'upcoming',
        teachingStatus: 'UPCOMING',
        approvalStatus: 'PENDING',
        recruitmentStatus: 'CLOSED',
        version: 1,
        room: 'P.205',
      }
      db.classes.push(item)
      return classView(db, item)
    }
    if (op === 'approve' && method === 'POST') {
      const c = find(db.classes, id),
        req = b.applicationId ? find(db.requests, b.applicationId) : null
      check(
        !req || (req.classId === id && !c.teacherId && req.status === 'PENDING'),
        'Suất dạy đã thay đổi.',
        409,
      )
      change(
        c,
        {
          approvalStatus: 'APPROVED',
          teacherId: req?.teacherId ?? c.teacherId,
          recruitmentStatus: 'OPEN',
        },
        b.version,
      )
      if (req) {
        for (const r of db.requests.filter((r) => r.classId === id && r.status === 'PENDING'))
          r.status = r === req ? 'APPROVED' : 'REJECTED'
        const lessons = db.syllabi
          .filter((l) => l.courseId === c.courseId)
          .sort((a, b) => a.sessionNumber - b.sessionNumber)
        for (const [index, l] of lessons.entries()) {
          const dt = new Date(c.startDate + 'T12:00:00Z')
          dt.setUTCDate(dt.getUTCDate() + index * 2)
          db.sessions.push({
            id: newId('session'),
            classId: id,
            syllabusId: l.id,
            date: dt.toISOString().slice(0, 10),
          })
        }
      }
      return classView(db, c)
    }
  }
  if (section === 'course-syllabi')
    return {
      sessions: db.syllabi
        .filter((s) => s.courseId === q.courseId)
        .sort((a, b) => a.sessionNumber - b.sessionNumber),
    }
  if (section === 'courses' && op === 'sessions') {
    const c = find(db.courses, id)
    check(
      b.sessionNumber > 0 &&
        b.sessionNumber <= c.sessionsCount &&
        !db.syllabi.some(
          (s) => s.courseId === id && s.sessionNumber === b.sessionNumber && s.id !== sessionId,
        ),
      'Số buổi bị trùng hoặc vượt giới hạn.',
    )
    if (sessionId) {
      const s = find(db.syllabi, sessionId)
      check(s.courseId === id, 'Sai khóa học.')
      return change(s, b, b.version)
    }
    const s = { ...b, id: newId('lesson'), courseId: id, version: 1 }
    db.syllabi.push(s)
    return s
  }
}
