'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase'
import type { User } from '@supabase/supabase-js'
import {
  buildClassCardViewModel,
  fetchHomeCatalogData,
  type AdminNotification,
  type EnrichedClassCard,
} from '@/lib/homeCatalog'

const BADGE_STYLES: Record<EnrichedClassCard['badgeTone'], string> = {
  paid: 'bg-emerald-100 text-emerald-800',
  pending: 'bg-amber-100 text-amber-800',
  teacher: 'bg-indigo-100 text-indigo-800',
  default: 'bg-slate-100 text-slate-700',
}

const ACTION_STYLES: Record<EnrichedClassCard['action']['kind'], string> = {
  teacher_workspace: 'block text-center w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2.5 rounded-xl transition',
  paid: 'block text-center w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2.5 rounded-xl transition',
  pending: 'block text-center w-full bg-amber-500 hover:bg-amber-600 text-white font-medium py-2.5 rounded-xl transition',
  rejected: 'block text-center w-full bg-red-600 hover:bg-red-700 text-white font-medium py-2.5 rounded-xl transition',
  full: 'w-full bg-slate-200 text-slate-500 font-medium py-2.5 rounded-xl cursor-not-allowed',
  register: 'block text-center w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-xl transition',
}

export default function HomePage() {
  const supabase = createClient()

  const [user, setUser] = useState<User | null>(null)
  const [userRole, setUserRole] = useState<string>('student')
  const [cards, setCards] = useState<EnrichedClassCard[]>([])
  const [unreadNotifications, setUnreadNotifications] = useState<AdminNotification[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    async function loadData() {
      setLoading(true)
      setErrorMsg('')

      const result = await fetchHomeCatalogData(supabase)
      if (result.error || !result.data) {
        setErrorMsg(result.error ?? 'Could not load classes.')
        setLoading(false)
        return
      }

      setUser(result.data.user)
      setUserRole(result.data.userRole)
      setCards(result.data.cards)
      setUnreadNotifications(result.data.unreadNotifications)
      setLoading(false)
    }

    loadData()
  }, [])

  async function handleSignOut() {
    await supabase.auth.signOut()
    setUser(null)
    setUserRole('student')
    setUnreadNotifications([])
    setCards((prev) =>
      prev.map((c) =>
        buildClassCardViewModel({
          cls: c.classItem,
          user: null,
          userRole: 'student',
          interestedYear: null,
          seatsLeft: c.seatsLeft,
          paymentStatus: undefined,
        })
      )
    )
  }

  const isAdmin = userRole === 'admin'

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 p-6 md:p-10">
      <div className="max-w-5xl mx-auto">
        <header className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Online Class Portal</h1>
            <p className="text-slate-600 mt-1">
              Browse classes, check seat availability (max 30 per class), and manage your coursework.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {user ? (
              <>
                {isAdmin && (
                  <>
                    <Link
                      href="/admin/payments"
                      className="relative inline-flex items-center gap-2 text-sm bg-purple-700 hover:bg-purple-800 text-white font-medium px-4 py-2 rounded-lg transition"
                    >
                      <span>Admin Reviews</span>
                      {unreadNotifications.length > 0 && (
                        <span className="bg-amber-400 text-slate-950 text-xs font-bold px-2 py-0.5 rounded-full">
                          {unreadNotifications.length}
                        </span>
                      )}
                    </Link>

                    <Link
                      href="/teacher/new-class"
                      className="text-sm bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2 rounded-lg transition"
                    >
                      + Open New Class
                    </Link>

                    <Link
                      href="/admin/teachers"
                      className="text-sm bg-slate-800 hover:bg-slate-900 text-white font-medium px-4 py-2 rounded-lg transition"
                    >
                      Teachers & Schedules
                    </Link>
                  </>
                )}

                <span className="text-sm text-slate-700 bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-2xs">
                  {user.email}
                </span>

                <button
                  onClick={handleSignOut}
                  className="text-sm bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 px-4 py-2 rounded-lg transition"
                >
                  Log Out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2 rounded-lg transition"
              >
                Log In / Sign Up
              </Link>
            )}
          </div>
        </header>

        {isAdmin && unreadNotifications.length > 0 && (
          <div className="mt-6 bg-purple-50 border border-purple-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-purple-950">
                You have {unreadNotifications.length} new payment verification alert(s)
              </p>
              <p className="text-xs text-purple-800 mt-0.5">
                Latest: {unreadNotifications[0].message}
              </p>
            </div>
            <Link
              href="/admin/payments"
              className="text-sm bg-purple-700 hover:bg-purple-800 text-white font-semibold px-4 py-2 rounded-xl transition"
            >
              Review Invoices →
            </Link>
          </div>
        )}

        {loading ? (
          <p className="text-slate-600 mt-8">Loading classes...</p>
        ) : errorMsg ? (
          <div className="mt-8 bg-red-50 border border-red-200 text-red-700 rounded-xl p-4">
            {errorMsg}
          </div>
        ) : cards.length === 0 ? (
          <div className="mt-8 bg-white border border-slate-200 rounded-xl p-6 text-slate-600">
            No classes found in the database yet.
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
            {cards.map((card) => {
              const { classItem: cls, badgeText, badgeTone, isRecommended, paymentStatus, action } = card
              const showRegistrationInfo = paymentStatus !== 'paid'

              return (
                <article
                  key={cls.id}
                  className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold uppercase tracking-wide px-2.5 py-1 rounded-full ${BADGE_STYLES[badgeTone]}`}
                      >
                        {badgeText}
                      </span>
                      <span className="text-base font-bold text-slate-900">
                        {cls.price} SAR
                      </span>
                    </div>

                    {isRecommended && (
                      <span className="inline-block mt-2.5 text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 px-2.5 py-0.5 rounded-full">
                        Recommended for your level
                      </span>
                    )}

                    <h2 className="text-xl font-bold text-slate-900 mt-3">{cls.title}</h2>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{cls.summary}</p>

                    {showRegistrationInfo && (
                      <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 mt-4 leading-relaxed">
                        {cls.registration_info}
                      </p>
                    )}
                  </div>

                  <div className="mt-6">
                    {action.kind === 'full' ? (
                      <button type="button" disabled className={ACTION_STYLES.full}>
                        {action.label}
                      </button>
                    ) : (
                      <Link href={action.href} className={ACTION_STYLES[action.kind]}>
                        {action.label}
                      </Link>
                    )}
                  </div>
                </article>
              )
            })}
          </section>
        )}
      </div>
    </main>
  )
}