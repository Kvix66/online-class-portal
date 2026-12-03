import type { SupabaseClient, User } from '@supabase/supabase-js'
import { isRecommendedForYear } from '@/lib/registration'

export type ClassItem = {
  id: string
  teacher_id?: string | null
  title: string
  summary: string
  registration_info: string
  price: number
  max_seats: number
  schedule: string
  is_live: boolean
}

export type SeatCountRow = {
  class_id: string
  seats_remaining: number
}

export type AdminNotification = {
  id: string
  title: string
  message: string
  created_at: string
}

export type CardActionState =
  | { kind: 'teacher_workspace'; href: string; label: string }
  | { kind: 'paid'; href: string; label: string }
  | { kind: 'pending'; href: string; label: string }
  | { kind: 'rejected'; href: string; label: string }
  | { kind: 'full'; label: string }
  | { kind: 'register'; href: string; label: string }

export type EnrichedClassCard = {
  classItem: ClassItem
  seatsLeft: number
  isFull: boolean
  paymentStatus: string | undefined
  isRecommended: boolean
  badgeText: string
  badgeTone: 'paid' | 'pending' | 'teacher' | 'default'
  action: CardActionState
}

export type HomeCatalogPayload = {
  user: User | null
  userRole: string
  interestedYear: string | null
  cards: EnrichedClassCard[]
  unreadNotifications: AdminNotification[]
}

export function buildClassCardViewModel(params: {
  cls: ClassItem
  user: User | null
  userRole: string
  interestedYear: string | null
  seatsLeft: number
  paymentStatus: string | undefined
}): EnrichedClassCard {
  const { cls, user, userRole, interestedYear, seatsLeft, paymentStatus } = params

  const isAssignedTeacher = Boolean(user && cls.teacher_id === user.id)
  const isPaid = paymentStatus === 'paid'
  const isPending = paymentStatus === 'pending'
  const isRejected = paymentStatus === 'rejected'
  const isFull = seatsLeft <= 0
  const isRecommended =
    userRole === 'student' && isRecommendedForYear(cls, interestedYear)

  let badgeText = `${seatsLeft} / ${cls.max_seats} seats left`
  let badgeTone: EnrichedClassCard['badgeTone'] = 'default'

  if (isAssignedTeacher) {
    badgeText = 'Assigned Teacher'
    badgeTone = 'teacher'
  } else if (isPaid) {
    badgeText = 'Registered'
    badgeTone = 'paid'
  } else if (isPending) {
    badgeText = 'Pending Approval'
    badgeTone = 'pending'
  } else if (isFull) {
    badgeText = `Full (0/${cls.max_seats})`
  }

  let action: CardActionState
  if (isAssignedTeacher || userRole === 'admin') {
    action = {
      kind: 'teacher_workspace',
      href: `/classes/${cls.id}`,
      label: isAssignedTeacher ? 'Open Teacher Workspace' : 'Open Class Workspace',
    }
  } else if (isPaid) {
    action = {
      kind: 'paid',
      href: `/classes/${cls.id}`,
      label: 'Open Class & Homework',
    }
  } else if (isPending) {
    action = {
      kind: 'pending',
      href: `/register/${cls.id}`,
      label: 'Awaiting Payment Approval',
    }
  } else if (isRejected) {
    action = {
      kind: 'rejected',
      href: `/register/${cls.id}`,
      label: 'Payment Rejected — Re-Apply',
    }
  } else if (isFull) {
    action = {
      kind: 'full',
      label: 'Class Full',
    }
  } else {
    action = {
      kind: 'register',
      href: user ? `/register/${cls.id}` : '/login',
      label: user ? 'Register & Pay' : 'Log In to Register',
    }
  }

  return {
    classItem: cls,
    seatsLeft,
    isFull,
    paymentStatus,
    isRecommended,
    badgeText,
    badgeTone,
    action,
  }
}

export async function fetchHomeCatalogData(
  supabase: SupabaseClient
): Promise<{ data?: HomeCatalogPayload; error?: string }> {
  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser()

  const { data: classRows, error: classError } = await supabase
    .from('classes')
    .select('*')
    .order('created_at', { ascending: true })

  if (classError) {
    return { error: `Could not load classes: ${classError.message}` }
  }

  const { data: seatRows } = await supabase
    .from('class_seat_counts')
    .select('class_id, seats_remaining')

  const sMap: Record<string, number> = {}
  ;(seatRows as SeatCountRow[] | null)?.forEach((row) => {
    sMap[row.class_id] = row.seats_remaining
  })

  let role = 'student'
  let interestedYear: string | null = null
  const statusMap: Record<string, string> = {}
  let unreadNotifications: AdminNotification[] = []

  if (currentUser) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, interested_year')
      .eq('id', currentUser.id)
      .maybeSingle()

    role = (profile?.role ?? 'student').trim().toLowerCase()
    interestedYear = profile?.interested_year ?? null

    const { data: enrollmentRows } = await supabase
      .from('enrollments')
      .select('class_id, payment_status')
      .eq('user_id', currentUser.id)

    ;(enrollmentRows ?? []).forEach((e) => {
      statusMap[e.class_id] = e.payment_status
    })

    if (role === 'admin') {
      const { data: notifs } = await supabase
        .from('admin_notifications')
        .select('id, title, message, created_at')
        .eq('is_read', false)
        .order('created_at', { ascending: false })

      unreadNotifications = (notifs as AdminNotification[] | null) ?? []
    }
  }

  const rawClasses = (classRows as ClassItem[] | null) ?? []
  const cards = rawClasses.map((cls) =>
    buildClassCardViewModel({
      cls,
      user: currentUser,
      userRole: role,
      interestedYear,
      seatsLeft: sMap[cls.id] ?? cls.max_seats,
      paymentStatus: statusMap[cls.id],
    })
  )

  return {
    data: {
      user: currentUser,
      userRole: role,
      interestedYear,
      cards,
      unreadNotifications,
    },
  }
}