-- Các mục trên trang công khai độc lập với giáo trình từng buổi của Giáo vụ.
ALTER TABLE courses ADD COLUMN details JSONB
    CHECK (details IS NULL OR jsonb_typeof(details) = 'object');

-- Chuyển nội dung Foundation đã hiển thị trên website vào bản ghi hiện có.
UPDATE courses SET details = $content$
{
  "bannerImage": "/images/courses/foundation-toeic.png",
  "introduction": {
    "heading": "GIỚI THIỆU KHÓA HỌC",
    "paragraphs": [
      "TOEIC Foundation là khóa học được thiết kế dành riêng cho người mất gốc tiếng Anh lâu năm, không thể nghe audio các âm cơ bản, các từ vựng đơn lẻ và đọc hiểu từ vựng tiếng Anh ở mức độ tối thiểu."
    ],
    "bullets": [
      {
        "id": "intro-1",
        "lead": "Bản chất của học mọi ngôn ngữ đều bắt nguồn từ nghe trước (âm thanh)",
        "text": "chứ không phải học đọc trước, như vậy người học sẽ học nhanh hơn và yêu ngôn ngữ này hơn là áp dụng học từ đọc trước, điều đó làm cho người học sẽ đạt mục tiêu đúng dự định và không bị bỏ dở giữa chừng."
      },
      {
        "id": "intro-2",
        "lead": "Học từ căn bản sẽ làm cho người học không áp lực",
        "text": "và xây dựng được nền tảng thật chắc cho hành trình dài hơn sau này, giống như xây dựng một ngôi nhà, nhà càng cao thì móng phải càng sâu và chắc."
      }
    ],
    "images": [
      {
        "src": "https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=1000",
        "alt": "Học viên lớp Foundation TOEIC tại trung tâm",
        "caption": "Môi trường học tập thân thiện, bám sát tiến độ từng học viên"
      }
    ]
  },
  "benefits": {
    "heading": "LỢI ÍCH CỦA HỌC VIÊN",
    "image": "https://images.unsplash.com/photo-1577896851231-70ef18881754?w=1000",
    "imageAlt": "Không khí giờ học thực tế tại lớp Foundation TOEIC",
    "items": [
      {
        "id": "ben-1",
        "title": "Ngữ âm",
        "description": "Chuẩn hóa phát âm, biết cách tra phiên âm, tự tin đọc rõ ràng bất kỳ từ vựng TOEIC nào dựa trên phiên âm của nó."
      },
      {
        "id": "ben-2",
        "title": "Từ vựng",
        "description": "Xây dựng nền tảng từ vựng với 300 từ, giúp người học hoàn toàn có thể nghe, nhắc lại và dịch nghĩa ngay lập tức."
      },
      {
        "id": "ben-3",
        "title": "Nghe hiểu",
        "description": "Nghe hiểu 50% các câu đơn độ dài 3–5 từ trong TOEIC và trong đời sống."
      },
      {
        "id": "ben-4",
        "title": "Thói quen học tập",
        "description": "Rèn luyện thói quen học tập tập trung và bền bỉ với 3 giờ học mỗi ngày."
      }
    ]
  },
  "expectedOutcomes": {
    "heading": "ĐẦU RA KỲ VỌNG CỦA KHÓA",
    "items": [
      "Nghe hiểu sâu thành thạo câu đơn",
      "Nắm được 5 bước luyện nghe hiểu chuyên sâu",
      "Hiểu và phản xạ nhanh câu đơn dài trong Part 2",
      "Nghe hiểu 50% đoạn hội thoại tiếng Anh thương mại ngắn",
      "Đạt tối thiểu 60/100 câu nghe của đề thi TOEIC thật"
    ],
    "media": {
      "thumbnailUrl": "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1000",
      "videoUrl": "https://www.youtube.com/embed/ysz5S6PUM-U",
      "title": "Chia sẻ kinh nghiệm học tập & lộ trình Foundation TOEIC"
    }
  }
}
$content$::jsonb,
    version = version + 1
WHERE slug = 'foundation-toeic' OR code = 'FOUNDATION';
