'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useSession } from 'next-auth/react'
import { Scenario } from '@/data/scenarios'
import type { StoredRubric } from '@/lib/clinicalScale'
import type { PerformanceLevel } from '@/types/debrief'
import { getMockAssessment } from '@/lib/mockResponses'
import DoctorPatientScene from './DoctorPatientScene'
import ChatPanel, { type ChatPanelHandle } from './ChatPanel'
import PhysicalExamPanel from './PhysicalExamPanel'
import TestsPanel from './TestsPanel'
import DiagnosisPanel from './DiagnosisPanel'
import SummaryPanel, { type DebriefXp } from './SummaryPanel'
import SectionNav, {
  ClinicalSection,
  clinicalSectionToStep,
  SECTION_STEP_COUNT,
} from './SectionNav'
import HistoryHelperPanel from './HistoryHelperPanel'
import { getScenarioSectionGuidanceLine } from './ux/ScenarioSectionHeader'
import NextStepGuidance from './ux/NextStepGuidance'
import InstructionModal from './InstructionModal'
import HelpButton from './HelpButton'
import { useInstructionModal } from '@/hooks/useInstructionModal'
import { INSTRUCTION_COPY, type InstructionPageKey } from '@/lib/instructionCopy'
import { isGuestAccessible } from '@/lib/caseAccess'
import { recordGuestScenarioCompletion } from '@/lib/guestScenarioProgress'
import { publishPracticeXp } from '@/lib/practiceXpEvents'

type Message = {
  role: 'doctor' | 'patient'
  content: string
}

type AssessmentResult = {
  overallRating: string
  summary: string
  strengths: string[]
  areasForImprovement: string[]
  diagnosisFeedback: string
  missedKeyHistoryPoints: string[]
  testSelectionFeedback: string
  sectionRatings?: {
    history?: string
    exam?: string
    tests?: string
    diagnosis?: string
    communication?: string
  }
  totalScore?: number
  totalScorePercentage?: number
  maxScore?: number
  scoreBreakdown?: {
    history?: number
    exam?: number
    tests?: number
    diagnosis?: number
    communication?: number
  }
  debriefStructured?: {
    summary: string
    strengths: string[]
    missedOpportunities: string[]
    correctApproach?: string[]
    improvementTip?: string
    diagnosticReasoning: string[]
    nextStepAdvice: string[]
    clinicalPearls: string[]
    vocabToReview: string[]
  }
  rubric100?: {
    historyTaking: number
    clinicalReasoning: number
    diagnosticAccuracy: number
    efficiencyAndQuestionSelection: number
    total: number
  }
  rubric200?: {
    patientInterview: number
    diagnosticTesting: number
    clinicalReasoning: number
    finalDiagnosis: number
    total: number
    performanceLevel: PerformanceLevel
    scoreCapApplied?: number
  }
  source?: string
}

type Props = {
  scenario: Scenario
  savedNotice?: { xpGranted: number; action: 'adopted' | 'kept-account' } | null
}

type ScenarioScoreState = {
  score: number
  level: string
  feedback: string
  rubric: StoredRubric
}

type OrderedTestData = {
  testId: string
  result: string
}

type DifferentialItem = {
  dxId: string
  rank: number
  confidence: 'High' | 'Medium' | 'Low'
  note?: string
}

type PersistedState = {
  viewedExamSections: string[]
  orderedTests: [string, OrderedTestData][]
  differential: DifferentialItem[]
  finalDiagnosisId: string | null
  activeSection: ClinicalSection
  /** 1–5, highest step the learner may open (linear unlock). */
  maxUnlockedStep?: number
}

function inferMaxUnlockedStepFromLegacy(state: {
  activeSection?: ClinicalSection
  viewedExamSections?: string[]
  orderedTests?: [string, OrderedTestData][]
  finalDiagnosisId?: string | null
}): number {
  const active = state.activeSection ?? 'history'
  let m = clinicalSectionToStep(active)
  const viewed = state.viewedExamSections?.length ?? 0
  const tests = state.orderedTests?.length ?? 0
  if (viewed > 0) m = Math.max(m, 2)
  if (tests > 0) m = Math.max(m, 3)
  if (viewed > 0 && tests > 0) m = Math.max(m, 4)
  if (state.finalDiagnosisId != null || active === 'debrief') m = Math.max(m, 5)
  return Math.min(SECTION_STEP_COUNT, Math.max(1, m))
}

