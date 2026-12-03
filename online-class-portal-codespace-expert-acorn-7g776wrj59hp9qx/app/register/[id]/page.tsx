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

type ExistingEnrollment = {
  id: string
  payment_status: string
  invoice_file_name: string | null
  rejection_reason: string | null
}

export default function RegisterClassPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const supabase = createClient()
  const classId = params.id

  const [classInfo, setClassInfo] = useState<ClassDetail | null>(null)
  const [seatsRemaining, setSeatsRemaining] = useState<number>(30)
  const [enrollment, setEnrollment] = useState<ExistingEnrollment | null>(null)

  const [invoiceFile, setInvoiceFile] = useState<File | null>(null)
  const [whatsappFallbackUrl, setWhatsappFallbackUrl] = useState<string | null>(null)

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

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

      const { data: existing } = await supabase
        .from('enrollments')
        .select('id, payment_status, invoice_file_name, rejection_reason')
        .eq('class_id', classId)
        .eq('user_id', user.id)
        .maybeSingle()

      if (existing) {
        setEnrollment(existing as ExistingEnrollment)
      }

      setLoading(false)
    }

    if (classId) {
      loadRegistrationPage()
    }
  }, [classId])

  async function handleInvoiceSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!classInfo) return

    if (!invoiceFile) {
      setError('Please select your STC Pay receipt/invoice file before uploading.')
      return
    }

    setError('')
    setSuccessMsg('')
    setSubmitting(true)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }

    // 1. Upload invoice to private 'invoices' bucket
    const safeName = `${Date.now()}-${invoiceFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const storagePath = `${user.id}/${classId}/${safeName}`

    const { error: uploadErr } = await supabase.storage
      .from('invoices')
      .upload(storagePath, invoiceFile)

    if (uploadErr) {
      setSubmitting(false)
      setError(`Invoice upload failed: ${uploadErr.message}`)
      return
    }

    // 2. If rejected previously, update that row; otherwise insert a new pending enrollment
    const query =
      enrollment?.payment_status === 'rejected'
        ? supabase
            .from('enrollments')
            .update({
              payment_status: 'pending',
              rejection_reason: null,
              invoice_path: storagePath,
              invoice_file_name: invoiceFile.name,
              reviewed_at: null,
            })
            .eq('id', enrollment.id)
        : supabase.from('enrollments').insert({
            user_id: user.id,
            class_id: classId,
            student_email: user.email,
            payment_status: 'pending',
            invoice_path: storagePath,
            invoice_file_name: invoiceFile.name,
          })

    const { data: newEnrollment, error: enrollErr } = await query
      .select('id, payment_status, invoice_file_name, rejection_reason')
      .single()

    if (enrollErr || !newEnrollment) {
      setSubmitting(false)
      setError(enrollErr?.message ?? 'Could not submit registration.')
      return
    }

    // 3. Create in-app website notification for the admin
    await supabase.from('admin_notifications').insert({
      enrollment_id: newEnrollment.id,
      title: `New Payment Receipt: ${classInfo.title}`,
      message: `${user.email} uploaded an STC Pay invoice (${classInfo.price} SAR) and is awaiting confirmation.`,
    })

    // 4. Trigger email & WhatsApp notification endpoint
    const reviewUrl = `${window.location.origin}/admin/payments`
    const notifyRes = await fetch('/api/notify-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentEmail: user.email,
        classTitle: classInfo.title,
        price: classInfo.price,
        reviewUrl,
      }),
    })

    if (notifyRes.ok) {
      const notifyData = await notifyRes.json()
      if (notifyData.whatsappLink) {
        setWhatsappFallbackUrl(notifyData.whatsappLink)
      }
    }

    setEnrollment(newEnrollment as ExistingEnrollment)
    setSubmitting(false)
    setSuccessMsg(
      'Invoice uploaded! Your seat is reserved while the admin verifies your STC Pay payment.'
    )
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
            Loading payment & registration page...
          </div>
        ) : error && !classInfo ? (
          <div className="bg-white border border-red-200 rounded-2xl p-8 shadow-sm text-red-600">
            {error}
          </div>
        ) : classInfo ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
              <div>
                <span className="inline-block text-xs font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-purple-50 text-purple-700">
                  STC Pay Registration
                </span>
                <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mt-2">
                  {classInfo.title}
                </h1>
              </div>

              <div className="text-right">
                <p className="text-xs text-slate-500">Course Fee</p>
                <p className="text-2xl font-bold text-slate-900">{classInfo.price} SAR</p>
              </div>
            </div>

            {/* Course Summary */}
            <div className="space-y-2">
              <p className="text-slate-700 leading-relaxed">{classInfo.summary}</p>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
                {classInfo.registration_info}
              </div>
              <p className="text-xs font-medium text-slate-500">
                Seats Available: {seatsRemaining} / {classInfo.max_seats}
              </p>
            </div>

            {/* Rejection Alert Banner (shown if previous submission was rejected) */}
            {enrollment?.payment_status === 'rejected' && (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-5 space-y-1.5">
                <p className="font-bold text-red-900">Your Previous Application Was Rejected</p>
                <p className="text-sm text-red-800">
                  <strong>Reason:</strong>{' '}
                  {enrollment.rejection_reason || 'Your payment receipt could not be verified.'}
                </p>
                <p className="text-xs text-red-700 pt-1">
                  Please upload a valid STC Pay receipt below to re-apply.
                </p>
              </div>
            )}

            {/* Status if already submitted or paid */}
            {enrollment?.payment_status === 'paid' ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-3">
                <p className="font-semibold text-emerald-900">
                  Payment Confirmed! Your class is unlocked.
                </p>
                <Link
                  href={`/classes/${classInfo.id}`}
                  className="block text-center w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 rounded-xl transition"
                >
                  Open Class Schedule, Teams Link & Homework
                </Link>
              </div>
            ) : enrollment?.payment_status === 'pending' ? (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
                <p className="font-semibold text-amber-900">
                  Awaiting Admin Payment Confirmation
                </p>
                <p className="text-sm text-amber-800">
                  We received your invoice ({enrollment.invoice_file_name}). As soon as the admin
                  confirms your payment, the class schedule, Teams link, and homework portal will unlock.
                </p>
                {whatsappFallbackUrl && (
                  <a
                    href={whatsappFallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-sm bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-4 py-2.5 rounded-xl transition"
                  >
                    Also Send Receipt Alert via WhatsApp →
                  </a>
                )}
              </div>
            ) : seatsRemaining <= 0 && enrollment?.payment_status !== 'rejected' ? (
              <button
                disabled
                className="w-full bg-slate-200 text-slate-500 font-semibold py-3 rounded-xl cursor-not-allowed"
              >
                Class Full (30 / 30 Seats Taken)
              </button>
            ) : (
              /* Step-by-Step STC Pay Barcode + Invoice Upload Form */
              <form onSubmit={handleInvoiceSubmit} className="space-y-6 pt-2">
                <div className="border border-purple-200 bg-purple-50/40 rounded-2xl p-5 flex flex-col sm:flex-row items-center gap-5">
                  <div className="w-40 h-40 bg-white border border-slate-200 rounded-xl flex items-center justify-center overflow-hidden shrink-0 p-2 text-center">
                    <img
                      src="/stc-pay-qr.png"
                      alt="STC Pay QR Barcode"
                      className="w-full h-full object-contain"
                      onError={(e) => {
                        const img = e.currentTarget as HTMLImageElement
                        img.style.display = 'none'
                        const fallback = img.nextElementSibling as HTMLElement | null
                        if (fallback) fallback.style.display = 'block'
                      }}
                    />
                    <span style={{ display: 'none' }} className="text-xs text-slate-500 px-2">
                      Place your QR image at <code className="font-mono">public/stc-pay-qr.png</code>
                    </span>
                  </div>
                  <div className="space-y-2 text-center sm:text-left">
                    <span className="text-xs font-bold uppercase tracking-wider text-purple-700">
                      Step 1: Pay via STC Pay
                    </span>
                    <h2 className="text-lg font-bold text-slate-900">
                      Scan the STC Pay Barcode
                    </h2>
                    <p className="text-sm text-slate-600">
                      Open your STC Pay app, scan the barcode, transfer{' '}
                      <strong className="text-slate-900">{classInfo.price} SAR</strong>, and save a
                      screenshot or PDF of your payment receipt.
                    </p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-2xl p-5 space-y-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
                    Step 2: Upload Payment Invoice
                  </span>
                  <p className="text-sm text-slate-600">
                    Upload your STC Pay receipt (PNG, JPG, or PDF). The admin will be notified
                    immediately to verify your payment.
                  </p>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    required
                    onChange={(e) => setInvoiceFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-sm text-slate-700 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  />
                </div>

                {error && (
                  <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3.5">
                    {error}
                  </div>
                )}

                {successMsg && (
                  <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
                    {successMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-semibold py-3.5 rounded-xl transition"
                >
                  {submitting
                    ? 'Uploading Invoice & Notifying Admin...'
                    : enrollment?.payment_status === 'rejected'
                    ? 'Re-Upload Invoice & Re-Apply'
                    : 'Upload Invoice & Submit Registration'}
                </button>
              </form>
            )}
          </div>
        ) : null}
      </div>
    </main>
  )
}