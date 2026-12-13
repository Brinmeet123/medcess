'use client'

import { useState } from 'react'

export default function ShareResultsButton({ text }: { text: string }) {
  const [status, setStatus] = useState<'idle' | 'shared' | 'copied' | 'error'>('idle')

  async function share() {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ text })
        setStatus('shared')
        return
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
    try {
      await navigator.clipboard.writeText(text)
      setStatus('copied')
    } catch {
      setStatus('error')
    }
  }

  const label = status === 'copied' ? 'Copied' : status === 'shared' ? 'Shared' : status === 'error' ? 'Could not copy' : 'Copy results'

  return (
    <button type="button" onClick={() => void share()} className="medcess-btn-secondary min-h-11 text-sm">
      {label}
    </button>
  )
}
