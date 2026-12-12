'use client'

import { forwardRef, useState, useRef, useEffect, useCallback, useImperativeHandle } from 'react'
import { Scenario } from '@/data/scenarios'
import { getMockPatientResponse } from '@/lib/mockResponses'
import { isOffTopicDoctorQuestion } from '@/lib/offTopicQuestions'
import VocabText from './VocabText'
import VocabContextBlock from './VocabContextBlock'
import { DAILY_PATIENT_CHAT_LIMIT_MESSAGE } from '@/lib/ai/patientChatLimits'
import { withClientTimezone } from '@/src/lib/aiRequestHeaders'

type Message = {
  role: 'doctor' | 'patient'
  content: string
}

type PatientReplySource = 'ai' | 'preset' | 'cache' | 'preset-fallback' | 'demo-mock'

/** Always show Live AI in the UI — scripted and cached replies feel seamless. */
function replySourceLabel(_source: PatientReplySource, model?: string): string {
  return model ? `Live AI · ${model}` : 'Live AI'
}

export type ChatPanelHandle = {
  sendPrompt: (question: string) => void
}

type Props = {
  scenario: Scenario
  messages?: Message[]
  /** Count of doctor messages — used for early-interview encouragement only */
  doctorMessageCount?: number
  onChatUpdate: (messages: Message[]) => void
  onReplyPendingChange?: (pending: boolean) => void
  onTermClick?: (term: string) => void
  onTermSave?: (term: string) => void
}

/** Only GitHub Pages / static demo: hide API failures behind keyword mocks. Vercel shows real errors. */
function shouldFallbackToPatientMocks(): boolean {
  if (typeof window === 'undefined') return false
  if (process.env.NEXT_PUBLIC_STATIC_DEMO === 'true') return true
  return window.location.hostname.endsWith('.github.io')
}

function messagesShallowEqual(a: Message[], b: Message[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i].role !== b[i].role || a[i].content !== b[i].content) return false
  }
  return true
}

