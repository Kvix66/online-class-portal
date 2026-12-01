'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase'
import type { User } from '@supabase/supabase-js'

type ClassItem = {
  id: string
  title: string
  summary: string
  registration_info: string
  price: number
  max_seats: number
  schedule: string
  is_live: boolean
}

type SeatCountRow = {
  class_id: string
  seats_remaining: number
}

export default function HomePage() {
  const supabase = createClient()

  const [user, setUser] = useState<User | null>(null)
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [seatsMap, setSeatsMap] = useState<Record<string, number>>({})
  const [enrolledIds, setEnrolledIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const [isTeacher, setIsTeacher] = useState(false)

  useEffect(() => {
    async function loadData() {
      setLoading(true)

      const {
        data: { user: currentUser },
      } = await supabase.auth.getUser()
      setUser(currentUser)

      const { data: classRows } = await supabase
        .from('classes')
        .select('*')
        .order('created_at', { ascending: true })

      const { data: seatRows } = await supabase
        .from('class_seat_counts')
        .select('class_id, seats_remaining')

      const map: Record<string, number> = {}
      ;(seatRows as SeatCountRow[] | null)?.forEach((row) => {
        map[row.class_id] = row.seats_remaining
      })

      setClasses((classRows as ClassItem[] | null) ?? [])
      setSeatsMap(map)

      if (currentUser) {
        const { data: profile } = await supabase
         .from('profiles')
         .select('role')
         .eq('id', currentUser.id)
         .maybeSingle()
      setIsTeacher(profile?.role === 'teacher')

        const { data: enrollmentRows } = await supabase
          .from('enrollments')
          .select('class_id')
          .eq('user_id', currentUser.id)

        setEnrolledIds((enrollmentRows ?? []).map((e) => e.class_id))
      } else {
        setEnrolledIds([])
      }

      setLoading(false)
    }

    loadData()
  }, [])

  async function handleSignOut() {
    await supabase.auth.signOut()
    setUser(null)
    setEnrolledIds([])
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-10">
      <div className="max-w-5xl mx-auto">
        <header className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Online Class Portal</h1>
            <p className="text-slate-600 mt-1">
              Browse classes, check seat availability (max 30 per class), and manage your coursework.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <>
                <span className="text-sm text-slate-700 bg-white border border-slate-200 px-3 py-1.5 rounded-lg">
                  {user.email} {isTeacher && (
                               <Link
                                 href="/teacher/new-class"
                                 className="text-sm bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2 rounded-lg transition"
                               >
                               + Open New Class
                               </Link>
                                )}
                </span>
                <button
                  onClick={handleSignOut}
                  className="text-sm bg-slate-200 hover:bg-slate-300 text-slate-800 px-4 py-2 rounded-lg"
                >
                  Log Out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2 rounded-lg"
              >
                Log In / Sign Up
              </Link>
            )}
          </div>
        </header>

        {loading ? (
          <p className="text-slate-600 mt-8">Loading classes...</p>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
            {classes.map((cls) => {
              const isEnrolled = enrolledIds.includes(cls.id)
              const seatsLeft = seatsMap[cls.id] ?? cls.max_seats
              const isFull = seatsLeft <= 0

              return (
                <div
                  key={cls.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                        {isEnrolled
                          ? 'Registered'
                          : isFull
                          ? 'Full (0/30)'
                          : `${seatsLeft} / ${cls.max_seats} seats left`}
                      </span>
                      <span className="text-base font-bold text-slate-900">
                        ${cls.price}
                      </span>
                    </div>

                    <h2 className="text-xl font-bold text-slate-900 mt-3">{cls.title}</h2>
                    <p className="text-sm text-slate-600 mt-2">{cls.summary}</p>

                    {!isEnrolled && (
                      <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-lg p-3 mt-4">
                        {cls.registration_info}
                      </p>
                    )}
                  </div>

                  <div className="mt-6">
                    {isEnrolled ? (
                      <Link
                        href={`/classes/${cls.id}`}
                        className="block text-center w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2.5 rounded-lg"
                      >
                        Open Class & Homework
                      </Link>
                    ) : isFull ? (
                      <button
                        disabled
                        className="w-full bg-slate-200 text-slate-500 font-medium py-2.5 rounded-lg cursor-not-allowed"
                      >
                        Class Full
                      </button>
                    ) : (
                      <Link
                        href={user ? `/register/${cls.id}` : '/login'}
                        className="block text-center w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-lg"
                      >
                        {user ? 'Register & Pay' : 'Log In to Register'}
                      </Link>
                    )}
                  </div>
                </div>
              )
            })}
          </section>
        )}
      </div>
    </main>
  )
}