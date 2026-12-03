import type { SupabaseClient } from '@supabase/supabase-js'
import { validateRegistrationInput } from '@/lib/registration'

export type AuthSubmissionResult =
  | { ok: true; redirectTo?: string; infoMessage?: string }
  | { ok: false; errorMessage: string }

export async function submitLogin(
  supabase: SupabaseClient,
  email: string,
  password: string
): Promise<AuthSubmissionResult> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    return { ok: false, errorMessage: error.message }
  }
  return { ok: true, redirectTo: '/' }
}

export async function submitRegistration(
  supabase: SupabaseClient,
  params: {
    email: string
    password: string
    fullName: string
    ageRaw: string
    interestedYear: string
  }
): Promise<AuthSubmissionResult> {
  const check = validateRegistrationInput({
    fullName: params.fullName,
    ageRaw: params.ageRaw,
    interestedYear: params.interestedYear,
  })

  if (!check.ok) {
    return { ok: false, errorMessage: check.error }
  }

  const { data, error } = await supabase.auth.signUp({
    email: params.email,
    password: params.password,
    options: {
      data: {
        full_name: check.data.fullName,
        age: check.data.age,
        interested_year: check.data.interestedYear ?? '',
      },
    },
  })

  if (error) {
    return { ok: false, errorMessage: error.message }
  }

  if (data.user && data.session) {
    await supabase
      .from('profiles')
      .update({
        email: params.email,
        full_name: check.data.fullName,
        age: check.data.age,
        interested_year: check.data.interestedYear,
      })
      .eq('id', data.user.id)

    return { ok: true, redirectTo: '/' }
  }

  return {
    ok: true,
    infoMessage: 'Account created! Check your email to confirm your account, then log in.',
  }
}