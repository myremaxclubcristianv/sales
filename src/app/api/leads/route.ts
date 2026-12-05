import { createAdminClient } from '@/lib/supabase/admin'
import { checkRateLimit } from '@/lib/utils/rate-limit'
import { notifyNewLeadTelegram, type TelegramSendResult } from '@/lib/telegram/telegram'
import { NextResponse } from 'next/server'

const ALLOWED_LEAD_SOURCES = new Set([
  'website',
  'whatsapp',
  'telegram',
  'instagram',
  'facebook',
  'referral',
  'phone',
  'email',
  'property',
  'campaign',
  'other',
])

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function normalizeLeadSource(rawSource: unknown, fallback: 'website' | 'property'): string {
  if (typeof rawSource !== 'string') return fallback
  const normalized = rawSource.trim().toLowerCase()
  if (!normalized) return fallback
  if (ALLOWED_LEAD_SOURCES.has(normalized)) return normalized
  if (normalized.includes('whatsapp')) return 'whatsapp'
  if (normalized.includes('telegram')) return 'telegram'
  if (normalized.includes('instagram')) return 'instagram'
  if (normalized.includes('facebook')) return 'facebook'
  if (normalized.includes('referral')) return 'referral'
  if (normalized.includes('campaign') || normalized.includes('utm') || normalized.includes('cpc')) {
    return 'campaign'
  }
  return fallback
}

export async function POST(request: Request) {
  try {
    // Rate limit check: max 10 requests per minute per IP
    const clientIp =
      request.headers.get('cf-connecting-ip')?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'anonymous'
    const rateLimit = checkRateLimit(clientIp, { limit: 10, windowMs: 60000 })
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a moment before trying again.' },
        {
          status: 429,
          headers: {
            'Retry-After': Math.ceil((rateLimit.resetTime - Date.now()) / 1000).toString(),
          },
        }
      )
    }

    const body = await request.json()
    const {
      name,
      phone,
      email,
      message,
      property_id,
      request_id,
      honeypot,
      visitor_id,
      session_id,
      traffic_source,
      device_details,
      visitor_history,
      page_journey,
    } = body

    // Basic spam bot protection
    if (honeypot) {
      return NextResponse.json({ success: true }, { status: 200 })
    }

    if (!name || typeof name !== 'string' || !name.trim() || (!phone && !email)) {
      return NextResponse.json(
        { error: 'Name and either phone or email are required' },
        { status: 400 }
      )
    }

    const cleanEmail = typeof email === 'string' && email.trim() ? email.trim() : null
    if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
      return NextResponse.json(
        { error: 'Adresa de email introdusă nu este validă.' },
        { status: 400 }
      )
    }

    const supabase = createAdminClient()
    const sourceVal: 'website' | 'property' = property_id ? 'property' : 'website'
    const normalizedSource = normalizeLeadSource(traffic_source?.source, sourceVal)

    const { data: lead, error } = await supabase
      .from('leads')
      .insert({
        name: name.trim(),
        phone: typeof phone === 'string' && phone.trim() ? phone.trim() : null,
        email: cleanEmail,
        message: typeof message === 'string' && message.trim() ? message.trim() : null,
        property_id: property_id || null,
        request_id: request_id || null,
        source: normalizedSource,
        status: 'NEW',
      })
      .select()
      .single()

    if (error) {
      console.error('Lead creation error:', { code: error.code, message: error.message })
      return NextResponse.json(
        { error: 'A apărut o eroare la trimiterea solicitării. Te rugăm să încerci din nou.' },
        { status: 500 }
      )
    }

    // Correlate lead with visitor_sessions if session_id exists (non-blocking)
    if (session_id) {
      try {
        await supabase
          .from('visitor_sessions')
          .update({ lead_id: lead.id })
          .eq('session_id', session_id)
      } catch {
        // Safe ignore
      }
    }

    // Auto-create broker in-app notification (non-blocking)
    try {
      await supabase.from('notifications').insert({
        type: 'lead',
        title: `New Inbound Lead: ${name.trim()}`,
        message: message ? message.trim().slice(0, 150) : `Inquiry registered for ${property_id ? 'property' : 'general services'}.`,
        related_entity_type: 'lead',
        related_entity_id: lead.id,
        is_read: false,
      })
    } catch {
      // Non-blocking internal notification creation
    }

    // Lookup optional property or request title for richer Telegram context
    let propertyTitle: string | null = null
    let requestTitle: string | null = null

    if (property_id) {
      try {
        const { data: prop } = await supabase
          .from('properties')
          .select('title')
          .eq('id', property_id)
          .single()
        if (prop?.title) propertyTitle = prop.title
      } catch {
        // Ignore lookup error
      }
    }

    if (request_id) {
      try {
        const { data: reqData } = await supabase
          .from('requests')
          .select('title')
          .eq('id', request_id)
          .single()
        if (reqData?.title) requestTitle = reqData.title
      } catch {
        // Ignore lookup error
      }
    }

    // Dispatch Telegram notification and require delivery confirmation
    let telegramResult: TelegramSendResult = {
      success: false,
      error: 'Telegram notification not dispatched',
    }

    try {
      if (visitor_id || session_id || page_journey || traffic_source) {
        const { formatVisitorLeadTelegramMessage } = await import('@/lib/visitor/telegram-formatter')
        const { sendTelegramMessage } = await import('@/lib/telegram/telegram')

        const msg = formatVisitorLeadTelegramMessage({
          leadId: lead.id,
          name: lead.name,
          phone: lead.phone,
          email: lead.email,
          message: lead.message,
          propertyTitle,
          requestTitle,
          source: lead.source,
          visitorId: visitor_id || null,
          sessionId: session_id || null,
          trafficSource: traffic_source || null,
          device: device_details || null,
          visitorHistory: visitor_history || null,
          pageJourney: page_journey || null,
          createdAt: lead.created_at,
        })

        telegramResult = await sendTelegramMessage(msg, {
          parseMode: 'HTML',
          disableWebPagePreview: true,
          timeoutMs: 5000,
        })
      } else {
        telegramResult = await notifyNewLeadTelegram({
          id: lead.id,
          name: lead.name,
          phone: lead.phone,
          email: lead.email,
          message: lead.message,
          source: lead.source,
          property_title: propertyTitle,
          request_title: requestTitle,
          created_at: lead.created_at,
        })
      }
    } catch (telegramErr) {
      const reason = telegramErr instanceof Error ? telegramErr.message : 'Unexpected dispatch error'
      telegramResult = { success: false, error: reason }
    }

    if (!telegramResult.success) {
      console.warn('[Telegram Delivery] Notification failed for inbound lead:', {
        leadId: lead.id,
        skipped: Boolean(telegramResult.skipped),
        reason: telegramResult.error || 'unknown',
      })
      return NextResponse.json(
        {
          error:
            'Solicitarea nu a putut fi confirmată prin notificare. Te rugăm să încerci din nou sau să ne contactezi direct.',
        },
        { status: telegramResult.skipped ? 503 : 502 }
      )
    }

    return NextResponse.json({ success: true, lead, telegramDelivered: true }, { status: 201 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to register inquiry'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

