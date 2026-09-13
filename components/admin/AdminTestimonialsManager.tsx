'use client'

import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Check,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Star,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import {
  TESTIMONIAL_LEVEL_SUGGESTIONS,
  formatTestimonialRole,
  formatTestimonialStatus,
  type AdminTestimonial,
  type TestimonialStatus,
} from '@/lib/testimonials'

type Props = {
  initialRows: AdminTestimonial[]
}

type FormState = {
  name: string
  text: string
  level: string
  organization: string
  specialty: string
  photoUrl: string | null
  rating: string
  visible: boolean
  anonymous: boolean
}

type TabId = TestimonialStatus | 'all'

const emptyForm = (): FormState => ({
  name: '',
  text: '',
  level: '',
  organization: '',
  specialty: '',
  photoUrl: null,
  rating: '',
  visible: true,
  anonymous: false,
})

function formFromRow(row: AdminTestimonial): FormState {
  return {
    name: row.name,
    text: row.text,
    level: row.level,
    organization: row.organization,
    specialty: row.specialty ?? '',
    photoUrl: row.photoUrl,
    rating: row.rating != null ? String(row.rating) : '',
    visible: row.visible,
    anonymous: row.anonymous,
  }
}

function statusBadgeClass(status: TestimonialStatus): string {
  if (status === 'pending') {
    return 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
  }
  if (status === 'rejected') {
    return 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200'
  }
  return 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
}

function submitterLabel(row: AdminTestimonial): string {
  if (!row.submitter) return 'Created by admin'
  const handle = row.submitter.username ? `@${row.submitter.username}` : row.submitter.name || 'user'
  const name = row.submitter.name?.trim()
  const email = row.submitter.email
  if (name && name !== handle) return `Submitted by ${name} (${handle} · ${email})`
  return `Submitted by ${handle} · ${email}`
}

const MAX_PHOTO_BYTES = 350_000

async function fileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WebP).')
  }
  if (file.size > MAX_PHOTO_BYTES) {
    throw new Error('Photo must be under 350 KB. Try a smaller image.')
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Could not read image.'))
    }
    reader.onerror = () => reject(new Error('Could not read image.'))
    reader.readAsDataURL(file)
  })
}

