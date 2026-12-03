'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase'
import type { User } from '@supabase/supabase-js'

type ClassRow = {
  id: string
  teacher_id: string | null
  title: string
  summary: string
  registration_info: string
  price: number
  max_seats: number
  schedule: string
  is_live: boolean
}

type AssignmentRow = {
  id: string
  class_id: string
  title: string
  instructions: string | null
  opens_at: string
  closes_at: string
}

type SubmissionRow = {
  id: string
  assignment_id: string
  user_id: string
  file_path: string
  file_name: string
  submitted_at: string
}

type TimeChangeRequestRow = {
  id: string
  requested_schedule: string
  next_class_at: string
  reason: string | null
  status: string
  admin_note: string | null
  created_at: string
}

export default function ClassWorkspacePage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const supabase = createClient()
  const classId = params.id

  const [user, setUser] = useState<User | null>(null)
  const [classData, setClassData] = useState<ClassRow | null>(null)
  const [teamsUrl, setTeamsUrl] = useState<string>('')
  const [isEnrolled, setIsEnrolled] = useState(false)
  const [isAssignedTeacher, setIsAssignedTeacher] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)

  const [assignments, setAssignments] = useState<AssignmentRow[]>([])
  const [submissionsByAssignment, setSubmissionsByAssignment] = useState<
    Record<string, SubmissionRow>
  >({})
  const [timeRequests, setTimeRequests] = useState<TimeChangeRequestRow[]>([])

  // Edit state (Teachers edit summary + teamsUrl; Admins can also edit title/schedule)
  const [editTitle, setEditTitle] = useState('')
  const [editSummary, setEditSummary] = useState('')
  const [editSchedule, setEditSchedule] = useState('')
  const [editTeamsUrl, setEditTeamsUrl] = useState('')
  const [savingClass, setSavingClass] = useState(false)
  const [togglingLive, setTogglingLive] = useState(false)

  // Teacher 24-hour advance time change request state
  const [requestedSchedule, setRequestedSchedule] = useState('')
  const [nextClassDateTime, setNextClassDateTime] = useState('')
  const [timeChangeReason, setTimeChangeReason] = useState('')
  const [submittingTimeReq, setSubmittingTimeReq] = useState(false)

  // Teacher new homework assignment state
  const [hwTitle, setHwTitle] = useState('')
  const [hwInstructions, setHwInstructions] = useState('')
  const [durationMinutes, setDurationMinutes] = useState('120')
  const [creatingHw, setCreatingHw] = useState(false)

  // Student file upload state
  const [selectedFiles, setSelectedFiles] = useState<Record<string, File | null>>({})
  const [busyAssignmentId, setBusyAssignmentId] = useState<string | null>(null)

  const [loading, setLoading] = useState(true)
  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  async function loadWorkspace() {
    setLoading(true)
    setErrorMessage('')

    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser()

    if (!currentUser) {
      router.push('/login')
      return
    }
    setUser(currentUser)

    const [{ data: cls, error: clsErr }, { data: profile }] = await Promise.all([
      supabase.from('classes').select('*').eq('id', classId).single(),
      supabase.from('profiles').select('role').eq('id', currentUser.id).maybeSingle(),
    ])

    if (clsErr || !cls) {
      setErrorMessage('Class not found.')
      setLoading(false)
      return
    }

    const typedClass = cls as ClassRow
    setClassData(typedClass)

    const adminFlag = (profile?.role ?? '').trim().toLowerCase() === 'admin'
    const assignedTeacher = typedClass.teacher_id === currentUser.id
    setIsAdmin(adminFlag)
    setIsAssignedTeacher(assignedTeacher)

    const { data: enrollment } = await supabase
      .from('enrollments')
      .select('id')
      .eq('class_id', classId)
      .eq('user_id', currentUser.id)
      .eq('payment_status', 'paid')
      .maybeSingle()

    const enrolled = Boolean(enrollment)
    setIsEnrolled(enrolled)

    setEditTitle(typedClass.title)
    setEditSummary(typedClass.summary)
    setEditSchedule(typedClass.schedule)

    if (enrolled || assignedTeacher || adminFlag) {
      const { data: priv } = await supabase
        .from('class_private_details')
        .select('teams_url')
        .eq('class_id', classId)
        .maybeSingle()

      const link = priv?.teams_url ?? ''
      setTeamsUrl(link)
      setEditTeamsUrl(link)

      const { data: hwList } = await supabase
        .from('assignments')
        .select('*')
        .eq('class_id', classId)
        .order('created_at', { ascending: false })

      const list = (hwList as AssignmentRow[] | null) ?? []
      setAssignments(list)

      if (list.length > 0) {
        const assignmentIds = list.map((a) => a.id)
        const { data: subs } = await supabase
          .from('submissions')
          .select('*')
          .eq('user_id', currentUser.id)
          .in('assignment_id', assignmentIds)

        const subMap: Record<string, SubmissionRow> = {}
        ;(subs as SubmissionRow[] | null)?.forEach((s) => {
          subMap[s.assignment_id] = s
        })
        setSubmissionsByAssignment(subMap)
      }

      if (assignedTeacher || adminFlag) {
        const { data: reqRows } = await supabase
          .from('schedule_change_requests')
          .select('id, requested_schedule, next_class_at, reason, status, admin_note, created_at')
          .eq('class_id', classId)
          .order('created_at', { ascending: false })

        setTimeRequests((reqRows as TimeChangeRequestRow[]) ?? [])
      }
    }

    setLoading(false)
  }

  useEffect(() => {
    if (classId) {
      loadWorkspace()
    }
  }, [classId])

  const canManageClass = isAssignedTeacher || isAdmin

  async function handleToggleLive() {
    if (!classData || !canManageClass) return
    setTogglingLive(true)
    setErrorMessage('')
    setStatusMessage('')

    const nextLive = !classData.is_live
    const { error } = await supabase
      .from('classes')
      .update({ is_live: nextLive })
      .eq('id', classData.id)

    setTogglingLive(false)
    if (error) {
      setErrorMessage(error.message)
      return
    }

    setClassData({ ...classData, is_live: nextLive })
    setStatusMessage(
      nextLive
        ? 'Class is now LIVE — enrolled students can see the Teams link.'
        : 'Class set to scheduled — Teams link is hidden until class starts.'
    )
  }

  async function handleSaveClassEdits(e: React.FormEvent) {
    e.preventDefault()
    if (!classData || !canManageClass) return

    setSavingClass(true)
    setErrorMessage('')
    setStatusMessage('')

    // Teachers update summary only; Admins can also update title & schedule
    const updatePayload = isAdmin
      ? { title: editTitle, summary: editSummary, schedule: editSchedule }
      : { summary: editSummary }

    const { error: clsUpdateErr } = await supabase
      .from('classes')
      .update(updatePayload)
      .eq('id', classData.id)

    if (clsUpdateErr) {
      setSavingClass(false)
      setErrorMessage(clsUpdateErr.message)
      return
    }

    const { error: privUpdateErr } = await supabase
      .from('class_private_details')
      .update({ teams_url: editTeamsUrl })
      .eq('class_id', classData.id)

    setSavingClass(false)
    if (privUpdateErr) {
      setErrorMessage(`Saved summary, but Teams link failed: ${privUpdateErr.message}`)
      return
    }

    setTeamsUrl(editTeamsUrl)
    setClassData({
      ...classData,
      ...updatePayload,
    })
    setStatusMessage('Class details updated.')
  }

  async function handleSubmitTimeChangeRequest(e: React.FormEvent) {
    e.preventDefault()
    if (!classData || !user || !isAssignedTeacher) return

    setErrorMessage('')
    setStatusMessage('')

    const nextClassMs = new Date(nextClassDateTime).getTime()
    const hoursUntilClass = (nextClassMs - Date.now()) / (1000 * 60 * 60)

    if (Number.isNaN(nextClassMs) || hoursUntilClass < 24) {
      setErrorMessage(
        'Time change requests must be submitted at least 24 hours before the next scheduled class.'
      )
      return
    }

    setSubmittingTimeReq(true)

    const { error: reqErr } = await supabase.from('schedule_change_requests').insert({
      class_id: classData.id,
      teacher_id: user.id,
      teacher_email: user.email,
      current_schedule: classData.schedule,
      requested_schedule: requestedSchedule,
      next_class_at: new Date(nextClassDateTime).toISOString(),
      reason: timeChangeReason || null,
    })

    if (reqErr) {
      setSubmittingTimeReq(false)
      setErrorMessage(reqErr.message)
      return
    }

    // Notify admin inside the website
    await supabase.from('admin_notifications').insert({
      title: `Time Change Request: ${classData.title}`,
      message: `${user.email} requested changing schedule from "${classData.schedule}" to "${requestedSchedule}".`,
    })

    setSubmittingTimeReq(false)
    setRequestedSchedule('')
    setNextClassDateTime('')
    setTimeChangeReason('')
    setStatusMessage('Time change request sent to the admin for approval.')
    await loadWorkspace()
  }

  async function handleCreateAssignment(e: React.FormEvent) {
    e.preventDefault()
    if (!classData || !canManageClass) return

    setCreatingHw(true)
    setErrorMessage('')
    setStatusMessage('')

    const mins = Math.max(1, Number(durationMinutes) || 60)
    const now = new Date()
    const closesAt = new Date(now.getTime() + mins * 60 * 1000).toISOString()

    const { error } = await supabase.from('assignments').insert({
      class_id: classData.id,
      title: hwTitle,
      instructions: hwInstructions || null,
      opens_at: now.toISOString(),
      closes_at: closesAt,
    })

    setCreatingHw(false)
    if (error) {
      setErrorMessage(error.message)
      return
    }

    setHwTitle('')
    setHwInstructions('')
    setStatusMessage(`Homework opened! It will close automatically in ${mins} minutes.`)
    await loadWorkspace()
  }

  async function handleUploadHomework(assignment: AssignmentRow) {
    if (!user) return
    const file = selectedFiles[assignment.id]
    if (!file) {
      setErrorMessage('Please choose a file first.')
      return
    }

    if (submissionsByAssignment[assignment.id]) {
      setErrorMessage('Delete your old file first before uploading a new one.')
      return
    }

    setBusyAssignmentId(assignment.id)
    setErrorMessage('')
    setStatusMessage('')

    const safeFileName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const storagePath = `${user.id}/${assignment.id}/${safeFileName}`

    const { error: uploadErr } = await supabase.storage
      .from('homework')
      .upload(storagePath, file)

    if (uploadErr) {
      setBusyAssignmentId(null)
      setErrorMessage(`Upload failed: ${uploadErr.message}`)
      return
    }

    const { error: insertErr } = await supabase.from('submissions').insert({
      assignment_id: assignment.id,
      user_id: user.id,
      file_path: storagePath,
      file_name: file.name,
    })

    setBusyAssignmentId(null)
    if (insertErr) {
      setErrorMessage(`Saved file, but recording submission failed: ${insertErr.message}`)
      return
    }

    setSelectedFiles((prev) => ({ ...prev, [assignment.id]: null }))
    setStatusMessage(`Uploaded "${file.name}".`)
    await loadWorkspace()
  }

  async function handleDeleteSubmission(sub: SubmissionRow) {
    setBusyAssignmentId(sub.assignment_id)
    setErrorMessage('')
    setStatusMessage('')

    const { error: storageErr } = await supabase.storage
      .from('homework')
      .remove([sub.file_path])

    if (storageErr) {
      setBusyAssignmentId(null)
      setErrorMessage(`Could not delete file: ${storageErr.message}`)
      return
    }

    const { error: dbErr } = await supabase
      .from('submissions')
      .delete()
      .eq('id', sub.id)

    setBusyAssignmentId(null)
    if (dbErr) {
      setErrorMessage(`Could not remove submission record: ${dbErr.message}`)
      return
    }

    setStatusMessage('Previous file deleted. You can now upload a new file before the deadline.')
    await loadWorkspace()
  }

  if (loading) {
    return <main className="min-h-screen bg-slate-50 p-10 text-slate-600">Loading class...</main>
  }

  if (!classData) {
    return (
      <main className="min-h-screen bg-slate-50 p-10">
        <div className="max-w-xl mx-auto bg-white border border-red-200 rounded-2xl p-6 text-red-700">
          {errorMessage || 'Class unavailable.'}
        </div>
      </main>
    )
  }

  if (!isEnrolled && !canManageClass) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 p-6 md:p-10">
        <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm space-y-5">
          <Link href="/" className="text-sm text-slate-600 hover:text-slate-900">
            ← Back to All Classes
          </Link>
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-2xl font-bold text-slate-900">{classData.title}</h1>
            <span className="text-lg font-bold text-slate-900">{classData.price} SAR</span>
          </div>
          <p className="text-slate-700 leading-relaxed">{classData.summary}</p>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
            {classData.registration_info}
          </div>
          <Link
            href={`/register/${classData.id}`}
            className="block text-center w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl transition"
          >
            Register & Pay via STC Pay
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 p-6 md:p-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="text-sm font-medium text-slate-600 hover:text-slate-900">
            ← Back to All Classes
          </Link>
          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
            {isAdmin ? 'Admin' : isAssignedTeacher ? 'Assigned Teacher' : 'Enrolled Student'}
          </span>
        </div>

        {statusMessage && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-4 text-sm">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">
            {errorMessage}
          </div>
        )}

        {/* Schedule & Live Teams Link Card */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-slate-900">{classData.title}</h1>
              <p className="text-slate-600 mt-1">{classData.summary}</p>
            </div>

            {canManageClass && (
              <button
                onClick={handleToggleLive}
                disabled={togglingLive}
                className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition ${
                  classData.is_live
                    ? 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                {togglingLive
                  ? 'Updating...'
                  : classData.is_live
                  ? 'End Class (Hide Teams Link)'
                  : 'Start Class (Show Teams Link)'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Class Schedule
              </p>
              <p className="text-base font-semibold text-slate-900 mt-1">
                {classData.schedule}
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Microsoft Teams Link
              </p>
              {classData.is_live && teamsUrl ? (
                <a
                  href={teamsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block mt-1 text-base font-semibold text-blue-600 hover:underline break-all"
                >
                  Join Live Teams Session →
                </a>
              ) : (
                <p className="text-sm text-slate-600 mt-1">
                  Class has not started yet. The Teams link appears once the teacher starts the class.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Homework Assignments Section */}
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-slate-900">Homework Submissions</h2>

          {assignments.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-slate-600 text-sm">
              No homework assignments opened for this class yet.
            </div>
          ) : (
            assignments.map((hw) => {
              const isOpen = Date.now() <= new Date(hw.closes_at).getTime()
              const existingSub = submissionsByAssignment[hw.id]
              const isBusy = busyAssignmentId === hw.id

              return (
                <div
                  key={hw.id}
                  className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">{hw.title}</h3>
                      {hw.instructions && (
                        <p className="text-sm text-slate-600 mt-1">{hw.instructions}</p>
                      )}
                    </div>
                    <span
                      className={`text-xs font-semibold px-3 py-1 rounded-full ${
                        isOpen ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isOpen
                        ? `Closes ${new Date(hw.closes_at).toLocaleString()}`
                        : 'Closed Automatically'}
                    </span>
                  </div>

                  {!isOpen ? (
                    <p className="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                      Submission window is closed.
                      {existingSub ? ` Your submitted file: ${existingSub.file_name}` : ''}
                    </p>
                  ) : existingSub ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50/70 border border-emerald-200 rounded-xl p-4">
                      <div>
                        <p className="text-xs font-semibold text-emerald-800">
                          1 File Uploaded (Limit: 1 file per assignment)
                        </p>
                        <p className="text-sm font-medium text-slate-900 mt-0.5">
                          {existingSub.file_name}
                        </p>
                      </div>
                      <button
                        onClick={() => handleDeleteSubmission(existingSub)}
                        disabled={isBusy}
                        className="text-sm bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-medium px-4 py-2 rounded-lg transition"
                      >
                        {isBusy ? 'Deleting...' : 'Delete File to Upload New One'}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <input
                        type="file"
                        onChange={(e) =>
                          setSelectedFiles((prev) => ({
                            ...prev,
                            [hw.id]: e.target.files?.[0] ?? null,
                          }))
                        }
                        className="text-sm text-slate-700 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-slate-100 file:text-slate-800 hover:file:bg-slate-200"
                      />
                      <button
                        onClick={() => handleUploadHomework(hw)}
                        disabled={isBusy}
                        className="text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium px-4 py-2 rounded-lg transition"
                      >
                        {isBusy ? 'Uploading...' : 'Upload Homework'}
                      </button>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </section>

        {/* Teacher / Admin Management Controls */}
        {canManageClass && (
          <div className="space-y-6 pt-2">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Edit Class Summary & Teams Link */}
              <form
                onSubmit={handleSaveClassEdits}
                className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4"
              >
                <h2 className="text-xl font-bold text-slate-900">
                  {isAdmin ? 'Edit Class (Admin)' : 'Edit Summary & Teams Link'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isAdmin
                    ? 'As admin, you can update title, schedule, summary, and Teams link.'
                    : 'You can update the class summary and Microsoft Teams link.'}
                </p>

                {isAdmin && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
                      <input
                        type="text"
                        required
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Schedule
                      </label>
                      <input
                        type="text"
                        required
                        value={editSchedule}
                        onChange={(e) => setEditSchedule(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Summary (What to Expect)
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Microsoft Teams Link
                  </label>
                  <input
                    type="url"
                    required
                    value={editTeamsUrl}
                    onChange={(e) => setEditTeamsUrl(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingClass}
                  className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl transition"
                >
                  {savingClass ? 'Saving...' : 'Save Changes'}
                </button>
              </form>

              {/* Open Timed Homework Form */}
              <form
                onSubmit={handleCreateAssignment}
                className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4"
              >
                <h2 className="text-xl font-bold text-slate-900">Open Homework Submission</h2>
                <p className="text-xs text-slate-500">
                  Automatically closes after the timer expires.
                </p>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Assignment Title
                  </label>
                  <input
                    type="text"
                    required
                    value={hwTitle}
                    onChange={(e) => setHwTitle(e.target.value)}
                    placeholder="e.g., Lab 2: SQL Joins"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={hwInstructions}
                    onChange={(e) => setHwInstructions(e.target.value)}
                    placeholder="Optional instructions for students..."
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Open Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                </div>

                <button
                  type="submit"
                  disabled={creatingHw}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl transition"
                >
                  {creatingHw ? 'Opening...' : 'Open Timed Homework'}
                </button>
              </form>
            </div>

            {/* Teacher 24-Hour Advance Time-Change Request Section */}
            {isAssignedTeacher && (
              <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Request Class Time Change
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Must be submitted at least <strong>24 hours before</strong> the next scheduled class. Admin will accept or deny your request.
                  </p>
                </div>

                <form onSubmit={handleSubmitTimeChangeRequest} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Next Scheduled Class Date & Time
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={nextClassDateTime}
                      onChange={(e) => setNextClassDateTime(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Proposed New Schedule
                    </label>
                    <input
                      type="text"
                      required
                      value={requestedSchedule}
                      onChange={(e) => setRequestedSchedule(e.target.value)}
                      placeholder="e.g., Mondays & Wednesdays • 8:00 PM - 9:30 PM"
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Reason (Optional)
                    </label>
                    <input
                      type="text"
                      value={timeChangeReason}
                      onChange={(e) => setTimeChangeReason(e.target.value)}
                      placeholder="e.g., Moving session 1 hour later starting next week"
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <button
                      type="submit"
                      disabled={submittingTimeReq}
                      className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold px-5 py-2.5 rounded-xl transition"
                    >
                      {submittingTimeReq ? 'Submitting Request...' : 'Submit Time Change Request'}
                    </button>
                  </div>
                </form>

                {timeRequests.length > 0 && (
                  <div className="border-t border-slate-100 pt-4 space-y-2">
                    <h3 className="text-sm font-semibold text-slate-700">Your Previous Requests</h3>
                    {timeRequests.map((r) => (
                      <div
                        key={r.id}
                        className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{r.requested_schedule}</span>
                          {r.admin_note && (
                            <span className="text-red-700 ml-2">— Admin note: {r.admin_note}</span>
                          )}
                        </div>
                        <span
                          className={`font-bold uppercase px-2 py-0.5 rounded-full ${
                            r.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : r.status === 'denied'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  )
}