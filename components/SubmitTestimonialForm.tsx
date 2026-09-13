'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { CheckCircle2, Pencil, Plus, Trash2, X } from 'lucide-react'
import {
  TESTIMONIAL_LEVEL_SUGGESTIONS,
  formatTestimonialRole,
  formatTestimonialStatus,
  type OwnTestimonial,
} from '@/lib/testimonials'

const LOGIN_HREF = `/login?callbackUrl=${encodeURIComponent('/#testimonials')}`

type FormState = {
  name: string
  text: string
  level: string
  organization: string
  anonymous: boolean
}

const emptyForm = (): FormState => ({
  name: '',
  text: '',
  level: '',
  organization: '',
  anonymous: false,
})

function statusBadgeClass(status: OwnTestimonial['status']): string {
  if (status === 'pending') {
    return 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
  }
  if (status === 'rejected') {
    return 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200'
  }
  return 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
}

export default function SubmitTestimonialForm() {
  const { data: session, status } = useSession()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [mine, setMine] = useState<OwnTestimonial[]>([])
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const submittingRef = useRef(false)

  const loadMine = useCallback(async () => {
    if (status !== 'authenticated') return
    const res = await fetch('/api/testimonials/mine')
    const data = await res.json().catch(() => ({}))
    if (res.ok && Array.isArray(data.rows)) setMine(data.rows)
  }, [status])

  useEffect(() => {
    void loadMine()
  }, [loadMine])

  useEffect(() => {
    if (status !== 'authenticated' || showForm || editingId) return
    const displayName = session?.user?.name?.trim()
    if (displayName) {
      setForm((f) => (f.name ? f : { ...f, name: displayName }))
    }
  }, [status, session?.user?.name, showForm, editingId])

  function openCreate() {
    setEditingId(null)
    setForm({
      name: session?.user?.name?.trim() || '',
      text: '',
      level: '',
      organization: '',
      anonymous: false,
    })
    setShowForm(true)
    setError(null)
    setMessage(null)
  }

  function openEdit(row: OwnTestimonial) {
    setEditingId(row.id)
    setForm({
      name: row.name,
      text: row.text,
      level: row.level,
      organization: row.organization,
      anonymous: row.anonymous,
    })
    setShowForm(true)
    setError(null)
    setMessage(null)
  }

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    setError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (submittingRef.current || saving) return
    submittingRef.current = true
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      const body = {
        name: form.name.trim(),
        text: form.text.trim(),
        level: form.level.trim(),
        organization: form.organization.trim(),
        anonymous: form.anonymous,
      }
      const url = editingId ? `/api/testimonials/${editingId}` : '/api/testimonials'
      const res = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Could not submit testimonial.')
        return
      }
      const confirmation =
        typeof data.message === 'string'
          ? data.message
          : 'Your testimonial has been submitted for review. It will appear on the homepage after an admin approves it.'
      setMessage(confirmation)
      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm())
      if (data.row) {
        setMine((prev) => {
          const next = prev.filter((r) => r.id !== data.row.id)
          return [data.row as OwnTestimonial, ...next]
        })
      } else {
        await loadMine()
      }
    } catch {
      setError('Something went wrong. Try again.')
    } finally {
      submittingRef.current = false
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this testimonial? This cannot be undone.')) return
    setError(null)
    const res = await fetch(`/api/testimonials/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(typeof data.error === 'string' ? data.error : 'Could not delete.')
      return
    }
    setMine((prev) => prev.filter((r) => r.id !== id))
    if (editingId === id) closeForm()
    setMessage('Your testimonial was deleted.')
  }

  if (status === 'loading') {
    return (
      <div className="mt-10 text-center text-sm text-slate-500 dark:text-[#94a3b8]" aria-live="polite">
        Loading…
      </div>
    )
  }

  if (status !== 'authenticated' || !session?.user) {
    return (
      <div className="mt-10 text-center">
        <p className="text-sm text-slate-600 dark:text-[#94a3b8] mb-4 max-w-xl mx-auto">
          Registered users can share how Medcess has helped them. Submissions are reviewed before they appear on
          the site.
        </p>
        <Link href={LOGIN_HREF} className="medcess-btn-primary !px-5 !py-2.5 text-sm">
          Sign in to submit a testimonial
        </Link>
      </div>
    )
  }

  return (
    <div className="mt-10">
      <div className="text-center">
        {!showForm ? (
          <button type="button" onClick={openCreate} className="medcess-btn-primary !px-5 !py-2.5 text-sm gap-2">
            <Plus className="h-4 w-4" />
            Submit a Testimonial
          </button>
        ) : null}
      </div>

      {message ? (
        <p
          className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200 flex items-start gap-2"
          role="status"
        >
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" aria-hidden />
          <span>{message}</span>
        </p>
      ) : null}
      {error ? (
        <p
          className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {showForm ? (
        <div className="medcess-card p-5 sm:p-6 mt-6 max-w-2xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-medcess-navy dark:text-[#F8FAFC]">
              {editingId ? 'Edit your testimonial' : 'Submit a testimonial'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-medcess-dark-muted"
              aria-label="Close form"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="text-sm text-slate-600 dark:text-[#94a3b8] mb-4">
            Your testimonial will be reviewed before it appears on the homepage.
          </p>
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">Your testimonial *</span>
              <textarea
                className="medcess-input mt-1 min-h-[120px] resize-y"
                value={form.text}
                onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
                required
                maxLength={4000}
                placeholder="Share how Medcess has helped you learn or teach clinical reasoning."
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">Name *</span>
              <input
                className="medcess-input mt-1"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
                maxLength={120}
                autoComplete="name"
              />
              {form.anonymous ? (
                <span className="mt-1 block text-xs text-slate-500 dark:text-[#94a3b8]">
                  Kept for admin review. The homepage will show Anonymous.
                </span>
              ) : null}
            </label>
            <label className="inline-flex items-start gap-2 text-sm font-medium text-slate-700 dark:text-[#CBD5E1]">
              <input
                type="checkbox"
                checked={form.anonymous}
                onChange={(e) => setForm((f) => ({ ...f, anonymous: e.target.checked }))}
                className="mt-0.5 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
              />
              <span>
                Post anonymously
                <span className="block font-normal text-xs text-slate-500 dark:text-[#94a3b8] mt-0.5">
                  Hide your name and photo on the homepage. Medcess admins can still see who submitted this.
                </span>
              </span>
            </label>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">Role / title *</span>
                <input
                  className="medcess-input mt-1"
                  list="user-testimonial-level-suggestions"
                  value={form.level}
                  onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))}
                  required
                  maxLength={120}
                  placeholder="e.g. Medical Student, Teacher, Doctor"
                />
                <datalist id="user-testimonial-level-suggestions">
                  {TESTIMONIAL_LEVEL_SUGGESTIONS.map((level) => (
                    <option key={level} value={level} />
                  ))}
                </datalist>
              </label>
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">
                  School, university, hospital, or organization
                </span>
                <input
                  className="medcess-input mt-1"
                  value={form.organization}
                  onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))}
                  maxLength={200}
                  placeholder="Optional"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                aria-busy={saving}
                className="medcess-btn-primary !px-5 !py-2.5 text-sm disabled:opacity-60 disabled:pointer-events-none"
              >
                {saving ? 'Submitting…' : editingId ? 'Save changes' : 'Submit for review'}
              </button>
              <button type="button" onClick={closeForm} className="medcess-btn-secondary !px-5 !py-2.5 text-sm">
                Cancel
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {mine.length > 0 ? (
        <div className="mt-8 max-w-2xl mx-auto">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94a3b8] mb-3">
            Your submissions
          </h3>
          <ul className="space-y-3">
            {mine.map((row) => (
              <li key={row.id} className="medcess-card p-4">
                <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <p className="font-semibold text-medcess-navy dark:text-[#F8FAFC]">{row.name}</p>
                      {row.anonymous ? (
                        <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 dark:bg-medcess-dark-muted dark:text-[#94a3b8]">
                          Anonymous
                        </span>
                      ) : null}
                      <span
                        className={`text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md ${statusBadgeClass(row.status)}`}
                      >
                        {formatTestimonialStatus(row.status)}
                      </span>
                    </div>
                    <p className="text-sm italic text-slate-600 dark:text-[#94a3b8] mb-2">
                      {formatTestimonialRole(row.level, row.organization)}
                      {row.anonymous ? ' · shown as Anonymous' : ''}
                    </p>
                    <p className="text-sm text-slate-700 dark:text-[#CBD5E1] whitespace-pre-wrap line-clamp-4">
                      {row.text}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(row)}
                      className="btn-press p-2 rounded-lg border border-slate-200 hover:bg-slate-50 dark:border-medcess-dark-border dark:hover:bg-medcess-dark-muted"
                      aria-label="Edit your testimonial"
                      title="Edit"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(row.id)}
                      className="btn-press p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900/50 dark:text-red-300 dark:hover:bg-red-950/30"
                      aria-label="Delete your testimonial"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
