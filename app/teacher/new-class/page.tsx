'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase'

export default function NewClassPage() {
  const supabase = createClient()
  const router = useRouter()

  const [checkingRole, setCheckingRole] = useState(true)
  const [isTeacher, setIsTeacher] = useState(false)

  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [registrationInfo, setRegistrationInfo] = useState('')
  const [price, setPrice] = useState('100')
  const [maxSeats, setMaxSeats] = useState('30')
  const [schedule, setSchedule] = useState('')
  const [teamsUrl, setTeamsUrl] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    async function verifyTeacher() {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()

      if (profile?.role === 'teacher') {
        setIsTeacher(true)
      }
      setCheckingRole(false)
    }

    verifyTeacher()
  }, [])

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }

    // 1. Insert the public class details
    const { data: createdClass, error: classError } = await supabase
      .from('classes')
      .insert({
        teacher_id: user.id,
        title,
        summary,
        registration_info: registrationInfo,
        price: Number(price),
        max_seats: Number(maxSeats),
        schedule,
        is_live: false,
      })
      .select('id')
      .single()

    if (classError || !createdClass) {
      setSubmitting(false)
      setError(classError?.message ?? 'Failed to create class.')
      return
    }

    // 2. Store the private Teams link separately
    const { error: privateError } = await supabase
      .from('class_private_details')
      .insert({
        class_id: createdClass.id,
        teams_url: teamsUrl,
      })

    setSubmitting(false)

    if (privateError) {
      setError(`Class created, but Teams link failed: ${privateError.message}`)
      return
    }

    router.push('/')
    router.refresh()
  }

  if (checkingRole) {
    return <main className="min-h-screen bg-slate-50 p-10 text-slate-600">Checking permissions...</main>
  }

  if (!isTeacher) {
    return (
      <main className="min-h-screen bg-slate-50 p-10">
        <div className="max-w-lg mx-auto bg-white border border-red-200 rounded-2xl p-6">
          <h1 className="text-xl font-bold text-slate-900">Teacher Access Only</h1>
          <p className="text-sm text-slate-600 mt-2">
            Only accounts with the teacher role can open new classes.
          </p>
          <Link href="/" className="inline-block mt-4 text-sm text-blue-600 hover:underline">
            ← Back to Home
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 p-6 md:p-10">
      <div className="max-w-2xl mx-auto">
        <Link href="/" className="text-sm text-slate-600 hover:text-slate-900">
          ← Back to Portal
        </Link>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm mt-4">
          <h1 className="text-2xl font-bold text-slate-900">Open a New Class</h1>
          <p className="text-sm text-slate-600 mt-1">
            Publish a new course to the catalog. Teams links stay hidden until students register and you start the class.
          </p>

          <form onSubmit={handleCreateClass} className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Class Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Full-Stack React & Next.js"
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                What to Expect (Public Summary)
              </label>
              <textarea
                required
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe what students will learn..."
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                How to Register & Course Details (Shown Before Registration)
              </label>
              <textarea
                required
                rows={2}
                value={registrationInfo}
                onChange={(e) => setRegistrationInfo(e.target.value)}
                placeholder="e.g., Includes 8 live sessions and weekly graded homework. Complete payment to claim a seat."
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Price ($)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Max Seats</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  required
                  value={maxSeats}
                  onChange={(e) => setMaxSeats(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Class Schedule (Revealed After Registration)
              </label>
              <input
                type="text"
                required
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                placeholder="e.g., Sundays & Tuesdays • 7:00 PM - 8:30 PM"
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Microsoft Teams Meeting Link (Private)
              </label>
              <input
                type="url"
                required
                value={teamsUrl}
                onChange={(e) => setTeamsUrl(e.target.value)}
                placeholder="https://teams.microsoft.com/l/meetup-join/..."
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
              />
            </div>

            {error && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-3 rounded-xl transition"
            >
              {submitting ? 'Creating Class...' : 'Publish Class'}
            </button>
          </form>
        </div>
      </div>
    </main>
  )
}