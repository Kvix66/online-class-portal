'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase'

type ClassDetail = {
  id: string
  title: string
  summary: string
  registration_info: string
  price: number
  max_seats: number
  schedule: string
}

export default function RegisterClassPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const supabase = createClient()

  const classId = params.id

  const [classInfo, setClassInfo] = useState<ClassDetail | null>(null)
  const [seatsRemaining, setSeatsRemaining] = useState<number>(30)
  const [alreadyEnrolled, setAlreadyEnrolled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadRegistrationPage() {
      setLoading(true)
      setError('')

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      const { data: cls, error: clsError } = await supabase
        .from('classes')
        .select('id, title, summary, registration_info, price, max_seats, schedule')
        .eq('id', classId)
        .single()

      if (clsError || !cls) {
        setError('Class not found.')
        setLoading(false)
        return
      }

      setClassInfo(cls)

      const { data: seatRow } = await supabase
        .from('class_seat_counts')
        .select('seats_remaining')
        .eq('class_id', classId)
        .single()

      if (seatRow) {
        setSeatsRemaining(seatRow.seats_remaining)
      }

      const { data: existingEnrollment } = await supabase
        .from('enrollments')
        .select('id')
        .eq('class_id', classId)
        .eq('user_id', user.id)
        .maybeSingle()

      if (existingEnrollment) {
        setAlreadyEnrolled(true)
      }

      setLoading(false)
    }

    if (classId) {
      loadRegistrationPage()
    }
  }, [classId])

  async function handleConfirmRegistration() {
    setError('')
    setSubmitting(true)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }

    const { error: enrollError } = await supabase.from('enrollments').insert({
      user_id: user.id,
      class_id: classId,
      payment_status: 'paid',
    })

    setSubmitting(false)

    if (enrollError) {
      setError(enrollError.message)
      return
    }

    router.push(`/classes/${classId}`)
    router.refresh()
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 p-6 md:p-10">
      <div className="max-w-2xl mx-auto">
        <Link
          href="/"
          className="inline-flex items-center text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
        >
          ← Back to All Classes
        </Link>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm text-slate-600">
            Loading class registration details...
          </div>
        ) : error && !classInfo ? (
          <div className="bg-white border border-red-200 rounded-2xl p-8 shadow-sm text-red-600">
            {error}
          </div>
        ) : classInfo ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
              <div>
                <span className="inline-block text-xs font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-blue-50 text-blue-700">
                  Class Registration
                </span>
                <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mt-2">
                  {classInfo.title}
                </h1>
              </div>

              <div className="text-right">
                <p className="text-xs text-slate-500">Course Fee</p>
                <p className="text-2xl font-bold text-slate-900">${classInfo.price}</p>
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                What to Expect
              </h2>
              <p className="text-slate-700 leading-relaxed">{classInfo.summary}</p>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
                {classInfo.registration_info}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Seat Availability</p>
                <p className="text-lg font-bold text-slate-900 mt-1">
                  {seatsRemaining} of {classInfo.max_seats} seats open
                </p>
              </div>
              <div className="border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Access Unlocked After</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">
                  Schedule, Live Teams Link & Homework Portal
                </p>
              </div>
            </div>

            {error && (
              <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3.5">
                {error}
              </div>
            )}

            <div className="pt-2">
              {alreadyEnrolled ? (
                <Link
                  href={`/classes/${classInfo.id}`}
                  className="block text-center w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 rounded-xl transition"
                >
                  You Are Registered — Go to Class Page
                </Link>
              ) : seatsRemaining <= 0 ? (
                <button
                  disabled
                  className="w-full bg-slate-200 text-slate-500 font-semibold py-3 rounded-xl cursor-not-allowed"
                >
                  Class Full (30 / 30 Seats Taken)
                </button>
              ) : (
                <button
                  onClick={handleConfirmRegistration}
                  disabled={submitting}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-3 rounded-xl transition"
                >
                  {submitting
                    ? 'Confirming Seat & Payment...'
                    : `Complete Registration & Pay $${classInfo.price}`}
                </button>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </main>
  )
}