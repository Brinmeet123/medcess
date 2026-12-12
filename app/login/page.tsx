import { Suspense } from 'react'
import Link from 'next/link'
import AuthForm from '@/components/AuthForm'
import MedcessLogo from '@/components/MedcessLogo'
import { TAGLINE_SHORT } from '@/lib/branding'

export default function LoginPage() {
  return (
    <div className="min-h-[calc(100vh-12rem)] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <MedcessLogo size="lg" variant="full" href="/" glow />
          </div>
          <h1 className="medcess-display text-3xl text-primary-900 dark:text-white">Welcome back</h1>
          <p className="text-slate-600 mt-2 max-w-md mx-auto">{TAGLINE_SHORT}</p>
          <p className="text-sm text-slate-500 mt-2">Sign in to save progress, scores, and vocabulary across devices.</p>
          <p className="text-sm text-slate-500 mt-2">After you sign in, you&apos;ll land where you can pick up cases or open your dashboard.</p>
        </div>

        <div className="medcess-card shadow-xl p-8 md:p-10">
          <Suspense fallback={<div className="text-center text-slate-500">Loading…</div>}>
            <AuthForm />
          </Suspense>
        </div>

        <p className="text-center text-sm text-slate-500 mt-8">
          <Link href="/" className="text-primary-600 hover:text-primary-700 font-medium">
            Home
          </Link>
        </p>
      </div>
    </div>
  )
}
