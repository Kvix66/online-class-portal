import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { studentEmail, classTitle, price, reviewUrl } = body

    const adminEmail = process.env.ADMIN_EMAIL
    const resendKey = process.env.RESEND_API_KEY
    const adminPhone = process.env.ADMIN_WHATSAPP_NUMBER
    const callMeBotKey = process.env.CALLMEBOT_API_KEY

    const summaryText = `New STC Pay Invoice Uploaded!\nStudent: ${studentEmail}\nClass: ${classTitle} (${price} SAR)\nReview here: ${reviewUrl}`

    // 1. Send Email via Resend (if configured)
    if (adminEmail && resendKey) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Class Portal <onboarding@resend.dev>',
          to: [adminEmail],
          subject: `Payment Verification Needed: ${classTitle} (${studentEmail})`,
          html: `
            <h2>New STC Pay Invoice Uploaded</h2>
            <p><strong>Student:</strong> ${studentEmail}</p>
            <p><strong>Class:</strong> ${classTitle}</p>
            <p><strong>Amount:</strong> ${price} SAR</p>
            <p><a href="${reviewUrl}">Click here to review the invoice and confirm payment</a></p>
          `,
        }),
      })
    }

    // 2. Send Automated WhatsApp Message via CallMeBot (if configured)
    if (adminPhone && callMeBotKey) {
      const encodedText = encodeURIComponent(summaryText)
      await fetch(
        `https://api.callmebot.com/whatsapp.php?phone=${adminPhone}&text=${encodedText}&apikey=${callMeBotKey}`
      )
    }

    // 3. Also return a ready-to-click wa.me link as a zero-setup fallback
    const whatsappLink = adminPhone
      ? `https://wa.me/${adminPhone}?text=${encodeURIComponent(summaryText)}`
      : null

    return NextResponse.json({ ok: true, whatsappLink })
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: 'Notification dispatch failed' },
      { status: 500 }
    )
  }
}