import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { checkRateLimit } from '@/lib/utils/rate-limit'

const AUTHORIZED_ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || 'cristianvaduva@duck.com'
).toLowerCase().trim()

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key',
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const isAuthorized = Boolean(
    user && user.email && user.email.toLowerCase().trim() === AUTHORIZED_ADMIN_EMAIL
  )

  const isProd = process.env.NODE_ENV === 'production'
  const csp =
    `default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.supabase.co https://tet.ro https://cristianvaduva.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://vitals.vercel-insights.com; frame-src 'self'; manifest-src 'self'; worker-src 'self' blob:;`

  const setSecurityHeaders = (res: NextResponse) => {
    res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    res.headers.set('X-Frame-Options', 'DENY')
    res.headers.set('X-Content-Type-Options', 'nosniff')
    res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.headers.set(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self)'
    )
    res.headers.set('Content-Security-Policy', csp)
    return res
  }

  const pathname = request.nextUrl.pathname
  const method = request.method

  // 0. Rate-limit login submissions against brute-force attempts
  if (pathname === '/login' && method === 'POST') {
    const clientIp =
      request.headers.get('cf-connecting-ip')?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'anonymous'
    const rl = checkRateLimit(`login:${clientIp}`, { limit: 15, windowMs: 60000 })
    if (!rl.allowed) {
      return setSecurityHeaders(
        NextResponse.json({ error: 'Too many login attempts. Please wait a minute.' }, { status: 429 })
      )
    }
  }

  // 1. Protect Admin UI Routes
  if (pathname.startsWith('/admin')) {
    if (!user || !isAuthorized) {
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      return setSecurityHeaders(NextResponse.redirect(url))
    }
  }

  // 2. Explicit Public API Whitelist (strictly limited to inbound leads, analytics and cron reminder check)
  const isPublicApi =
    pathname === '/api/reminders/check' ||
    (pathname === '/api/leads' && method === 'POST') ||
    (pathname === '/api/analytics/track' && method === 'POST')

  // 3. Protect all private API routes (Defense-in-Depth)
  if (pathname.startsWith('/api/') && !isPublicApi) {
    if (!user || !isAuthorized) {
      return setSecurityHeaders(
        NextResponse.json(
          { error: 'Unauthorized: Sesiune de administrator necesară.' },
          { status: 401 }
        )
      )
    }
  }

  return setSecurityHeaders(supabaseResponse)
}

export const middleware = proxy

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
