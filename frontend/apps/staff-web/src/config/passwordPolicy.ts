export interface PasswordPolicyConfig {
  minLength: number
  requireUppercase: boolean
  requireLowercase: boolean
  requireDigit: boolean
  requireSpecial: boolean
}

export const STAFF_PASSWORD_POLICY: PasswordPolicyConfig = {
  minLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireDigit: true,
  requireSpecial: true,
}

export interface PasswordEvaluationResult {
  isValid: boolean
  score: number // 0..5
  strengthLabel: 'Rất yếu' | 'Yếu' | 'Trung bình' | 'Khá' | 'Mạnh'
  issues: string[]
  checks: {
    minLength: boolean
    uppercase: boolean
    lowercase: boolean
    digit: boolean
    special: boolean
  }
}

export function evaluatePasswordPolicy(
  password: string,
  policy: PasswordPolicyConfig = STAFF_PASSWORD_POLICY,
): PasswordEvaluationResult {
  const checks = {
    minLength: password.length >= policy.minLength,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    digit: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  }

  const issues: string[] = []
  if (!checks.minLength) {
    issues.push(`Mật khẩu phải có tối thiểu ${policy.minLength} ký tự.`)
  }
  if (policy.requireUppercase && !checks.uppercase) {
    issues.push('Phải có ít nhất 01 chữ cái in hoa (A–Z).')
  }
  if (policy.requireLowercase && !checks.lowercase) {
    issues.push('Phải có ít nhất 01 chữ cái thường (a–z).')
  }
  if (policy.requireDigit && !checks.digit) {
    issues.push('Phải có ít nhất 01 chữ số (0–9).')
  }
  if (policy.requireSpecial && !checks.special) {
    issues.push('Phải có ít nhất 01 ký tự đặc biệt (!@#$%^&*...).')
  }

  const score = [
    checks.minLength,
    checks.uppercase,
    checks.lowercase,
    checks.digit,
    checks.special,
  ].filter(Boolean).length

  const strengthLabels: readonly PasswordEvaluationResult['strengthLabel'][] = [
    'Rất yếu',
    'Rất yếu',
    'Yếu',
    'Trung bình',
    'Khá',
    'Mạnh',
  ]

  return {
    isValid: issues.length === 0,
    score,
    strengthLabel: strengthLabels[score] ?? 'Rất yếu',
    issues,
    checks,
  }
}
