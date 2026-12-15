export const schedules = [
  ['246-18', 'Thứ 2–4–6 · 18:00'],
  ['246-20', 'Thứ 2–4–6 · 20:00'],
  ['357-18', 'Thứ 3–5–7 · 18:00'],
  ['357-20', 'Thứ 3–5–7 · 20:00'],
].map(([scheduleId, label]) => ({ scheduleId, label }))
export function day(offset = 0) {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  const date = new Date(today + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}
export function seed() {
  const now = day(),
    branches = [
      ['km', 'Kim Mã', 'Ba Đình'],
      ['hd', 'Hà Đông', 'Hà Đông'],
    ].map(([id, name, district], i) => ({
      id,
      name,
      shortLabel: name,
      city: 'Hà Nội',
      district,
      address: 'Cơ sở mẫu ' + name,
      studyMode: 'Offline',
      phone: '0240000000' + i,
      email: id + '@ec.test',
      workingHours: '08:00–21:00',
      isActive: true,
      showOnMap: true,
      showInSchedule: true,
      displayOrder: i + 1,
      googleMapsUrl:
        'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(name + ' Hà Nội'),
    }))
  const staff = [
    ['admin', 'Phạm Khánh An', 'ADMIN', 'ALL'],
    ['giaovu', 'Nguyễn Minh Thư', 'ACADEMIC', 'ALL'],
    ['sale', 'Lê Bảo Ngọc', 'SALE', 'OWN'],
    ['giangvien', 'Trần Đức Minh', 'TEACHER', 'OWN'],
  ].map(([id, fullName, role, scopeType], i) => ({
    id,
    fullName,
    role,
    scopeType,
    email: id + '@ec.test',
    phone: '090000001' + i,
    branchId: 'km',
    status: 'ACTIVE',
    version: 1,
  }))
  const courses = [
    ['foundation', 'TOEIC Nền tảng', 0, 450, 24, 2400000, 'ACTIVE'],
    ['plus', 'TOEIC Bứt phá 650', 450, 650, 30, 3200000, 'ACTIVE'],
    ['submarine', 'SUBMARINE TOEIC 700+', 500, 750, 24, 4800000, 'ACTIVE'],
    ['advanced', 'TOEIC Chuyên sâu 800', 650, 800, 32, 3800000, 'DRAFT'],
  ].map(([id, name, minEntryScore, passingScore, sessionsCount, listedTuitionVnd, status]) => ({
    id,
    name,
    minEntryScore,
    passingScore,
    sessionsCount,
    listedTuitionVnd,
    status,
    shortDescription: 'Luyện nghe và đọc theo mục tiêu ' + passingScore + ' điểm.',
    version: 1,
  }))
  const combos = [
    {
      id: 'combo-650',
      name: 'Lộ trình Nền tảng → 650',
      courseIds: ['foundation', 'plus'],
      priceVnd: 5000000,
      status: 'ACTIVE',
      version: 1,
    },
  ]
  const classes = [
    ['f01', 'FD-01', 'foundation', 'km', '246-18', 'giangvien', -9, 'TEACHING'],
    ['p01', 'BP-01', 'plus', 'km', '357-20', 'giangvien', -4, 'TEACHING'],
    ['p02', 'BP-02', 'plus', 'hd', '246-18', null, 7, 'UPCOMING'],
    ['f00', 'FD-00', 'foundation', 'km', '357-18', 'giangvien', -60, 'COMPLETED'],
  ].map(([id, code, courseId, branchId, scheduleId, teacherId, start, teachingStatus], i) => ({
    id,
    code,
    courseId,
    branchId,
    scheduleId,
    teacherId,
    teachingStatus,
    status: teachingStatus === 'COMPLETED' ? 'completed' : start > 0 ? 'upcoming' : 'ongoing',
    approvalStatus: teacherId ? 'APPROVED' : 'PENDING',
    recruitmentStatus: teachingStatus === 'COMPLETED' ? 'CLOSED' : 'OPEN',
    room: 'P.' + (201 + i),
    startDate: day(start),
    capacity: 18,
    version: 1,
  }))
  const leads = [
    ['minhan', 'Đỗ Minh An', 360, 'MINE'],
    ['thao', 'Lê Phương Thảo', 420, 'MINE'],
    ['khoi', 'Vũ Minh Khôi', 475, 'MINE'],
    ['ha', 'Nguyễn Thu Hà', 280, 'MINE'],
    ['linh', 'Bùi Gia Linh', 470, 'MINE'],
    ['huy', 'Trần Quốc Huy', 395, 'MINE'],
    ['tram', 'Phạm Bảo Trâm', null, 'WEB_UNASSIGNED'],
    ['khang', 'Ngô Đăng Khang', null, 'WEB_UNASSIGNED'],
  ].map(([id, fullName, entryTestScore, bucket], i) => ({
    id,
    fullName,
    entryTestScore,
    bucket,
    ownerId: bucket === 'MINE' ? 'sale' : null,
    email: id + '@student.test',
    studentCode: 'HV-' + String(i + 1).padStart(3, '0'),
    phone: '090000010' + i,
    school: 'Đại học mẫu Hà Nội',
    facebookUrl: '',
    purpose: 'Chuẩn đầu ra',
    currentLevel: 'Sơ cấp',
    target: '650 TOEIC',
    interestedCourse: 'TOEIC Nền tảng',
    preferredContactTime: 'Sau 18h',
  }))
  const enrollments = [
    ['minhan', 'f01'],
    ['thao', 'f01'],
    ['khoi', 'p01'],
    ['linh', 'f00'],
    ['huy', 'f00'],
  ].map(([leadId, classId], i) => ({
    id: 'e' + i,
    leadId,
    classId,
    kind: i === 3 ? 'COMBO' : 'SINGLE',
    comboId: i === 3 ? 'combo-650' : undefined,
    ownerId: 'sale',
    commitment: 'VALID',
    academicStatus: classId === 'f00' ? 'COMPLETED' : 'STUDYING',
    registeredAt: day(-i),
    status: 'ENROLLED',
    version: 1,
  }))
  const studentAccounts = leads.slice(0, 6).map((l, i) => ({
    accountId: 'acc-' + l.id,
    studentId: l.id,
    studentCode: l.studentCode,
    fullName: l.fullName,
    username: l.id,
    email: l.email,
    portal: 'STUDENT',
    status: i === 5 ? 'LOCKED' : 'ACTIVE',
    version: 1,
  }))
  const queue = [
    { id: 'q1', enrollmentId: 'e3', type: 'CONTINUE', targetCourseId: 'plus', requestId: null },
    {
      id: 'q2',
      enrollmentId: 'e4',
      type: 'HOLD',
      targetCourseId: 'foundation',
      requestId: 'hold-1',
    },
  ].map((q) => ({ ...q, desiredBranchId: 'km', commitment: 'VALID', version: 1 }))
  const topics = ['Động từ và thì hiện tại', 'Nghe hội thoại ngắn', 'Đọc hiểu thông báo']
  const syllabi = courses.flatMap((c) =>
    topics.map((title, i) => ({
      id: c.id + '-' + i,
      courseId: c.id,
      sessionNumber: i + 1,
      homeworkNumber: i + 1,
      title,
      content: [
        'Ôn cấu trúc, làm 10 câu Part 5.',
        'Nghe từ khóa và đối chiếu đáp án Part 3.',
        'Phân tích câu hỏi và tìm thông tin trong đoạn văn.',
      ][i],
      version: 1,
    })),
  )
  const sessions = classes
    .filter((c) => c.teacherId)
    .flatMap((c) =>
      syllabi
        .filter((s) => s.courseId === c.courseId)
        .map((s, i) => ({
          id: c.id + '-s' + i,
          classId: c.id,
          syllabusId: s.id,
          date: day((c.id === 'f00' ? -50 : c.id === 'p01' ? -1 : 0) + (i - 1) * 2),
        })),
    )
  const assignments = [
    {
      id: 'hw1',
      classId: 'f01',
      assignmentNumber: 1,
      richContent: '<p>Hoàn thành bài luyện Part 5 và giải thích đáp án.</p>',
    },
    {
      id: 'hw2',
      classId: 'p01',
      assignmentNumber: 1,
      richContent: '<p>Tóm tắt hai đoạn hội thoại Part 3.</p>',
    },
  ]
  const reviews = [
    {
      assignmentId: 'hw1',
      enrollmentId: 'e0',
      gradeStatus: 'PASS',
      comment: 'Chọn đúng thì và giải thích rõ.',
      hasSubmission: true,
      version: 1,
    },
    {
      assignmentId: 'hw1',
      enrollmentId: 'e1',
      gradeStatus: 'MISSING',
      comment: 'Bổ sung trước buổi sau.',
      version: 1,
    },
  ]
  const attendance = [
    { sessionId: 'f01-s1', studentId: 'minhan', status: 'Present', note: '', version: 1 },
    { sessionId: 'f01-s1', studentId: 'thao', status: 'Late', note: 'Muộn 5 phút.', version: 1 },
  ]
  const grades = ['e0', 'e1', 'e3', 'e4'].map((enrollmentId, i) => ({
    gradeId: 'g' + i,
    enrollmentId,
    classId: enrollments.find((e) => e.id === enrollmentId).classId,
    category: i < 2 ? 'MID' : 'FINAL',
    partBreakdown: { p1: 4, p2: 18, p3: 25, p4: 18, p5: 23, p6: 11, p7s: 20, p7d: 15 },
    version: 1,
  }))
  return {
    staff,
    branches,
    courses,
    combos,
    classes,
    leads,
    enrollments,
    studentAccounts,
    queue,
    syllabi,
    sessions,
    assignments,
    reviews,
    attendance,
    grades,
    requests: [],
    audit: [],
    now,
  }
}
