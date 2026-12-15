import { normalizeVnPhone } from '@english-center/utils'
import { day } from './seed.mjs'
import {
  find,
  check,
  change,
  newId,
  list,
  classView,
  comboView,
  enrollmentView,
  inMonth,
} from './views.mjs'

// Chỉ liên kết tài khoản khi tư vấn viên xác nhận ghi danh. Form web chỉ có tên và điện thoại.
function studentAccount(lead, previous) {
  const accounts = JSON.parse(localStorage.getItem('ec_demo_student_directory') || '[]')
  if (previous?.leadId === lead.id && previous.clientStudentId) {
    return accounts.find(a => a.id === previous.clientStudentId) ??
      { id: previous.clientStudentId, username: previous.clientUsername }
  }
  const normalize = value => value?.trim().replace(/\s+/g, ' ').toLowerCase()
  const matches = accounts.filter(a =>
    lead.phone && a.phone && normalizeVnPhone(a.phone) === normalizeVnPhone(lead.phone) &&
    (lead.email ? normalize(a.email) === normalize(lead.email) : normalize(a.fullName) === normalize(lead.fullName)))
  return matches.length === 1 ? matches[0] : null
}

export function sales({ db, user, path, method, body: b, q, once }) {
  const isMine = (l) => l.ownerId === user.id
  const mine = (id) => {
    const l = find(db.leads, id)
    check(isMine(l), 'Khách hàng ngoài phạm vi phụ trách.', 403)
    return l
  }
  const ownEnrollments = db.enrollments.filter(
    (e) => e.ownerId === user.id && e.status === 'ENROLLED',
  )
  if (path === 'registration-options' && method === 'GET') {
    const combo = q.kind === 'COMBO',
      products = combo
        ? db.combos
            .filter(
              (c) =>
                c.status === 'ACTIVE' &&
                c.courseIds.every((id) => find(db.courses, id).status === 'ACTIVE'),
            )
            .map((c) => comboView(db, c))
        : db.courses.filter((c) => c.status === 'ACTIVE').map((c) => ({ ...c, courseId: c.id }))
    const chosen = q.comboId || q.courseId
    return { products, ...(chosen ? find(products, chosen) : {}) }
  }
  const [, , section, id, op] = path.split('/')
  if (section === 'dashboard') {
    const customers = db.leads.filter(isMine).length,
      registered = new Set(ownEnrollments.map((e) => e.leadId)).size
    return {
      customersInMonth: customers,
      registeredCustomers: registered,
      conversionRate: customers ? Math.round((registered / customers) * 100) : 0,
    }
  }
  if (section === 'leads') {
    if (method === 'GET' && id === 'duplicates') {
      const others = db.leads.filter((l) => l.id !== q.excludeLeadId)
      return {
        emailMatch: others.some((l) => l.email.toLowerCase() === q.email?.toLowerCase()),
        phoneMatch: !!q.phone && others.some((l) => l.phone === q.phone),
      }
    }
    if (method === 'GET')
      return id
        ? { ...mine(id), leadId: id }
        : list(
            db.leads
              .filter((l) => (q.bucket === 'WEB_UNASSIGNED' ? l.bucket === q.bucket : isMine(l)))
              .map((l) => ({ ...l, leadId: l.id })),
            q,
            ['fullName', 'phone', 'email'],
          )
    if (method === 'POST' && op === 'claim') {
      const l = find(db.leads, id)
      check(l.bucket === 'WEB_UNASSIGNED', 'Khách đã có người tư vấn.', 409)
      return change(l, { bucket: 'MINE', ownerId: user.id })
    }
    if (method === 'PATCH' || (method === 'POST' && !id)) {
      check(b.fullName?.trim() && b.email?.trim(), 'Cần nhập tên và Gmail.')
      check(
        !db.leads.some((l) => l.id !== id && l.email.toLowerCase() === b.email.toLowerCase()),
        'Gmail đã có trong danh sách.',
        409,
      )
      if (id) return change(mine(id), b, b.version)
      const item = {
        ...b,
        id: newId('lead'),
        studentCode: 'HV-' + String(db.leads.length + 1).padStart(3, '0'),
        bucket: 'MINE',
        ownerId: user.id,
        version: 1,
      }
      db.leads.push(item)
      return item
    }
  }
  if (section !== 'registrations') return
  if (method === 'GET') {
    const data = ownEnrollments.map((e) => enrollmentView(db, e))
    return id
      ? find(data, id)
      : list(
          data.filter((e) => inMonth(e.registeredAt, q)),
          q,
        )
  }
  if (op === 'status' && method === 'POST') {
    const e = find(ownEnrollments, id)
    check(!db.grades.some((g) => g.enrollmentId === id), 'Học viên đã có điểm trong lớp.', 409)
    return change(e, { status: 'CANCELLED' }, b.version)
  }
  if (method !== 'POST' && method !== 'PUT') return
  const l = mine(b.leadId),
    c = classView(db, find(db.classes, b.classId)),
    course = find(db.courses, c.courseId),
    combo = b.kind === 'COMBO' ? comboView(db, find(db.combos, b.comboId)) : null
  const isEdit = method === 'PUT',
    old = isEdit ? find(ownEnrollments, id) : null
  check(
    (combo ? combo.firstCourseId : b.courseId) === c.courseId &&
      course.status === 'ACTIVE' &&
      (!combo || combo.status === 'ACTIVE'),
    'Lớp không thuộc khóa đang chọn.',
  )
  const account = studentAccount(l, old)
  const preview = {
    leadId: l.id,
    clientStudentId: account?.id ?? null,
    clientUsername: account?.username ?? null,
    student: l.fullName,
    email: l.email,
    kind: b.kind,
    courseId: course.id,
    comboId: combo?.id,
    productName: combo?.name ?? course.name,
    classId: c.id,
    classCode: c.code,
    schedule: c.schedule,
    teacher: c.teacher,
    occupancy: c.occupancy,
    branch: c.branch,
    entryTestScore: l.entryTestScore,
    minEntryScore: course.minEntryScore,
    commitment:
      l.entryTestScore == null
        ? 'UNDETERMINED'
        : l.entryTestScore >= course.minEntryScore
          ? 'VALID'
          : 'LOST',
    offerVersion: combo?.version ?? course.version,
    tuitionVnd: combo?.priceVnd ?? course.listedTuitionVnd,
    warnings: l.entryTestScore == null ? ['Học viên chưa có điểm test đầu vào.'] : [],
  }
  if (id === 'preview') return preview
  return once(() => {
    check((b.clientStudentId ?? null) === preview.clientStudentId,
      'Tài khoản học viên vừa thay đổi. Vui lòng kiểm tra lại đăng ký.', 409)
    check(
      c.recruitmentStatus === 'OPEN' &&
        c.approvalStatus === 'APPROVED' &&
        (old?.classId === c.id || c.occupancy < c.capacity),
      'Lớp đã hết chỗ hoặc ngừng tuyển.',
      409,
    )
    check(
      !db.enrollments.some(
        (e) =>
          e.status === 'ENROLLED' && e.classId === c.id && e.leadId === l.id && e.id !== old?.id,
      ),
      'Học viên đã có trong lớp này.',
      409,
    )
    check(b.offerVersion === preview.offerVersion, 'Học phí hoặc lộ trình vừa thay đổi.', 409)
    if (old) return change(old, preview, b.version)
    const item = {
      ...preview,
      id: newId('enroll'),
      registeredAt: day(),
      ownerId: user.id,
      academicStatus: 'STUDYING',
      status: 'ENROLLED',
      version: 1,
    }
    db.enrollments.push(item)
    return enrollmentView(db, item)
  })
}
