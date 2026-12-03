'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase'
import { SCHOOL_YEAR_OPTIONS } from '@/lib/registration'
import { submitLogin, submitRegistration } from '@/lib/authActions'

export default function LoginOrRegisterPage() {
  const supabase = createClient()
  const router = useRouter()

  const [mode, setMode] = useState<'signup' | 'login'>('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [fullName, setFullName] = useState('')
  const [age, setAge] = useState('')
  const [interestedYear, setInterestedYear] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [infoMsg, setInfoMsg] = useState('')

  function switchMode(nextMode: 'signup' | 'login') {
    setMode(nextMode)
    setErrorMsg('')
    setInfoMsg('')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg('')
    setInfoMsg('')
    setSubmitting(true)

    const result =
      mode === 'login'
        ? await submitLogin(supabase, email, password)
        : await submitRegistration(supabase, {
            email,
            password,
            fullName,
            ageRaw: age,
            interestedYear,
          })

    setSubmitting(false)

    if (!result.ok) {
      setErrorMsg(result.errorMessage)
      return
    }

    if (result.infoMessage) {
      setInfoMsg(result.infoMessage)
      return
    }

    if (result.redirectTo) {
      router.push(result.redirectTo)
      router.refresh()
    }
  }

  const isSignup = mode === 'signup'

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 p-6 md:p-10 flex items-center justify-center">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-sm text-slate-600 hover:text-slate-900">
            ← Back to Classes
          </Link>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`px-3 py-1.5 rounded-lg transition ${
                isSignup ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`px-3 py-1.5 rounded-lg transition ${
                !isSignup ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Log In
            </button>
          </div>
        </div>

        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isSignup ? 'Create Your Account' : 'Welcome Back'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isSignup
              ? 'High school focus with room for middle school and university courses.'
              : 'Sign in to browse classes, check payments, or open your workspace.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignup && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Omar Al-Qahtani"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Age
                  </label>
                  <input
                    type="number"
                    min="8"
                    max="99"
                    required
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="16"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Class / Year Level You&apos;re Interested In{' '}
                  <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <select
                  value={interestedYear}
                  onChange={(e) => setInterestedYear(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 bg-white"
                >
                  <option value="">No preference / Skip for now</option>
                  {SCHOOL_YEAR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Optional: helps recommend matching classes for students (while still letting you pick any class) or shows which year level a teacher prefers teaching.
                </p>
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
            />
          </div>

          {errorMsg && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              {infoMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-3 rounded-xl transition"
          >
            {submitting
              ? isSignup
                ? 'Creating Account...'
                : 'Signing In...'
              : isSignup
              ? 'Complete Registration'
              : 'Log In'}
          </button>
        </form>
      </div>
    </main>
  )
}