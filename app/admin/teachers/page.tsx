'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase'

type ProfileRow = {
  id: string
  email: string | null
  full_name: string | null
  role: string
}

type ClassAssignRow = {
  id: string
  title: string
  schedule: string
  teacher_id: string | null
}

type ScheduleRequestRow = {
  id: string
  class_id: string
  teacher_id: string
  teacher_email: string | null
  current_schedule: string
  requested_schedule: string
  next_class_at: string
  reason: string | null
  status: string
  admin_note: string | null
  created_at: string
  classes: {
    title: string
  } | null
}

export default function AdminTeachersPage() {
  const supabase = createClient()
  const router = useRouter()

  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(true)

  const [profiles, setProfiles] = useState<ProfileRow[]>([])
  const [classes, setClasses] = useState<ClassAssignRow[]>([])
  const [requests, setRequests] = useState<ScheduleRequestRow[]>([])

  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  async function loadAdminManagement() {
    setLoading(true)
    setErrorMsg('')

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }

    const { data: myProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    if ((myProfile?.role ?? '').trim().toLowerCase() !== 'admin') {
      setIsAdmin(false)
      setLoading(false)
      return
    }

    setIsAdmin(true)

    const [{ data: allProfiles }, { data: allClasses }, { data: reqRows }] = await Promise.all([
      supabase.from('profiles').select('id, email, full_name, role').order('email', { ascending: true }),
      supabase.from('classes').select('id, title, schedule, teacher_id').order('created_at', { ascending: true }),
      supabase
        .from('schedule_change_requests')
        .select('id, class_id, teacher_id, teacher_email, current_schedule, requested_schedule, next_class_at, reason, status, admin_note, created_at, classes(title)')
        .order('created_at', { ascending: false }),
    ])

    setProfiles((allProfiles as ProfileRow[]) ?? [])
    setClasses((allClasses as ClassAssignRow[]) ?? [])
    setRequests((reqRows as unknown as ScheduleRequestRow[]) ?? [])
    setLoading(false)
  }

  useEffect(() => {
    loadAdminManagement()
  }, [])

  async function handleRoleChange(userId: string, newRole: 'student' | 'teacher') {
    setBusyKey(`role-${userId}`)
    setStatusMsg('')
    setErrorMsg('')

    const { error } = await supabase
      .from('profiles')
      .update({ role: newRole })
      .eq('id', userId)

    setBusyKey(null)
    if (error) {
      setErrorMsg(error.message)
      return
    }

    setStatusMsg(`User role updated to "${newRole}".`)
    await loadAdminManagement()
  }

  async function handleAssignTeacher(classId: string, teacherId: string) {
    setBusyKey(`class-${classId}`)
    setStatusMsg('')
    setErrorMsg('')

    const { error } = await supabase
      .from('classes')
      .update({ teacher_id: teacherId || null })
      .eq('id', classId)

    setBusyKey(null)
    if (error) {
      setErrorMsg(error.message)
      return
    }

    setStatusMsg('Class teacher assignment updated.')
    await loadAdminManagement()
  }

  async function handleRequestDecision(req: ScheduleRequestRow, decision: 'approved' | 'denied') {
    let note: string | null = null
    if (decision === 'denied') {
      const input = window.prompt('Enter reason for denying this time change (shown to the teacher):')
      if (input === null) return
      note = input.trim() || 'Requested time conflicts with the current schedule.'
    }

    setBusyKey(`req-${req.id}`)
    setStatusMsg('')
    setErrorMsg('')

    // 1. If approved, update the actual class schedule
    if (decision === 'approved') {
      const { error: clsErr } = await supabase
        .from('classes')
        .update({ schedule: req.requested_schedule })
        .eq('id', req.class_id)

      if (clsErr) {
        setBusyKey(null)
        setErrorMsg(`Could not update class schedule: ${clsErr.message}`)
        return
      }
    }

    // 2. Update request status
    const { error: reqErr } = await supabase
      .from('schedule_change_requests')
      .update({
        status: decision,
        admin_note: note,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', req.id)

    setBusyKey(null)
    if (reqErr) {
      setErrorMsg(reqErr.message)
      return
    }

    setStatusMsg(
      decision === 'approved'
        ? 'Time change approved and class schedule updated!'
        : 'Time change request denied.'
    )
    await loadAdminManagement()
  }

  if (loading) {
    return <main className="min-h-screen bg-slate-50 p-10 text-slate-600">Loading management panel...</main>
  }

  if (!isAdmin) {
    return (
      <main className="min-h-screen bg-slate-50 p-10">
        <div className="max-w-lg mx-auto bg-white border border-red-200 rounded-2xl p-6">
          <h1 className="text-xl font-bold text-slate-900">Admin Access Only</h1>
          <Link href="/" className="inline-block mt-4 text-sm text-blue-600 hover:underline">
            ← Back to Home
          </Link>
        </div>
      </main>
    )
  }

  const teacherUsers = profiles.filter((p) => p.role === 'teacher')

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <Link href="/" className="text-sm text-slate-600 hover:text-slate-900">
            ← Back to Portal
          </Link>
          <h1 className="text-3xl font-bold text-slate-900 mt-1">
            Teachers, Class Assignments & Schedule Requests
          </h1>
        </div>

        {statusMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-4 text-sm">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">
            {errorMsg}
          </div>
        )}

        {/* 1. Teacher Time-Change Requests */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-xl font-bold text-slate-900">
            Teacher Time-Change Requests (24h Advance Rule)
          </h2>

          {requests.length === 0 ? (
            <p className="text-sm text-slate-500">No time-change requests submitted yet.</p>
          ) : (
            <div className="space-y-4">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {req.classes?.title ?? 'Class'}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          req.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'denied'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {req.status.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">
                      Teacher: <strong>{req.teacher_email ?? req.teacher_id}</strong>
                    </p>
                    <p className="text-sm text-slate-700">
                      Current: <span className="line-through text-slate-400">{req.current_schedule}</span>{' '}
                      → Requested: <strong className="text-blue-700">{req.requested_schedule}</strong>
                    </p>
                    <p className="text-xs text-slate-500">
                      Next class starts: {new Date(req.next_class_at).toLocaleString()}
                      {req.reason ? ` • Reason: ${req.reason}` : ''}
                    </p>
                    {req.admin_note && (
                      <p className="text-xs text-red-700">Admin note: {req.admin_note}</p>
                    )}
                  </div>

                  {req.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleRequestDecision(req, 'approved')}
                        disabled={busyKey === `req-${req.id}`}
                        className="text-sm bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-3.5 py-2 rounded-lg"
                      >
                        Accept & Update Time
                      </button>
                      <button
                        onClick={() => handleRequestDecision(req, 'denied')}
                        disabled={busyKey === `req-${req.id}`}
                        className="text-sm bg-red-600 hover:bg-red-700 text-white font-medium px-3.5 py-2 rounded-lg"
                      >
                        Deny
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 2. Assign Classes to Specific Teachers */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-xl font-bold text-slate-900">Assign Classes to Teachers</h2>

          {classes.length === 0 ? (
            <p className="text-sm text-slate-500">No classes created yet.</p>
          ) : (
            <div className="space-y-3">
              {classes.map((cls) => (
                <div
                  key={cls.id}
                  className="border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-bold text-slate-900">{cls.title}</p>
                    <p className="text-xs text-slate-500">Schedule: {cls.schedule}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={cls.teacher_id ?? ''}
                      disabled={busyKey === `class-${cls.id}`}
                      onChange={(e) => handleAssignTeacher(cls.id, e.target.value)}
                      className="border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 bg-white"
                    >
                      <option value="">-- Unassigned --</option>
                      {teacherUsers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.email ?? t.full_name ?? t.id}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. Promote / Assign Users as Teachers */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-xl font-bold text-slate-900">Assign Teacher Roles</h2>
          <p className="text-xs text-slate-500">
            Users must sign up on the portal first, then you can assign them as a teacher here.
          </p>

          <div className="divide-y divide-slate-100">
            {profiles
              .filter((p) => p.role !== 'admin')
              .map((u) => (
                <div key={u.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {u.email ?? u.full_name ?? u.id}
                    </p>
                    <p className="text-xs text-slate-500 uppercase">Current Role: {u.role}</p>
                  </div>

                  {u.role === 'teacher' ? (
                    <button
                      onClick={() => handleRoleChange(u.id, 'student')}
                      disabled={busyKey === `role-${u.id}`}
                      className="text-xs bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold px-3.5 py-2 rounded-lg"
                    >
                      Remove Teacher Role
                    </button>
                  ) : (
                    <button
                      onClick={() => handleRoleChange(u.id, 'teacher')}
                      disabled={busyKey === `role-${u.id}`}
                      className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-3.5 py-2 rounded-lg"
                    >
                      Assign as Teacher
                    </button>
                  )}
                </div>
              ))}
          </div>
        </section>
      </div>
    </main>
  )
}