import type { ManagedNewsRecord, ManagedAchievementRecord } from '../public/editorial.types'

const earlierStories = [
  {
    id: 'chuan-dau-ra-toeic',
    title: 'Chuẩn đầu ra TOEIC: sinh viên cần chuẩn bị gì?',
    excerpt: 'Tổng hợp những điều sinh viên năm cuối cần biết về chứng chỉ TOEIC để kịp xét tốt nghiệp.',
    content: [
      'Nội dung mẫu: nhiều trường đại học yêu cầu chứng chỉ ngoại ngữ trước khi xét tốt nghiệp. Sinh viên nên kiểm tra quy định của khoa sớm để chủ động kế hoạch ôn thi.',
      'Nội dung mẫu: English Center gợi ý bạn chia lộ trình thành các giai đoạn nhỏ, ôn từ nền tảng đến luyện đề để đạt mục tiêu.',
    ],
    category: 'Tuyển sinh',
    date: '2026-10-18',
    image: '',
  },
  {
    id: 'lo-trinh-mat-goc',
    title: 'Lộ trình luyện thi TOEIC cho người mất gốc',
    excerpt: 'Bắt đầu từ đâu khi tiếng Anh còn yếu? Gợi ý các giai đoạn ôn tập hợp lý.',
    content: [
      'Nội dung mẫu: người mất gốc nên bắt đầu từ ngữ pháp và từ vựng nền tảng trước khi làm đề.',
      'Nội dung mẫu: học đều mỗi ngày một khoảng thời gian cố định hiệu quả hơn học dồn.',
    ],
    category: 'Kinh nghiệm học',
    date: '2026-10-05',
    image: '',
  },
  {
    id: 'meo-part-5',
    title: 'Mẹo làm nhanh Part 5 trong TOEIC Reading',
    excerpt: 'Các bước nhận diện từ loại và phân bổ thời gian để làm Part 5 chính xác hơn.',
    content: [
      'Nội dung mẫu: xác định loại từ cần điền trước, sau đó loại trừ các đáp án sai về ngữ pháp.',
      'Nội dung mẫu: đặt giới hạn thời gian cho mỗi câu để dành thời gian cho các phần sau.',
    ],
    category: 'Mẹo thi',
    date: '2026-09-22',
    image: '',
  },
  {
    id: 'hoat-dong-hoc-vien',
    title: 'Hoạt động giao lưu học viên tại English Center',
    excerpt: 'Buổi giao lưu chia sẻ kinh nghiệm giữa các học viên và đội ngũ giảng viên.',
    content: [
      'Nội dung mẫu: buổi giao lưu là nơi học viên chia sẻ phương pháp học và giải đáp thắc mắc.',
      'Nội dung mẫu: thông tin chi tiết về các hoạt động sắp tới sẽ được cập nhật trên fanpage.',
    ],
    category: 'Hoạt động trung tâm',
    date: '2026-09-10',
    image: '',
  },
  {
    id: 'toeic-speaking-writing',
    title: 'TOEIC Speaking & Writing: khi nào nên thi?',
    excerpt: 'Phân biệt TOEIC LR và SW, cách chọn thời điểm thi phù hợp với mục tiêu của bạn.',
    content: [
      'Nội dung mẫu: một số trường và doanh nghiệp yêu cầu thêm kết quả Speaking & Writing.',
      'Nội dung mẫu: nên hoàn thiện nền tảng Listening & Reading trước khi luyện thêm hai kỹ năng này.',
    ],
    category: 'Kinh nghiệm học',
    date: '2026-08-28',
    image: '',
  },
  {
    id: 'tai-lieu-on-thi',
    title: 'Gợi ý tài liệu ôn thi TOEIC miễn phí',
    excerpt: 'Danh sách nguồn tài liệu tham khảo giúp bạn tự học hiệu quả tại nhà.',
    content: [
      'Nội dung mẫu: kết hợp sách giáo trình, đề thi thử và ứng dụng luyện nghe để học đều các kỹ năng.',
      'Nội dung mẫu: ghi chép lại lỗi sai sau mỗi bài thi thử để cải thiện nhanh hơn.',
    ],
    category: 'Mẹo thi',
    date: '2026-08-15',
    image: '',
  },
]