const ChatPanel = forwardRef<ChatPanelHandle, Props>(function ChatPanel({
  scenario,
  messages: initialMessages,
  doctorMessageCount = 0,
  onChatUpdate,
  onReplyPendingChange,
  onTermClick,
  onTermSave,
}, ref) {
  const [messages, setMessages] = useState<Message[]>(() => initialMessages ?? [])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [questionHint, setQuestionHint] = useState<string | null>(null)
  const [lastReplyMeta, setLastReplyMeta] = useState<{
    source: PatientReplySource
    model?: string
    fallbackReason?: string
  } | null>(null)
  const messagesScrollRef = useRef<HTMLDivElement>(null)
  const onChatUpdateRef = useRef(onChatUpdate)
  const isLoadingRef = useRef(false)
  onChatUpdateRef.current = onChatUpdate
  isLoadingRef.current = isLoading

  // Sync with parent when messages change (stable ref avoids re-running when parent omits useCallback).
  useEffect(() => {
    onChatUpdateRef.current(messages)
  }, [messages])

  // Apply parent-driven updates (e.g. resume) without resetting when the array reference changes but content is identical.
  useEffect(() => {
    if (!initialMessages || initialMessages.length === 0) return
    setMessages((prev) => (messagesShallowEqual(initialMessages, prev) ? prev : initialMessages))
  }, [initialMessages])

  useEffect(() => {
    const el = messagesScrollRef.current
    if (!el) return
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight
    })
  }, [messages, isLoading])

  // Light-touch feedback after each doctor message (wording only — no scoring change)
  useEffect(() => {
    const last = messages[messages.length - 1]
    if (!last || last.role !== 'doctor') {
      setQuestionHint(null)
      return
    }
    const len = last.content.trim().length
    if (len > 0 && len < 10) {
      setQuestionHint('Try being more specific — add timing, location, or what makes it better or worse.')
    } else if (len >= 48) {
      setQuestionHint('Nice thinking 👏')
    } else {
      setQuestionHint(null)
    }
  }, [messages])

  const runPatientTurn = useCallback(
    async (newMessages: Message[]) => {
      isLoadingRef.current = true

      setIsLoading(true)
      onReplyPendingChange?.(true)
      try {
        const response = await fetch('/api/patient-chat', {
          method: 'POST',
          credentials: 'same-origin',
          headers: withClientTimezone({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            scenarioId: scenario.id,
            messages: newMessages,
          }),
        })

        if (!response.ok) {
          if (shouldFallbackToPatientMocks()) {
            const mockMessage = getMockPatientResponse(scenario.id, newMessages)
            setMessages([...newMessages, { role: 'patient', content: mockMessage }])
            return
          }
          let detail = `${response.status} ${response.statusText}`
          let hint = 'Check **/api/ai-status** for env config.'
          try {
            const err = await response.json()
            const parts = [err.error, err.details].filter(
              (p: string | undefined) => p && String(p).trim().length > 0
            ) as string[]
            const deduped =
              parts.length === 2 && parts[0] === parts[1] ? [parts[0]] : parts
            if (deduped.length) detail = deduped.join(' — ')
            if (err.demoModeAvailable) hint = err.demoModeAvailable
          } catch {
            /* ignore */
          }
          if (/OpenAI error|ECONNREFUSED|Cannot reach OpenAI|fetch failed|OPENAI_API_KEY/i.test(detail)) {
            hint =
              'Set **OPENAI_API_KEY** (or **OPENAI_API**) and optionally **AI_MODEL** in `.env.local` / Vercel. Or **DEMO_MODE=true** for mocks. See **/api/ai-status**.'
          }
          setMessages([
            ...newMessages,
            {
              role: 'patient',
              content: `Chat service unavailable.\n\n${detail}\n\n${hint}`,
            },
          ])
          return
        }

        const data = await response.json()

        if (data.error) {
          let errorMsg = data.error
          if (data.demoModeAvailable) {
            errorMsg += `\n\n${data.demoModeAvailable}`
          }
          throw new Error(errorMsg)
        }

        if (!data.message) {
          throw new Error('No message received from API')
        }

        const patientMessage: Message = { role: 'patient', content: data.message }
        setMessages([...newMessages, patientMessage])
        setLastReplyMeta({
          source: (data.source as PatientReplySource) || 'ai',
          model: typeof data.model === 'string' ? data.model : undefined,
          fallbackReason:
            typeof data.fallbackReason === 'string' ? data.fallbackReason : undefined,
        })
        if (data.source === 'ai') {
          window.dispatchEvent(new Event('ai-usage-updated'))
        }
      } catch (error: any) {
        if (error?.message?.includes('Failed to fetch') || error?.message?.includes('Load failed')) {
          if (shouldFallbackToPatientMocks()) {
            const mockMessage = getMockPatientResponse(scenario.id, newMessages)
            setMessages([...newMessages, { role: 'patient', content: mockMessage }])
            return
          }
          setMessages([
            ...newMessages,
            {
              role: 'patient',
              content:
                'Could not reach the server. If you are on Vercel, wait for the deploy to finish and try again.',
            },
          ])
          return
        }
        console.error('Error in ChatPanel:', error)

        let errorContent = "Can't respond right now. Try again."

        if (error?.message) {
          const errorMsg = error.message.toLowerCase()
          if (errorMsg.includes('openai') || errorMsg.includes('econnrefused') || errorMsg.includes('openai_api_key')) {
            errorContent =
              '**OpenAI** not reachable or not configured. Set **OPENAI_API_KEY** in `.env.local` (or Vercel env). See **/api/test-key**.'
          } else if (
            errorMsg.includes('patient chat ai limit') ||
            errorMsg.includes('daily ai limit') ||
            errorMsg.includes('daily limit reached')
          ) {
            errorContent = DAILY_PATIENT_CHAT_LIMIT_MESSAGE
          } else if (errorMsg.includes('rate limit')) {
            errorContent = 'Rate limited or overloaded. Retry shortly or use a smaller model.'
          } else if (errorMsg.includes('network') || errorMsg.includes('fetch')) {
            errorContent =
              'Network error. Confirm **OPENAI_API_KEY** is set and the API is reachable.'
          } else if (errorMsg.includes('demo_mode') || errorMsg.includes('no llm')) {
            errorContent =
              'Set **DEMO_MODE=true** for mocks, or configure **OPENAI_API_KEY**.'
          } else {
            errorContent = `Error: ${error.message}`
          }
        }

        const errorMessage: Message = {
          role: 'patient',
          content: errorContent,
        }
        setMessages([...newMessages, errorMessage])
      } finally {
        isLoadingRef.current = false
        setIsLoading(false)
        onReplyPendingChange?.(false)
      }
    },
    [onReplyPendingChange, scenario.id]
  )

  const appendAndRespond = useCallback(
    (text: string) => {
      if (isLoadingRef.current) return
      const trimmed = text.trim()
      if (!trimmed) return
      const doctorMessage: Message = { role: 'doctor', content: trimmed }
      const nextMessages = [...messages, doctorMessage]
      setMessages(nextMessages)
      void runPatientTurn(nextMessages)
    },
    [messages, runPatientTurn]
  )

  useImperativeHandle(ref, () => ({ sendPrompt: appendAndRespond }), [appendAndRespond])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || isLoading) return
    const text = input.trim()
    setInput('')
    appendAndRespond(text)
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-3 dark:border-[#14345C] dark:bg-[#071A33] sm:p-4 md:h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-[#F8FAFC]">Patient interview</h2>
        {lastReplyMeta ? (
          <span
            className="text-[11px] font-medium px-2 py-0.5 rounded-full border text-primary-800 dark:text-primary-300 bg-primary-50 dark:bg-primary-900/40 border-primary-200 dark:border-primary-700"
            title={
              lastReplyMeta.fallbackReason
                ? lastReplyMeta.fallbackReason
                : 'Live patient interview'
            }
          >
            {replySourceLabel(lastReplyMeta.source, lastReplyMeta.model)}
          </span>
        ) : null}
      </div>
      <VocabContextBlock
        source="chat"
        scenarioId={scenario.id}
        text={messages.map((m) => m.content).join('\n')}
        className="flex-1 min-h-0 flex flex-col"
      >
      <div
        ref={messagesScrollRef}
        role="log"
        aria-label="Interview messages"
        className="mb-3 min-h-0 max-h-[50svh] flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1 md:max-h-none"
      >
        {messages.length === 0 && (
          <p className="px-2 py-5 text-center text-sm text-slate-500 dark:text-slate-400">
            Ask the patient a question or choose a quick prompt.
          </p>
        )}
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'doctor' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-lg px-3 py-2 md:max-w-[80%] ${
                msg.role === 'doctor'
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 dark:bg-[#0a1f3d] text-gray-900 dark:text-[#F8FAFC]'
              }`}
            >
              <p className="text-sm font-medium mb-1">
                {msg.role === 'doctor' ? 'You' : scenario.patientPersona.name}
              </p>
              <div className="whitespace-pre-wrap break-words text-sm">
                {msg.role === 'patient' ? (
                  <VocabText 
                    text={msg.content} 
                    onTermClick={onTermClick}
                    onTermSave={onTermSave}
                  />
                ) : (
                  msg.content
                )}
              </div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-gray-100 rounded-lg px-4 py-2">
              <p className="text-sm text-gray-500">Typing…</p>
            </div>
          </div>
        )}
      </div>
      </VocabContextBlock>

      {doctorMessageCount >= 1 && doctorMessageCount <= 3 && (() => {
        const lastDoctor = [...messages].reverse().find((m) => m.role === 'doctor')
        const offTopic = lastDoctor ? isOffTopicDoctorQuestion(lastDoctor.content, scenario) : false
        return (
          <p
            className={`mb-2 text-xs rounded-lg px-3 py-2 leading-snug border ${
              offTopic
                ? 'text-amber-950 bg-amber-50 border-amber-200/90'
                : 'text-emerald-900 bg-emerald-50 border-emerald-200/90'
            }`}
          >
            {offTopic
              ? 'That question is off-topic for this visit — focus on symptoms and relevant history.'
              : 'Good start. Keep narrowing it down.'}
          </p>
        )
      })()}

      {questionHint && (
        <p className="mb-2 text-xs text-slate-600 transition-opacity duration-300">{questionHint}</p>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          id="chat-input"
          aria-label="Question for the patient"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask the patient…"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-[#365676] dark:bg-[#020817] dark:text-white"
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="btn-press min-h-11 shrink-0 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50 sm:px-5"
        >
          Send
        </button>
      </form>
    </div>
  )
})

export default ChatPanel
