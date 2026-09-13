import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getAdminEmail } from '@/lib/adminAuth'
import { originFromRequestHeaders } from '@/lib/appOrigin'

export default auth((req) => {
  const { pathname } = req.nextUrl
  const origin = originFromRequestHeaders(req.headers, req.nextUrl.origin)
  const isAuthed = Boolean(req.auth)
  const email = req.auth?.user?.email
  const isAdmin =
    Boolean(req.auth?.user && (req.auth.user as { isAdmin?: boolean }).isAdmin) ||
    (typeof email === 'string' && email.trim().toLowerCase() === getAdminEmail())

  if (pathname.startsWith('/dashboard') && !isAuthed) {
    const login = new URL('/login', origin)
    login.searchParams.set('callbackUrl', pathname)
    return NextResponse.redirect(login)
  }

  if (pathname === '/admin/login' || pathname.startsWith('/admin/login/')) {
    if (isAuthed && isAdmin) {
      return NextResponse.redirect(new URL('/admin', origin))
    }
    return NextResponse.next()
  }

  if (pathname.startsWith('/admin')) {
    if (!isAuthed) {
      const login = new URL('/admin/login', origin)
      login.searchParams.set('callbackUrl', pathname)
      return NextResponse.redirect(login)
    }
    if (!isAdmin) {
      const login = new URL('/admin/login', origin)
      login.searchParams.set('callbackUrl', pathname)
      return NextResponse.redirect(login)
    }
  }

  return NextResponse.next()
})

export const config = {
  matcher: ['/dashboard/:path*', '/admin', '/admin/:path*'],
}