export default function AdminTestimonialsManager({ initialRows }: Props) {
  const [rows, setRows] = useState(initialRows)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<TabId>(() =>
    initialRows.some((r) => r.status === 'pending') ? 'pending' : 'approved'
  )

  const sorted = useMemo(
    () => [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [rows]
  )

  const counts = useMemo(() => {
    return {
      pending: rows.filter((r) => r.status === 'pending').length,
      approved: rows.filter((r) => r.status === 'approved').length,
      rejected: rows.filter((r) => r.status === 'rejected').length,
      all: rows.length,
      visible: rows.filter((r) => r.visible && r.status === 'approved').length,
    }
  }, [rows])

  const displayed = useMemo(() => {
    const list = tab === 'all' ? sorted : sorted.filter((r) => r.status === tab)
    if (tab === 'pending' || tab === 'rejected') {
      return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    }
    return list
  }, [sorted, tab])

  const editingRow = editingId ? rows.find((r) => r.id === editingId) : undefined
  const editingIsPending = editingRow?.status === 'pending'

  function openCreate() {
    setEditingId(null)
    setForm(emptyForm())
    setShowForm(true)
    setError(null)
    setMessage(null)
  }

  function openEdit(row: AdminTestimonial) {
    setEditingId(row.id)
    setForm(formFromRow(row))
    setShowForm(true)
    setError(null)
    setMessage(null)
  }

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    setForm(emptyForm())
  }

  function payloadFromForm() {
    const ratingNum = form.rating.trim() === '' ? null : Number(form.rating)
    return {
      name: form.name.trim(),
      text: form.text.trim(),
      level: form.level,
      organization: form.organization.trim(),
      specialty: form.specialty.trim() || null,
      photoUrl: form.photoUrl,
      rating: ratingNum != null && !Number.isNaN(ratingNum) ? ratingNum : null,
      visible: form.visible,
      anonymous: form.anonymous,
    }
  }

  async function handleSubmit(e: React.FormEvent, options?: { approve?: boolean }) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      const body = {
        ...payloadFromForm(),
        ...(options?.approve ? { status: 'approved' as const, visible: true } : {}),
      }
      if (editingId) {
        const res = await fetch(`/api/admin/testimonials/${editingId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setError(typeof data.error === 'string' ? data.error : 'Could not update.')
          return
        }
        setRows((prev) => prev.map((r) => (r.id === editingId ? data.row : r)))
        setMessage(options?.approve ? 'Testimonial approved and published.' : 'Testimonial updated.')
      } else {
        const res = await fetch('/api/admin/testimonials', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setError(typeof data.error === 'string' ? data.error : 'Could not create.')
          return
        }
        setRows((prev) => [...prev, data.row])
        setMessage('Testimonial added.')
      }
      closeForm()
    } catch {
      setError('Something went wrong. Try again.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this testimonial? This cannot be undone.')) return
    setError(null)
    setMessage(null)
    const res = await fetch(`/api/admin/testimonials/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(typeof data.error === 'string' ? data.error : 'Could not delete.')
      return
    }
    setRows((prev) => prev.filter((r) => r.id !== id))
    if (editingId === id) closeForm()
    setMessage('Testimonial deleted.')
  }

  async function toggleVisible(row: AdminTestimonial) {
    if (row.status !== 'approved') {
      setError('Only approved testimonials can be shown on the homepage. Approve it first.')
      return
    }
    setError(null)
    const res = await fetch(`/api/admin/testimonials/${row.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visible: !row.visible }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(typeof data.error === 'string' ? data.error : 'Could not update visibility.')
      return
    }
    setRows((prev) => prev.map((r) => (r.id === row.id ? data.row : r)))
  }

  async function toggleAnonymous(row: AdminTestimonial) {
    setError(null)
    const res = await fetch(`/api/admin/testimonials/${row.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ anonymous: !row.anonymous }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(typeof data.error === 'string' ? data.error : 'Could not update anonymous setting.')
      return
    }
    setRows((prev) => prev.map((r) => (r.id === row.id ? data.row : r)))
  }

  async function setStatus(row: AdminTestimonial, status: 'approved' | 'rejected') {
    if (status === 'rejected' && !window.confirm('Reject this testimonial? It will not appear on the homepage.')) {
      return
    }
    setError(null)
    setMessage(null)
    const res = await fetch(`/api/admin/testimonials/${row.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, visible: status === 'approved' }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(typeof data.error === 'string' ? data.error : 'Could not update status.')
      return
    }
    setRows((prev) => prev.map((r) => (r.id === row.id ? data.row : r)))
    setMessage(status === 'approved' ? 'Testimonial approved.' : 'Testimonial rejected.')
  }

  async function move(id: string, direction: -1 | 1) {
    const ordered = sorted.map((r) => r.id)
    const idx = ordered.indexOf(id)
    const target = idx + direction
    if (idx < 0 || target < 0 || target >= ordered.length) return

    const next = [...ordered]
    ;[next[idx], next[target]] = [next[target], next[idx]]

    setRows((prev) =>
      prev.map((r) => {
        const sortOrder = next.indexOf(r.id)
        return sortOrder >= 0 ? { ...r, sortOrder } : r
      })
    )

    const res = await fetch('/api/admin/testimonials/reorder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderedIds: next }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(typeof data.error === 'string' ? data.error : 'Could not reorder.')
      return
    }
    if (Array.isArray(data.rows)) setRows(data.rows)
  }

  async function onPhotoChange(file: File | null) {
    if (!file) {
      setForm((f) => ({ ...f, photoUrl: null }))
      return
    }
    try {
      const dataUrl = await fileToDataUrl(file)
      setForm((f) => ({ ...f, photoUrl: dataUrl }))
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read photo.')
    }
  }

  const tabs: { id: TabId; label: string; count: number }[] = [
    { id: 'pending', label: 'Pending approval', count: counts.pending },
    { id: 'approved', label: 'Approved', count: counts.approved },
    { id: 'rejected', label: 'Rejected', count: counts.rejected },
    { id: 'all', label: 'All', count: counts.all },
  ]

  const emptyCopy =
    tab === 'pending'
      ? 'No testimonials waiting for review.'
      : tab === 'approved'
        ? 'No approved testimonials yet.'
        : tab === 'rejected'
          ? 'No rejected testimonials.'
          : 'No testimonials yet. Add one to show it on the homepage.'

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <p className="text-sm text-slate-600 dark:text-[#94a3b8]">
            {counts.pending} pending · {counts.visible} live on homepage · {counts.all} total
          </p>
        </div>
        <button type="button" onClick={openCreate} className="medcess-btn-primary !px-4 !py-2.5 text-sm gap-2">
          <Plus className="h-4 w-4" />
          Add testimonial
        </button>
      </div>

      <div className="flex flex-wrap gap-2 mb-6" role="tablist" aria-label="Testimonial status">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`btn-press rounded-xl px-3 py-2 text-sm font-medium border ${
              tab === item.id
                ? 'border-primary-300 bg-primary-50 text-primary-800 dark:border-primary-500/50 dark:bg-primary-950/40 dark:text-primary-200'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-medcess-dark-border dark:text-[#94a3b8] dark:hover:bg-medcess-dark-muted'
            }`}
          >
            {item.label}
            <span className="ml-1.5 tabular-nums text-xs opacity-80">{item.count}</span>
          </button>
        ))}
      </div>

      {message ? (
        <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </p>
      ) : null}

      {showForm ? (
        <div className="medcess-card p-5 sm:p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-medcess-navy dark:text-[#F8FAFC]">
              {editingId ? 'Edit testimonial' : 'New testimonial'}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-medcess-dark-muted"
              aria-label="Close form"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {editingRow?.submitter ? (
            <p className="text-sm text-slate-600 dark:text-[#94a3b8] mb-4">{submitterLabel(editingRow)}</p>
          ) : null}
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">Name *</span>
                <input
                  className="medcess-input mt-1"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  required
                  maxLength={120}
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">Level *</span>
                <input
                  className="medcess-input mt-1"
                  list="testimonial-level-suggestions"
                  value={form.level}
                  onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))}
                  required
                  maxLength={120}
                  placeholder="e.g. Second-year medical student"
                />
                <datalist id="testimonial-level-suggestions">
                  {TESTIMONIAL_LEVEL_SUGGESTIONS.map((level) => (
                    <option key={level} value={level} />
                  ))}
                </datalist>
              </label>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">
                  School / organization
                </span>
                <input
                  className="medcess-input mt-1"
                  value={form.organization}
                  onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))}
                  maxLength={200}
                  placeholder="e.g. Rutgers New Jersey Medical School"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">
                  Specialty / area of study
                </span>
                <input
                  className="medcess-input mt-1"
                  value={form.specialty}
                  onChange={(e) => setForm((f) => ({ ...f, specialty: e.target.value }))}
                  maxLength={160}
                  placeholder="Optional"
                />
              </label>
            </div>
            <label className="block text-sm">
              <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">Testimonial text *</span>
              <textarea
                className="medcess-input mt-1 min-h-[120px] resize-y"
                value={form.text}
                onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
                required
                maxLength={4000}
              />
            </label>
            <div className="grid sm:grid-cols-2 gap-4 items-start">
              <label className="block text-sm">
                <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">Star rating</span>
                <select
                  className="medcess-input mt-1"
                  value={form.rating}
                  onChange={(e) => setForm((f) => ({ ...f, rating: e.target.value }))}
                >
                  <option value="">None</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} star{n === 1 ? '' : 's'}
                    </option>
                  ))}
                </select>
              </label>
              <div className="text-sm">
                <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">Profile photo</span>
                <div className="mt-1 flex items-center gap-3">
                  {form.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.photoUrl}
                      alt=""
                      className="h-12 w-12 rounded-full object-cover border border-slate-200"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-full bg-slate-100 dark:bg-medcess-dark-muted border border-slate-200 dark:border-medcess-dark-border" />
                  )}
                  <div className="flex flex-col gap-1">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={(e) => onPhotoChange(e.target.files?.[0] ?? null)}
                      className="text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-700"
                    />
                    {form.photoUrl ? (
                      <button
                        type="button"
                        className="text-xs text-red-600 hover:underline text-left"
                        onClick={() => setForm((f) => ({ ...f, photoUrl: null }))}
                      >
                        Remove photo
                      </button>
                    ) : null}
                  </div>
                </div>
                <p className="text-xs text-slate-500 mt-1">Optional. Max 350 KB.</p>
              </div>
            </div>
            <label className="inline-flex items-start gap-2 text-sm font-medium text-slate-700 dark:text-[#CBD5E1]">
              <input
                type="checkbox"
                checked={form.anonymous}
                onChange={(e) => setForm((f) => ({ ...f, anonymous: e.target.checked }))}
                className="mt-0.5 rounded border-slate-300 text-primary-600 focus:ring-primary-400"
              />
              <span>
                Display as anonymous
                <span className="block font-normal text-xs text-slate-500 dark:text-[#94a3b8] mt-0.5">
                  Homepage shows Anonymous and hides the profile photo. You still see the real name here.
                </span>
              </span>
            </label>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-[#CBD5E1]">
              <input
                type="checkbox"
                checked={form.visible}
                onChange={(e) => setForm((f) => ({ ...f, visible: e.target.checked }))}
                className="rounded border-slate-300 text-primary-600 focus:ring-primary-400"
              />
              Visible on homepage
            </label>
            <p className="text-xs text-slate-500 -mt-2">
              Pending testimonials stay hidden until you approve them, even if this box is checked.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button type="submit" disabled={saving} className="medcess-btn-primary !px-5 !py-2.5 text-sm">
                {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add testimonial'}
              </button>
              {editingIsPending ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={(e) => {
                    const nativeForm = (e.currentTarget as HTMLButtonElement).form
                    if (nativeForm && !nativeForm.reportValidity()) return
                    void handleSubmit(e, { approve: true })
                  }}
                  className="medcess-btn-primary !px-5 !py-2.5 text-sm gap-1.5"
                >
                  <Check className="h-4 w-4" />
                  Save and approve
                </button>
              ) : null}
              <button type="button" onClick={closeForm} className="medcess-btn-secondary !px-5 !py-2.5 text-sm">
                Cancel
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {displayed.length === 0 ? (
        <div className="medcess-card p-10 text-center text-slate-600 dark:text-[#94a3b8]">{emptyCopy}</div>
      ) : (
        <ul className="space-y-3">
          {displayed.map((row) => (
            <li key={row.id} className="medcess-card p-4 sm:p-5">
              <div className="flex flex-col lg:flex-row lg:items-start gap-4">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  {row.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={row.photoUrl}
                      alt=""
                      className="h-11 w-11 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="h-11 w-11 rounded-full bg-gradient-medcess text-white flex items-center justify-center text-xs font-semibold shrink-0">
                      {row.name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((p) => p[0]?.toUpperCase() ?? '')
                        .join('')}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <p className="font-semibold text-medcess-navy dark:text-[#F8FAFC]">{row.name}</p>
                      {row.rating != null ? (
                        <span className="inline-flex items-center gap-0.5 text-xs text-amber-600">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {row.rating}
                        </span>
                      ) : null}
                      <span
                        className={`text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md ${statusBadgeClass(row.status)}`}
                      >
                        {formatTestimonialStatus(row.status)}
                      </span>
                      {row.anonymous ? (
                        <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 dark:bg-medcess-dark-muted dark:text-[#94a3b8]">
                          Anonymous
                        </span>
                      ) : null}
                      {row.status === 'approved' ? (
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md ${
                            row.visible
                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                              : 'bg-slate-100 text-slate-600 dark:bg-medcess-dark-muted dark:text-[#94a3b8]'
                          }`}
                        >
                          {row.visible ? 'Live' : 'Hidden'}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm text-slate-600 dark:text-[#94a3b8] mb-1">
                      {formatTestimonialRole(row.level, row.organization, row.specialty)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#64748b] mb-2">
                      {submitterLabel(row)}
                      {row.anonymous ? ' · homepage shows Anonymous' : ''}
                    </p>
                    <p className="text-sm text-slate-700 dark:text-[#CBD5E1] whitespace-pre-wrap line-clamp-4">
                      {row.text}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {row.status === 'pending' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void setStatus(row, 'approved')}
                        className="btn-press inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-900/50 dark:text-emerald-200 dark:hover:bg-emerald-950/30"
                        title="Approve"
                      >
                        <Check className="h-4 w-4" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void setStatus(row, 'rejected')}
                        className="btn-press inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50 dark:border-amber-900/50 dark:text-amber-200 dark:hover:bg-amber-950/30"
                        title="Reject"
                      >
                        <Ban className="h-4 w-4" />
                        Reject
                      </button>
                    </>
                  ) : null}
                  {row.status === 'rejected' ? (
                    <button
                      type="button"
                      onClick={() => void setStatus(row, 'approved')}
                      className="btn-press inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-900/50 dark:text-emerald-200 dark:hover:bg-emerald-950/30"
                      title="Approve"
                    >
                      <Check className="h-4 w-4" />
                      Approve
                    </button>
                  ) : null}
                  {tab === 'all' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void move(row.id, -1)}
                        disabled={sorted[0]?.id === row.id}
                        className="btn-press p-2 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:border-medcess-dark-border dark:hover:bg-medcess-dark-muted"
                        aria-label="Move up"
                        title="Move up"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void move(row.id, 1)}
                        disabled={sorted[sorted.length - 1]?.id === row.id}
                        className="btn-press p-2 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:border-medcess-dark-border dark:hover:bg-medcess-dark-muted"
                        aria-label="Move down"
                        title="Move down"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </>
                  ) : null}
                  {row.status === 'approved' ? (
                    <button
                      type="button"
                      onClick={() => void toggleVisible(row)}
                      className="btn-press p-2 rounded-lg border border-slate-200 hover:bg-slate-50 dark:border-medcess-dark-border dark:hover:bg-medcess-dark-muted"
                      aria-label={row.visible ? 'Hide on homepage' : 'Show on homepage'}
                      title={row.visible ? 'Hide on homepage' : 'Show on homepage'}
                    >
                      {row.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void toggleAnonymous(row)}
                    className={`btn-press p-2 rounded-lg border hover:bg-slate-50 dark:hover:bg-medcess-dark-muted ${
                      row.anonymous
                        ? 'border-primary-300 text-primary-700 dark:border-primary-500/50 dark:text-primary-300'
                        : 'border-slate-200 dark:border-medcess-dark-border'
                    }`}
                    aria-label={row.anonymous ? 'Show name on homepage' : 'Display as anonymous on homepage'}
                    title={row.anonymous ? 'Show name on homepage' : 'Display as anonymous on homepage'}
                  >
                    <UserRound className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(row)}
                    className="btn-press p-2 rounded-lg border border-slate-200 hover:bg-slate-50 dark:border-medcess-dark-border dark:hover:bg-medcess-dark-muted"
                    aria-label="Edit"
                    title="Edit"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(row.id)}
                    className="btn-press p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900/50 dark:text-red-300 dark:hover:bg-red-950/30"
                    aria-label="Delete"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