function sectionToInstructionPageKey(section: ClinicalSection): InstructionPageKey | null {
  switch (section) {
    case 'history':
      return 'chat'
    case 'exam':
      return 'exam'
    case 'tests':
      return 'tests'
    case 'diagnosis':
      return 'diagnosis'
    default:
      return null
  }
}

export default function ScenarioPlayer({ scenario, savedNotice = null }: Props) {
  const { data: session, status: sessionStatus } = useSession()
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [scenarioScore, setScenarioScore] = useState<ScenarioScoreState | null>(null)
  const [xpSummary, setXpSummary] = useState<DebriefXp | null>(null)
  const [activeSection, setActiveSection] = useState<ClinicalSection>('history')
  const [maxUnlockedStep, setMaxUnlockedStep] = useState(1)
  const [chatMessages, setChatMessages] = useState<Message[]>([])
  const [viewedExamSections, setViewedExamSections] = useState<string[]>([])
  const [orderedTests, setOrderedTests] = useState<Map<string, OrderedTestData>>(new Map())
  const [differential, setDifferential] = useState<DifferentialItem[]>([])
  const [finalDiagnosisId, setFinalDiagnosisId] = useState<string | null>(null)
  const [assessment, setAssessment] = useState<AssessmentResult | null>(null)
  const [isLoadingAssessment, setIsLoadingAssessment] = useState(false)
  const [clickedTerms, setClickedTerms] = useState<string[]>([])
  const [savedTerms, setSavedTerms] = useState<string[]>([])
  const [mobileTab, setMobileTab] = useState<'helper' | 'chat'>('chat')
  const [interviewPending, setInterviewPending] = useState(false)
  const [interviewScrollRequest, setInterviewScrollRequest] = useState(0)
  const sectionStartRef = useRef<HTMLDivElement>(null)
  const interviewRef = useRef<HTMLDivElement>(null)
  const chatRef = useRef<ChatPanelHandle>(null)

  useEffect(() => {
    if (!interviewScrollRequest) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    interviewRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }, [interviewScrollRequest])

  // Start or resume tracked attempt (signed-in users)
  useEffect(() => {
    if (sessionStatus !== 'authenticated' || !session?.user?.id) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/scenario/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scenarioId: scenario.id }),
        })
        if (!res.ok || cancelled) return
        const data = (await res.json()) as {
          attemptId: string
          resume: boolean
          messages: Message[] | null
          state: PersistedState | null
        }
        if (cancelled) return
        setAttemptId(data.attemptId)
        if (data.resume && data.messages && data.messages.length > 0) {
          setChatMessages(data.messages)
          if (data.state && typeof data.state === 'object') {
            const st = data.state
            if (Array.isArray(st.viewedExamSections)) setViewedExamSections(st.viewedExamSections)
            if (Array.isArray(st.orderedTests)) setOrderedTests(new Map(st.orderedTests))
            if (Array.isArray(st.differential)) setDifferential(st.differential)
            if (st.finalDiagnosisId !== undefined) setFinalDiagnosisId(st.finalDiagnosisId)
            if (st.activeSection) setActiveSection(st.activeSection)
            if (
              typeof st.maxUnlockedStep === 'number' &&
              st.maxUnlockedStep >= 1 &&
              st.maxUnlockedStep <= SECTION_STEP_COUNT
            ) {
              setMaxUnlockedStep(st.maxUnlockedStep)
            } else {
              setMaxUnlockedStep(inferMaxUnlockedStepFromLegacy(st))
            }
          }
        }
      } catch (e) {
        console.error('scenario start', e)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [sessionStatus, session?.user?.id, scenario.id])

  const canAccessDiagnosis = viewedExamSections.length > 0 && orderedTests.size > 0
  const accessibleStep = canAccessDiagnosis && maxUnlockedStep === 3 ? 4 : maxUnlockedStep
  const canAccessDebrief = finalDiagnosisId !== null

  useEffect(() => {
    if (canAccessDebrief) {
      setMaxUnlockedStep((m) => Math.max(m, SECTION_STEP_COUNT))
    }
  }, [canAccessDebrief])

  // Persist messages + UI state for resume
  useEffect(() => {
    if (sessionStatus !== 'authenticated' || !attemptId) return
    const t = setTimeout(() => {
      const state: PersistedState = {
        viewedExamSections,
        orderedTests: Array.from(orderedTests.entries()),
        differential,
        finalDiagnosisId,
        activeSection,
        maxUnlockedStep,
      }
      void fetch('/api/scenario/attempt', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attemptId,
          scenarioId: scenario.id,
          messages: chatMessages,
          state,
        }),
      })
    }, 1500)
    return () => clearTimeout(t)
  }, [
    chatMessages,
    viewedExamSections,
    orderedTests,
    differential,
    finalDiagnosisId,
    activeSection,
    maxUnlockedStep,
    attemptId,
    scenario.id,
    sessionStatus,
  ])


  const handleChatUpdate = useCallback((messages: Message[]) => {
    setChatMessages(messages)
  }, [])

  const handleTermClick = (term: string) => {
    if (!clickedTerms.includes(term)) {
      setClickedTerms([...clickedTerms, term])
    }
  }

  const handleTermSave = (term: string) => {
    if (!savedTerms.includes(term)) {
      setSavedTerms([...savedTerms, term])
    }
  }

  const scrollToChat = () => {
    setMobileTab('chat')
    setInterviewScrollRequest((request) => request + 1)
  }

  const handleInsertQuestion = (question: string) => {
    chatRef.current?.sendPrompt(question)
    if (window.matchMedia('(max-width: 767px)').matches) {
      scrollToChat()
    } else {
      setMobileTab('chat')
    }
  }

  const handleExamSectionsViewed = (sectionIds: string[]) => {
    setViewedExamSections(sectionIds)
  }

  const handleTestsOrdered = (tests: Map<string, OrderedTestData>) => {
    setOrderedTests(tests)
  }

  const handleDifferentialUpdate = (differential: DifferentialItem[]) => {
    setDifferential(differential)
  }

  const handleFinalDxUpdate = (finalDxId: string | null) => {
    setFinalDiagnosisId(finalDxId)
  }

  const handleDiagnosisSubmit = async (data: {
    differentialDetailed: Array<{ dxId: string; rank: number; confidence: string; note?: string }>
    finalDxId: string | null
    missingMustNotMiss: string[]
  }) => {
    // State is already updated via onDifferentialUpdate and onFinalDxUpdate
    setIsLoadingAssessment(true)
    showSection('debrief')

    const submittedDifferential = data.differentialDetailed
    const submittedFinalDxId = data.finalDxId
    setFinalDiagnosisId(submittedFinalDxId)

    const completeScoring = async (aid: string | null) => {
      if (sessionStatus !== 'authenticated' || !aid) return
      try {
        const cr = await fetch('/api/scenario/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scenarioId: scenario.id,
            attemptId: aid,
            messages: chatMessages,
            finalDxId: submittedFinalDxId,
            viewedExamSections,
            orderedTests: Array.from(orderedTests.keys()),
            differential: submittedDifferential,
          }),
        })
        if (cr.ok) {
          const scoreJson = (await cr.json()) as {
            error?: string
            score: number
            level: string
            feedback: string
            rubric: StoredRubric
            xp?: DebriefXp
          }
          if (!scoreJson.error && scoreJson.xp) {
            setScenarioScore({
              score: scoreJson.score,
              level: scoreJson.level,
              feedback: scoreJson.feedback,
              rubric: scoreJson.rubric,
            })
            setXpSummary(scoreJson.xp)
            if (session?.user?.id && scoreJson.xp.confirmed && scoreJson.xp.lifetimeXp != null) {
              publishPracticeXp(session.user.id, scoreJson.xp.lifetimeXp)
            }
          }
        }
      } catch (e) {
        console.error('scenario complete scoring', e)
      }
    }

    let effectiveAttemptId = attemptId
    if (sessionStatus === 'authenticated' && !effectiveAttemptId) {
      try {
        const sr = await fetch('/api/scenario/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scenarioId: scenario.id }),
        })
        if (sr.ok) {
          const d = (await sr.json()) as { attemptId: string }
          effectiveAttemptId = d.attemptId
          setAttemptId(d.attemptId)
        }
      } catch (e) {
        console.error('scenario start before complete', e)
      }
    }

    const applyAssessment = (next: AssessmentResult) => {
      setAssessment(next)
      if (
        sessionStatus !== 'authenticated' &&
        isGuestAccessible(scenario.id) &&
        typeof next.totalScore === 'number' &&
        Number.isFinite(next.totalScore)
      ) {
        recordGuestScenarioCompletion(scenario.id, Math.round(next.totalScore), 200)
      }
    }

    const saveGuestCompletion = async () => {
      if (sessionStatus === 'authenticated' || !isGuestAccessible(scenario.id)) return
      try {
        const response = await fetch('/api/scenario/guest-complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scenarioId: scenario.id,
            messages: chatMessages,
            finalDxId: submittedFinalDxId,
            viewedExamSections,
            orderedTests: Array.from(orderedTests.keys()),
            differential: submittedDifferential,
          }),
        })
        if (!response.ok) return
        const saved = (await response.json()) as { xp?: DebriefXp; claimed?: boolean }
        if (!saved.xp || saved.claimed) return
        setXpSummary({
          ...saved.xp,
          saveHref: `/login?callbackUrl=${encodeURIComponent(`/scenarios/${scenario.id}?saved=1`)}`,
        })
      } catch (error) {
        console.error('guest case save', error)
      }
    }

    try {
      const response = await fetch('/api/assess', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioId: scenario.id,
          chat: chatMessages,
          viewedExamSections,
          orderedTests: Array.from(orderedTests.keys()),
          differentialDetailed: submittedDifferential,
          finalDxId: submittedFinalDxId,
          missingMustNotMiss: data.missingMustNotMiss,
          selectedDifferentialIds: submittedDifferential.map((item) => item.dxId),
          finalDiagnosisId: submittedFinalDxId,
        }),
      })

      if (!response.ok) {
        applyAssessment(getMockAssessment() as AssessmentResult)
        await completeScoring(effectiveAttemptId)
        await saveGuestCompletion()
        return
      }

      const result = await response.json()
      
      // Check if result has error
      if (result.error) {
        throw new Error(result.error)
      }
      
      applyAssessment(result)
      await completeScoring(effectiveAttemptId)
      await saveGuestCompletion()
    } catch (error: any) {
      console.error('Error:', error)
      const errorMessage = error?.message || 'Unknown error occurred'
      const isNetworkError = errorMessage.includes('Failed to fetch') || errorMessage.includes('Load failed')
      if (isNetworkError) {
        applyAssessment(getMockAssessment() as AssessmentResult)
        await completeScoring(effectiveAttemptId)
        await saveGuestCompletion()
        return
      }

      setAssessment({
        overallRating: 'Error',
        summary:
          'Assessment failed to load. For local dev: run Ollama or set DEMO_MODE=true.',
        strengths: [],
        areasForImprovement: [errorMessage],
        diagnosisFeedback: '',
        missedKeyHistoryPoints: [],
        testSelectionFeedback: '',
      })
      await completeScoring(effectiveAttemptId)
      await saveGuestCompletion()
    } finally {
      setIsLoadingAssessment(false)
    }
  }

  const doctorTurns = chatMessages.filter((m) => m.role === 'doctor').length

  function showSection(section: ClinicalSection) {
    setActiveSection(section)
    setMaxUnlockedStep((current) => Math.max(current, clinicalSectionToStep(section)))
    requestAnimationFrame(() => {
      sectionStartRef.current?.scrollIntoView({ block: 'start' })
    })
  }

  const handleSectionChange = (section: ClinicalSection) => {
    const step = clinicalSectionToStep(section)
    if (section === activeSection || step > accessibleStep) return
    if (section === 'diagnosis' && !canAccessDiagnosis) return
    if (section === 'debrief' && !canAccessDebrief) return
    showSection(section)
  }

  const instructionPageKey = sectionToInstructionPageKey(activeSection)
  const instructionModal = useInstructionModal(instructionPageKey)

  return (
    <div className="mx-auto max-w-7xl px-3 pb-8 pt-4 sm:px-6 sm:pt-8 lg:px-8">
      <div className="mb-4 sm:mb-6">
        <div className="mb-1 flex min-h-11 items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Active case
          </p>
          {instructionPageKey && <HelpButton onClick={instructionModal.openHelp} />}
        </div>
        <h1 className="medcess-display mb-2 break-words text-2xl text-gray-900 dark:text-[#F8FAFC] sm:text-3xl">{scenario.title}</h1>
        <p className="text-sm leading-relaxed text-slate-700 dark:text-[#CBD5E1] sm:text-base">
          {scenario.description}
        </p>
        {savedNotice && (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-100">
            {savedNotice.action === 'adopted'
              ? `Saved to your account${savedNotice.xpGranted > 0 ? ` · ${savedNotice.xpGranted} XP confirmed` : ''}.`
              : 'Your account already had a completed result for this case, so no extra XP was added.'}
          </p>
        )}
      </div>

      <div className="case-vitals-banner">
        <h3>Vital Signs</h3>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-5 sm:gap-4">
          <div>
            <span className="vitals-label">HR:</span>{' '}
            <span className="vitals-value">{scenario.patientPersona.vitals.heartRate} bpm</span>
          </div>
          <div>
            <span className="vitals-label">BP:</span>{' '}
            <span className="vitals-value">{scenario.patientPersona.vitals.bloodPressure}</span>
          </div>
          <div>
            <span className="vitals-label">RR:</span>{' '}
            <span className="vitals-value">{scenario.patientPersona.vitals.respiratoryRate} /min</span>
          </div>
          <div>
            <span className="vitals-label">SpO₂:</span>{' '}
            <span className="vitals-value">{scenario.patientPersona.vitals.oxygenSat}</span>
          </div>
          <div>
            <span className="vitals-label">T:</span>{' '}
            <span className="vitals-value">{scenario.patientPersona.vitals.temperature}</span>
          </div>
        </div>
      </div>

      {(scenario.patientPersona.medicationList?.length ||
        scenario.patientPersona.baselineFunctionalStatus ||
        scenario.patientPersona.cognitiveBaseline) && (
        <div className="mb-6 bg-slate-50 dark:bg-[#071A33] border border-slate-200 dark:border-[#14345C] rounded-lg p-4 text-sm text-slate-800 dark:text-[#CBD5E1]">
          <h3 className="font-semibold text-slate-900 dark:text-[#F8FAFC] mb-2">Patient context</h3>
          <ul className="space-y-2 list-none">
            {scenario.patientPersona.medicationList &&
              scenario.patientPersona.medicationList.length > 0 && (
                <li>
                  <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">Medications: </span>
                  {scenario.patientPersona.medicationList.join('; ')}
                </li>
              )}
            {scenario.patientPersona.baselineFunctionalStatus && (
              <li>
                <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">Baseline function: </span>
                {scenario.patientPersona.baselineFunctionalStatus}
              </li>
            )}
            {scenario.patientPersona.cognitiveBaseline && (
              <li>
                <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">Cognitive baseline: </span>
                {scenario.patientPersona.cognitiveBaseline}
              </li>
            )}
          </ul>
        </div>
      )}

      <div ref={sectionStartRef} className="scroll-mt-[4.125rem]" aria-hidden="true" />
      <SectionNav
        active={activeSection}
        maxUnlockedStep={accessibleStep}
        onChange={handleSectionChange}
        canAccessDiagnosis={canAccessDiagnosis}
        canAccessDebrief={canAccessDebrief}
      />

      {/* Render only the active section */}
      {activeSection === 'history' && (
        <>
          <DoctorPatientScene patientName={scenario.patientPersona.name} onPatientClick={scrollToChat} />
          <div ref={interviewRef} className="mb-4 scroll-mt-[7.5rem] sm:mb-6 sm:scroll-mt-32">
            <div
              role="group"
              aria-label="Interview view"
              className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-[#071A33] md:hidden"
            >
              <button
                type="button"
                onClick={() => setMobileTab('helper')}
                aria-pressed={mobileTab === 'helper'}
                className={`min-h-11 rounded-lg px-2 text-sm font-semibold transition-colors ${
                  mobileTab === 'helper'
                    ? 'bg-white text-primary-700 shadow-sm dark:bg-[#14345C] dark:text-primary-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                Quick prompts
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('chat')}
                aria-pressed={mobileTab === 'chat'}
                className={`min-h-11 rounded-lg px-2 text-sm font-semibold transition-colors ${
                  mobileTab === 'chat'
                    ? 'bg-white text-primary-700 shadow-sm dark:bg-[#14345C] dark:text-primary-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                Chat
              </button>
            </div>

            <div className="md:grid md:h-[600px] md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-4">
              <fieldset
                aria-label="Quick prompts"
                aria-busy={interviewPending}
                disabled={interviewPending}
                className={`min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 disabled:opacity-60 dark:border-[#14345C] dark:bg-[#071A33] md:block md:min-h-0 md:p-4 [&_button]:min-h-11 ${
                  mobileTab === 'helper' ? 'block' : 'hidden'
                }`}
              >
                <HistoryHelperPanel onInsertQuestion={handleInsertQuestion} messages={chatMessages} />
              </fieldset>
              <div
                id="chat-panel"
                className={`min-w-0 md:block md:min-h-0 ${mobileTab === 'chat' ? 'block' : 'hidden'}`}
              >
                <ChatPanel
                  ref={chatRef}
                  scenario={scenario}
                  messages={chatMessages}
                  doctorMessageCount={doctorTurns}
                  onChatUpdate={handleChatUpdate}
                  onReplyPendingChange={setInterviewPending}
                  onTermClick={handleTermClick}
                  onTermSave={handleTermSave}
                />
              </div>
            </div>
          </div>

          <div className="mx-auto mt-4 flex w-full max-w-xl justify-center sm:mt-8">
            <NextStepGuidance
              compact
              showHeading={false}
              centered
              action={
                <button
                  type="button"
                  onClick={() => showSection('exam')}
                  className="btn-press w-full medcess-btn-primary text-center text-sm !py-3"
                >
                  Next step
                </button>
              }
            >
              {getScenarioSectionGuidanceLine('history')}
            </NextStepGuidance>
          </div>
        </>
      )}

      {activeSection === 'exam' && (
        <>
          <PhysicalExamPanel
            sections={scenario.physicalExam}
            mentalStatusExam={scenario.mentalStatusExam}
            scenarioId={scenario.id}
            viewedSections={viewedExamSections}
            onSectionsViewed={handleExamSectionsViewed}
            onTermClick={handleTermClick}
            onTermSave={handleTermSave}
          />
          <div className="mx-auto mt-4 flex w-full max-w-xl justify-center sm:mt-8">
            <NextStepGuidance
              compact
              showHeading={false}
              centered
              action={
                <button
                  type="button"
                  onClick={() => showSection('tests')}
                  className="btn-press w-full medcess-btn-primary text-center text-sm !py-3"
                >
                  Next step
                </button>
              }
            >
              {getScenarioSectionGuidanceLine('exam')}
            </NextStepGuidance>
          </div>
        </>
      )}

      {activeSection === 'tests' && (
        <>
          <TestsPanel
            scenario={scenario}
            orderedTests={orderedTests}
            onTestsOrdered={handleTestsOrdered}
            onTermClick={handleTermClick}
            onTermSave={handleTermSave}
          />
          <div className="mx-auto mt-4 flex w-full max-w-xl justify-center sm:mt-8">
            <NextStepGuidance
              compact
              showHeading={false}
              centered
              action={
                <>
                  {!canAccessDiagnosis && (
                    <p className="mb-3 text-center text-xs text-slate-600 dark:text-[#94a3b8]">
                      Open the exam and order a test to continue.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!canAccessDiagnosis) return
                      showSection('diagnosis')
                    }}
                    disabled={!canAccessDiagnosis}
                    title={
                      canAccessDiagnosis
                        ? undefined
                        : 'Open the exam and order at least one test.'
                    }
                    className="btn-press w-full rounded-lg bg-primary-600 px-4 py-3 text-center text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next step
                  </button>
                </>
              }
            >
              {getScenarioSectionGuidanceLine('tests')}
            </NextStepGuidance>
          </div>
        </>
      )}

      {activeSection === 'diagnosis' && (
        <>
          <DiagnosisPanel
            scenario={scenario}
            differential={differential}
            finalDxId={finalDiagnosisId}
            onDifferentialUpdate={handleDifferentialUpdate}
            onFinalDxUpdate={handleFinalDxUpdate}
            onSubmit={handleDiagnosisSubmit}
            onTermClick={handleTermClick}
            onTermSave={handleTermSave}
          />
        </>
      )}

      {activeSection === 'debrief' && (
        <>
          {isLoadingAssessment ? (
            <div className="case-panel p-12 text-center">
              <p className="text-gray-600 dark:text-[#CBD5E1] animate-pulse-soft">Medcess is building your report — scoring feedback and teaching points…</p>
            </div>
          ) : assessment ? (
            <SummaryPanel 
              scenario={scenario} 
              assessment={assessment}
              clickedTerms={clickedTerms}
              savedTerms={savedTerms}
              onTermClick={handleTermClick}
              onTermSave={handleTermSave}
              scenarioScore={scenarioScore ?? undefined}
              xp={xpSummary}
            />
          ) : (
            <div className="case-panel p-12 text-center">
              <p className="text-gray-600 dark:text-[#CBD5E1]">No assessment yet.</p>
            </div>
          )}
        </>
      )}

      {instructionPageKey && (
        <InstructionModal
          open={instructionModal.open}
          title={INSTRUCTION_COPY[instructionPageKey].title}
          description={INSTRUCTION_COPY[instructionPageKey].lines}
          dontShowAgain={instructionModal.dontShowAgain}
          onDontShowAgainChange={instructionModal.setDontShowAgain}
          onGotIt={instructionModal.handleGotIt}
          onBackdropClose={() => instructionModal.handleGotIt(false)}
        />
      )}
    </div>
  )
}
