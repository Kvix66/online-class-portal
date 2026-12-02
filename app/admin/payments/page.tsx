'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase'

type PendingEnrollment = {
  id: string
  user_id: string
  student_email: string | null
  payment_status: string
  invoice_path: string | null
  invoice_file_name: string | null
  enrolled_at: string
  classes: {
    title: string
    price: number
  } | null
  rejection_reason:string | null
}

type AdminNotif = {
  id: string
  title: string
  message: string
  is_read: boolean
  created_at: string
}

export default function AdminPaymentsPage() {
  const supabase = createClient()
  const router = useRouter()

  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [enrollments, setEnrollments] = useState<PendingEnrollment[]>([])
  const [notifications, setNotifications] = useState<AdminNotif[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState('')

  async function loadAdminData() {
    setLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }

    const { data: profile, error: profileErr } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    const normalizedRole = (profile?.role ?? '').trim().toLowerCase()
    
    if (profileErr || normalizedRole !== 'admin') {
      setIsAdmin(false)
      setLoading(false)
      return
    }

    setIsAdmin(true)

    const { data: rows } = await supabase
      .from('enrollments')
      .select('id, user_id, student_email, payment_status, invoice_path, invoice_file_name, enrolled_at, rejection_reason, classes(title, price)')
      .order('enrolled_at', { ascending: false })

    setEnrollments((rows as unknown as PendingEnrollment[]) ?? [])

    const { data: notifs } = await supabase
      .from('admin_notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10)

    setNotifications((notifs as AdminNotif[]) ?? [])
    setLoading(false)
  }

  useEffect(() => {
    loadAdminData()
  }, [])

  async function handleViewInvoice(path: string | null) {
    if (!path) return
    const { data, error } = await supabase.storage
      .from('invoices')
      .createSignedUrl(path, 300) // Valid for 5 minutes

    if (error || !data?.signedUrl) {
      alert(`Could not open invoice: ${error?.message ?? 'Unknown error'}`)
      return
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

async function handleDecision(enrollmentId: string, decision: 'paid' | 'rejected') {
  let reason: string | null = null
  if (decision === 'rejected') {
    const input = window.prompt('Enter the reason for rejecting this payment (shown to the student):')
    if (input === null) return // Admin clicked Cancel
    reason = input.trim() || 'Receipt could not be verified. Please upload a clearer STC Pay invoice.'
  }

  setBusyId(enrollmentId)
  setStatusMsg('')

  const { error } = await supabase
    .from('enrollments')
    .update({
      payment_status: decision,
      rejection_reason: decision === 'rejected' ? reason : null,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', enrollmentId)

  setBusyId(null)
  if (error) {
    alert(error.message)
    return
  }

  setStatusMsg(
    decision === 'paid'
      ? 'Payment confirmed! The student now has full access to the class.'
      : 'Payment rejected with reason sent to the student.'
  )
  await loadAdminData()
}

  async function handleMarkNotificationsRead() {
    await supabase
      .from('admin_notifications')
      .update({ is_read: true })
      .eq('is_read', false)
    await loadAdminData()
  }

  if (loading) {
    return <main className="min-h-screen bg-slate-50 p-10 text-slate-600">Loading admin panel...</main>
  }

  if (!isAdmin) {
    return (
      <main className="min-h-screen bg-slate-50 p-10">
        <div className="max-w-lg mx-auto bg-white border border-red-200 rounded-2xl p-6">
          <h1 className="text-xl font-bold text-slate-900">Admin Access Only</h1>
          <p className="text-sm text-slate-600 mt-2">
            Set your account role to <code className="font-mono">admin</code> in Supabase{' '}
            <code className="font-mono">profiles</code> to review payments.
          </p>
          <Link href="/" className="inline-block mt-4 text-sm text-blue-600 hover:underline">
            ← Back to Home
          </Link>
        </div>
      </main>
    )
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-sm text-slate-600 hover:text-slate-900">
              ← Back to Portal
            </Link>
            <h1 className="text-3xl font-bold text-slate-900 mt-1">
              Payment Verifications & Alerts
            </h1>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={handleMarkNotificationsRead}
              className="text-sm bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2 rounded-xl"
            >
              Mark {unreadCount} Notification(s) Read
            </button>
          )}
        </div>

        {statusMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-4 text-sm">
            {statusMsg}
          </div>
        )}

        {/* Website Notifications Feed */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3">
          <h2 className="text-lg font-bold text-slate-900">
            Recent Website Notifications ({unreadCount} unread)
          </h2>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`py-3 flex items-start justify-between gap-4 ${
                    n.is_read ? 'opacity-65' : ''
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                  </div>
                  <span className="text-xs text-slate-400 shrink-0">
                    {new Date(n.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Student Invoices Table */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Student Registrations & Invoices</h2>

          {enrollments.length === 0 ? (
            <p className="text-sm text-slate-500">No student registrations yet.</p>
          ) : (
            <div className="space-y-4">
              {enrollments.map((item) => (
                <div
                  key={item.id}
                  className="border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {item.classes?.title ?? 'Class'}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          item.payment_status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.payment_status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.payment_status.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">
                      Student: <strong>{item.student_email ?? item.user_id}</strong> • Fee:{' '}
                      <strong>{item.classes?.price ?? 0} SAR</strong>
                    </p>
                    <p className="text-xs text-slate-400">
                      Submitted: {new Date(item.enrolled_at).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.invoice_path && (
                      <button
                        onClick={() => handleViewInvoice(item.invoice_path)}
                        className="text-sm bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium px-3.5 py-2 rounded-lg"
                      >
                        View Invoice ({item.invoice_file_name})
                      </button>
                    )}

                    {item.payment_status !== 'paid' && (
                      <button
                        onClick={() => handleDecision(item.id, 'paid')}
                        disabled={busyId === item.id}
                        className="text-sm bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-3.5 py-2 rounded-lg"
                      >
                        Confirm Payment
                      </button>
                    )}

                    {item.payment_status === 'pending' && (
                      <button
                        onClick={() => handleDecision(item.id, 'rejected')}
                        disabled={busyId === item.id}
                        className="text-sm bg-red-600 hover:bg-red-700 text-white font-medium px-3.5 py-2 rounded-lg"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}