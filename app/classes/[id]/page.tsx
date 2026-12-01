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

export default function ClassWorkspacePage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const supabase = createClient()
  const classId = params.id

  const [user, setUser] = useState<User | null>(null)
  const [classData, setClassData] = useState<ClassRow | null>(null)
  const [teamsUrl, setTeamsUrl] = useState<string>('')
  const [isEnrolled, setIsEnrolled] = useState(false)
  const [isOwnerTeacher, setIsOwnerTeacher] = useState(false)

  const [assignments, setAssignments] = useState<AssignmentRow[]>([])
  const [submissionsByAssignment, setSubmissionsByAssignment] = useState<
    Record<string, SubmissionRow>
  >({})

  // Teacher edit class state
  const [editTitle, setEditTitle] = useState('')
  const [editSummary, setEditSummary] = useState('')
  const [editRegistrationInfo, setEditRegistrationInfo] = useState('')
  const [editPrice, setEditPrice] = useState('0')
  const [editSchedule, setEditSchedule] = useState('')
  const [editTeamsUrl, setEditTeamsUrl] = useState('')
  const [savingClass, setSavingClass] = useState(false)
  const [togglingLive, setTogglingLive] = useState(false)

  // Teacher new homework assignment state
  const [hwTitle, setHwTitle] = useState('')
  const [hwInstructions, setHwInstructions] = useState('')
  const [durationMinutes, setDurationMinutes] = useState('120')
  const [creatingHw, setCreatingHw] = useState(false)

  // Student file upload state per assignment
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

    const { data: cls, error: clsErr } = await supabase
      .from('classes')
      .select('*')
      .eq('id', classId)
      .single()

    if (clsErr || !cls) {
      setErrorMessage('Class not found.')
      setLoading(false)
      return
    }

    const typedClass = cls as ClassRow
    setClassData(typedClass)

    const owner = typedClass.teacher_id === currentUser.id
    setIsOwnerTeacher(owner)

    const { data: enrollment } = await supabase
      .from('enrollments')
      .select('id')
      .eq('class_id', classId)
      .eq('user_id', currentUser.id)
      .maybeSingle()

    const enrolled = Boolean(enrollment)
    setIsEnrolled(enrolled)

    // Populate teacher edit fields if they own this class
    setEditTitle(typedClass.title)
    setEditSummary(typedClass.summary)
    setEditRegistrationInfo(typedClass.registration_info)
    setEditPrice(String(typedClass.price))
    setEditSchedule(typedClass.schedule)

    if (enrolled || owner) {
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
    }

    setLoading(false)
  }

  useEffect(() => {
    if (classId) {
      loadWorkspace()
    }
  }, [classId])

  async function handleToggleLive() {
    if (!classData || !isOwnerTeacher) return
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
    if (!classData || !isOwnerTeacher) return

    setSavingClass(true)
    setErrorMessage('')
    setStatusMessage('')

    const { error: clsUpdateErr } = await supabase
      .from('classes')
      .update({
        title: editTitle,
        summary: editSummary,
        registration_info: editRegistrationInfo,
        price: Number(editPrice),
        schedule: editSchedule,
      })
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
      setErrorMessage(`Saved class info, but Teams link failed: ${privUpdateErr.message}`)
      return
    }

    setTeamsUrl(editTeamsUrl)
    setClassData({
      ...classData,
      title: editTitle,
      summary: editSummary,
      registration_info: editRegistrationInfo,
      price: Number(editPrice),
      schedule: editSchedule,
    })
    setStatusMessage('Your class changes have been saved.')
  }

  async function handleCreateAssignment(e: React.FormEvent) {
    e.preventDefault()
    if (!classData || !isOwnerTeacher) return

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

    // Enforce 1 file per assignment on the frontend too (database also enforces unique constraint)
    if (submissionsByAssignment[assignment.id]) {
      setErrorMessage('You already uploaded a file. Delete your old file first before uploading a new one.')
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

    // Delete file from private storage bucket
    const { error: storageErr } = await supabase.storage
      .from('homework')
      .remove([sub.file_path])

    if (storageErr) {
      setBusyAssignmentId(null)
      setErrorMessage(`Could not delete file: ${storageErr.message}`)
      return
    }

    // Delete submission row so student can upload 1 replacement file while open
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

  // If a student is NOT registered (and isn't the teacher who owns the class), show summary + register prompt
  if (!isEnrolled && !isOwnerTeacher) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 p-6 md:p-10">
        <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm space-y-5">
          <Link href="/" className="text-sm text-slate-600 hover:text-slate-900">
            ← Back to All Classes
          </Link>
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-2xl font-bold text-slate-900">{classData.title}</h1>
            <span className="text-lg font-bold text-slate-900">${classData.price}</span>
          </div>
          <p className="text-slate-700 leading-relaxed">{classData.summary}</p>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
            {classData.registration_info}
          </div>
          <Link
            href={`/register/${classData.id}`}
            className="block text-center w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl transition"
          >
            Register & Pay to Unlock Schedule, Teams Link & Homework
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
            {isOwnerTeacher ? 'Teacher Owner' : 'Enrolled Student'}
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

            {isOwnerTeacher && (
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
              const nowMs = Date.now()
              const closesMs = new Date(hw.closes_at).getTime()
              const isOpen = nowMs <= closesMs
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
                        isOpen
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-slate-100 text-slate-600'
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

        {/* Teacher-Only Controls (Only shown when logged-in teacher owns this class) */}
        {isOwnerTeacher && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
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

            {/* Edit Own Class Form */}
            <form
              onSubmit={handleSaveClassEdits}
              className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4"
            >
              <h2 className="text-xl font-bold text-slate-900">Edit Your Class Details</h2>
              <p className="text-xs text-slate-500">
                Only you (the creator of this class) can edit these settings.
              </p>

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
                <label className="block text-sm font-medium text-slate-700 mb-1">Schedule</label>
                <input
                  type="text"
                  required
                  value={editSchedule}
                  onChange={(e) => setEditSchedule(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Summary (What to Expect)
                </label>
                <textarea
                  required
                  rows={2}
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Registration Info
                </label>
                <textarea
                  required
                  rows={2}
                  value={editRegistrationInfo}
                  onChange={(e) => setEditRegistrationInfo(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Price ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Teams Link</label>
                  <input
                    type="url"
                    required
                    value={editTeamsUrl}
                    onChange={(e) => setEditTeamsUrl(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingClass}
                className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl transition"
              >
                {savingClass ? 'Saving...' : 'Save Class Changes'}
              </button>
            </form>
          </div>
        )}
      </div>
    </main>
  )
}