export type TuitionQuote = {
  originalPrice: number
  discountAmount: number
  finalPrice: number
  promotionId: string | null
  promotionVersion: number | null
  promotionName: string | null
  promotionCode: string | null
  giftNote: string | null
  badge: string | null
}

export type CoursePromotionPrice = {
  courseId: string | null
  comboId: string | null
  classId: string | null
  quote: TuitionQuote
}
