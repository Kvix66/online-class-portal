export type SchoolLevelOption = {
  value: string
  label: string
  group: 'High School' | 'Future Expansion'
}

// Focused on high school now, with easy room for middle school or university later
export const SCHOOL_YEAR_OPTIONS: SchoolLevelOption[] = [
  { value: 'hs_1', label: 'High School — Year 1 (Grade 10)', group: 'High School' },
  { value: 'hs_2', label: 'High School — Year 2 (Grade 11)', group: 'High School' },
  { value: 'hs_3', label: 'High School — Year 3 (Grade 12)', group: 'High School' },
  { value: 'middle', label: 'Middle School (Future Expansion)', group: 'Future Expansion' },
  { value: 'university', label: 'University (Future Expansion)', group: 'Future Expansion' },
]

export type RegistrationInput = {
  fullName: string
  ageRaw: string
  interestedYear: string // Optional: empty string means skipped
}

export type ValidatedRegistration = {
  fullName: string
  age: number
  interestedYear: string | null
}

export function validateRegistrationInput(
  input: RegistrationInput
): { ok: true; data: ValidatedRegistration } | { ok: false; error: string } {
  const trimmedName = input.fullName.trim()
  if (!trimmedName) {
    return { ok: false, error: 'Please enter your full name.' }
  }

  const parsedAge = Number(input.ageRaw)
  if (!Number.isInteger(parsedAge) || parsedAge < 8 || parsedAge > 99) {
    return { ok: false, error: 'Please enter a valid age.' }
  }

  const cleanedYear = input.interestedYear.trim()
  return {
    ok: true,
    data: {
      fullName: trimmedName,
      age: parsedAge,
      interestedYear: cleanedYear ? cleanedYear : null,
    },
  }
}

export function getSchoolYearLabel(yearCode: string | null | undefined): string {
  if (!yearCode) return 'Not specified'
  return SCHOOL_YEAR_OPTIONS.find((opt) => opt.value === yearCode)?.label ?? yearCode
}

/**
 * Checks whether a class matches the user's selected school year/level.
 * Uses class title + summary text so you don't need extra DB columns right away,
 * while still allowing students to pick any class they want.
 */
export function isRecommendedForYear(
  classText: { title: string; summary: string },
  interestedYear: string | null | undefined
): boolean {
  if (!interestedYear) return false
  const hay = `${classText.title} ${classText.summary}`.toLowerCase()

  switch (interestedYear) {
    case 'hs_1':
      return /\b(1st|first|year 1|grade 10|10th|high school)\b/.test(hay)
    case 'hs_2':
      return /\b(2nd|second|year 2|grade 11|11th|high school)\b/.test(hay)
    case 'hs_3':
      return /\b(3rd|third|year 3|grade 12|12th|high school)\b/.test(hay)
    case 'middle':
      return /\b(middle|intermediate|grade [6-9])\b/.test(hay)
    case 'university':
      return /\b(university|college|uni|undergrad)\b/.test(hay)
    default:
      return false
  }
}