export function buildSeedNews(): ManagedNewsRecord[] {
  return [
    {
      id: 'news-001',
      slug: 'khai-giang-chuoi-lop-toeic-tang-toc-cuoi-nam-2026',
      title: 'Khai giảng chuỗi lớp TOEIC tăng tốc xét tốt nghiệp đợt cuối năm 2026',
      excerpt:
        'English Center chính thức mở đăng ký các lớp Foundation, Camp Bomb 450+ và Submarine 700+ tại 5 cơ sở Hà Nội và kênh Trực tuyến.',
      category: 'Hoạt động trung tâm',
      thumbnail: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=800',
      blocks: [
        {
          id: 'blk-n1-1',
          type: 'heading',
          text: 'Lộ trình tinh gọn bám sát cấu trúc đề thi TOEIC mới nhất',
        },
        {
          id: 'blk-n1-2',
          type: 'paragraph',
          text: 'Nhằm hỗ trợ sinh viên năm 3, năm 4 kịp hoàn thiện chứng chỉ chuẩn đầu ra ngoại ngữ trước đợt xét tốt nghiệp, trung tâm triển khai lịch học linh hoạt sáng – chiều – tối.',
        },
        {
          id: 'blk-n1-3',
          type: 'list',
          items: [
            'Kiểm tra đầu vào 4 kỹ năng miễn phí và tư vấn xếp lớp cá nhân hóa.',
            'Tặng trọn bộ giáo trình in màu và tài khoản luyện đề Test Online.',
            'Thi thử Giữa khóa và Cuối khóa trên giao diện chuẩn phòng máy.',
          ],
        },
      ],
      status: 'published',
      publishedDate: '2026-11-20',
      author: 'Ban Học thuật English Center',
      updatedAt: '2026-11-20T09:00:00.000Z',
    },
    {
      id: 'news-002',
      slug: 'workshop-chien-thuat-xu-ly-nhanh-part-7-da-doan-van',
      title: 'Workshop học thuật: Chiến thuật xử lý nhanh Part 7 Đa đoạn văn đạt 400+ Reading',
      excerpt:
        'Buổi chia sẻ chuyên sâu cùng Cô Lan Hương (975 TOEIC) giúp học viên phân bổ 55 phút cho toàn bộ 54 câu đọc hiểu Part 7.',
      category: 'Sự kiện học thuật',
      thumbnail: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=800',
      blocks: [
        {
          id: 'blk-n2-1',
          type: 'paragraph',
          text: 'Hơn 120 học viên các lớp Camp Bomb và Submarine đã tham gia buổi thực hành bấm giờ trực tiếp và phân tích bẫy đồng nghĩa thường gặp trong Email, Thông báo nội bộ.',
        },
      ],
      status: 'published',
      publishedDate: '2026-11-14',
      author: 'Phòng Giáo vụ Đào tạo',
      updatedAt: '2026-11-14T15:30:00.000Z',
    },
    {
      id: 'news-003',
      slug: 'ke-hoach-thi-thu-toeic-toan-he-thong-thang-12-2026',
      title: 'Kế hoạch tổ chức kỳ thi thử TOEIC miễn phí toàn hệ thống tháng 12/2026',
      excerpt:
        'Cơ hội trải nghiệm áp lực phòng thi thật và nhận bảng phân tích điểm mạnh/yếu từng Part ngay sau buổi thi.',
      category: 'Thông báo lịch thi',
      thumbnail: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=800',
      blocks: [
        {
          id: 'blk-n3-1',
          type: 'paragraph',
          text: 'Đợt thi thử mở đăng ký cho cả học viên nội bộ và thí sinh tự do tại Cơ sở 1 – Hà Đông và Cơ sở 3 – Hai Bà Trưng.',
        },
      ],
      status: 'archived',
      publishedDate: '2026-12-05',
      author: 'Nguyễn Hoàng Nam',
      updatedAt: '2026-11-25T10:00:00.000Z',
    },
    ...earlierStories.map(story => ({
      id: story.id, slug: story.id, title: story.title, excerpt: story.excerpt,
      category: story.category, thumbnail: story.image, publishedDate: story.date,
      author: 'English Center', updatedAt: story.date + 'T00:00:00.000Z', status: 'published' as const,
      blocks: story.content.map((text, index) => ({ id: story.id + '-' + index, type: 'paragraph' as const, text })),
    })),
  ]
}

export function buildSeedAchievements(): ManagedAchievementRecord[] {
  return [
    {
      id: 'ach-001',
      slug: 'tran-duc-manh-945-toeic',
      studentFullName: 'Trần Đức Mạnh',
      anonymizeName: false,
      courseId: 'submarine-toeic',
      courseName: 'SUBMARINE TOEIC 700+',
      examYear: 2026,
      listeningScore: 490,
      readingScore: 455,
      totalScore: 945,
      certificateImageUrl: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=600',
      shareQuote:
        'Nhờ bộ đề thực chiến và phương pháp bắt từ khóa Part 3–4 của Cô Lan Hương, mình đã tăng từ 615 lên 945 TOEIC chỉ sau 1 khóa Submarine.',
      publicConsentGranted: true,
      consentNote: 'Học viên ký phiếu đồng ý chia sẻ bảng điểm ngày 12/11/2026.',
      status: 'published',
      publishedDate: '2026-11-15',
      updatedAt: '2026-11-15T10:00:00.000Z',
    },
    {
      id: 'ach-002',
      slug: 'nguyen-khanh-linh-885-toeic',
      studentFullName: 'Nguyễn Khánh Linh',
      anonymizeName: false,
      courseId: 'submarine-toeic',
      courseName: 'SUBMARINE TOEIC 700+',
      examYear: 2026,
      listeningScore: 465,
      readingScore: 420,
      totalScore: 885,
      certificateImageUrl: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=600',
      shareQuote:
        'Hệ thống bài tập trên Khóa học của tôi và kho Test Online giúp mình quản lý thời gian làm Part 7 cực kỳ hiệu quả, dư 5 phút soát lại bài.',
      publicConsentGranted: true,
      consentNote: 'Xác nhận đồng ý đăng vinh danh qua email học viên ngày 18/11/2026.',
      status: 'published',
      publishedDate: '2026-11-19',
      updatedAt: '2026-11-19T09:00:00.000Z',
    },
    {
      id: 'ach-003',
      slug: 'le-quang-huy-760-toeic',
      studentFullName: 'Lê Quang Huy',
      anonymizeName: false,
      courseId: 'camp-bomb-toeic',
      courseName: 'CAMP BOMB TOEIC 450+',
      examYear: 2026,
      listeningScore: 410,
      readingScore: 350,
      totalScore: 760,
      certificateImageUrl: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=600',
      shareQuote:
        'Xuất phát điểm 380 đầu vào, sau 24 buổi lớp Camp Bomb mình đạt 760 điểm – vượt xa mục tiêu chuẩn đầu ra của trường.',
      publicConsentGranted: true,
      consentNote: 'Học viên đồng ý công khai hình ảnh chứng chỉ tại quầy Giáo vụ Cs. Hà Đông.',
      status: 'published',
      publishedDate: '2026-11-22',
      updatedAt: '2026-11-22T11:00:00.000Z',
    },
  ]
}
