'use client'

import { useState, useEffect, useMemo } from 'react'
import { vocab, VocabTerm } from '@/data/vocab'
import Link from 'next/link'
import { useVocabStore } from '@/lib/useVocabStore'
import { enrichedSavedToVocabTerm } from '@/src/lib/medicalTermAdapters'
import { isPlaceholderVocabDefinition } from '@/src/lib/vocabDefinitionQuality'
type QuizQuestion = {
  term: VocabTerm
  options: string[]
  correctIndex: number
}

export default function QuizPage() {
  const { list, recordQuizComplete, isLoaded } = useVocabStore()
  const [questions, setQuestions] = useState<QuizQuestion[]>([])
  const [currentQuestion, setCurrentQuestion] = useState(0)
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [score, setScore] = useState(0)
  const [quizComplete, setQuizComplete] = useState(false)

  const savedRows = useMemo(() => list(), [list])

  const savedVocabTerms = useMemo((): VocabTerm[] => {
    return savedRows
      .map(enrichedSavedToVocabTerm)
      .filter((t): t is VocabTerm => t != null)
  }, [savedRows])

  const placeholderOnlyCount = useMemo(() => {
    return savedRows.filter(({ saved, term }) => {
      const def = term?.shortDefinition ?? saved.sourceDefinition ?? ''
      return isPlaceholderVocabDefinition(def)
    }).length
  }, [savedRows])

  const generateQuiz = () => {
    if (savedVocabTerms.length === 0) return

    const shuffled = [...savedVocabTerms].sort(() => Math.random() - 0.5).slice(0, 10)

    const quizQuestions: QuizQuestion[] = shuffled.map((term) => {
      const wrongAnswers = vocab
        .filter(
          (t) =>
            t.term !== term.term && !isPlaceholderVocabDefinition(t.definitionSimple)
        )
        .sort(() => Math.random() - 0.5)
        .slice(0, 3)
        .map((t) => t.definitionSimple)

      const correctAnswer = term.definitionSimple
      const allOptions = [correctAnswer, ...wrongAnswers].sort(() => Math.random() - 0.5)
      const correctIndex = allOptions.indexOf(correctAnswer)

      return { term, options: allOptions, correctIndex }
    })

    setQuestions(quizQuestions)
    setCurrentQuestion(0)
    setSelectedAnswer(null)
    setShowResult(false)
    setScore(0)
    setQuizComplete(false)
  }

  useEffect(() => {
    if (!isLoaded) return
    if (savedVocabTerms.length > 0) {
      generateQuiz()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, savedVocabTerms.length])

  const handleAnswerSelect = (index: number) => {
    if (showResult) return
    setSelectedAnswer(index)
  }

  const handleSubmitAnswer = () => {
    if (selectedAnswer === null) return
    const question = questions[currentQuestion]
    const isCorrect = selectedAnswer === question.correctIndex
    if (isCorrect) {
      setScore((s) => s + 1)
    }
    setShowResult(true)
  }

  const handleContinue = () => {
    if (currentQuestion < questions.length - 1) {
      setCurrentQuestion(currentQuestion + 1)
      setSelectedAnswer(null)
      setShowResult(false)
    } else {
      setQuizComplete(true)
      recordQuizComplete()
    }
  }

  if (!isLoaded) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <p className="text-gray-600 dark:text-[#CBD5E1]">Loading…</p>
      </div>
    )
  }

  if (savedVocabTerms.length === 0) {
    const onlyPlaceholders = savedRows.length > 0 && placeholderOnlyCount === savedRows.length
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="case-panel p-12 text-center">
          <h1 className="medcess-display mb-4 text-2xl text-gray-900 dark:text-[#F8FAFC]">Quiz</h1>
          {onlyPlaceholders ? (
            <>
              <p className="text-gray-600 dark:text-[#CBD5E1] mb-4">
                Your saved terms only have placeholder definitions (AI was offline or not configured).
              </p>
              <p className="text-sm text-gray-500 dark:text-[#94a3b8] mb-6">
                Set <strong>OPENAI_API_KEY</strong> in <code className="text-xs">.env.local</code>, remove
                these entries on the Vocabulary page, then highlight and save them again from a scenario.
              </p>
            </>
          ) : (
            <p className="text-gray-600 dark:text-[#CBD5E1] mb-6">
              Save a few terms from scenarios first (with real definitions).
            </p>
          )}
          <Link
            href="/vocab"
            className="inline-block px-6 py-3 bg-primary-600 text-white rounded-md hover:bg-primary-700 transition"
          >
            Vocabulary
          </Link>
        </div>
      </div>
    )
  }

  if (questions.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="case-panel p-12 text-center">
          <h1 className="medcess-display mb-4 text-2xl text-gray-900 dark:text-[#F8FAFC]">Quiz</h1>
          <p className="text-gray-600 dark:text-[#CBD5E1] mb-6">Preparing…</p>
        </div>
      </div>
    )
  }

  if (quizComplete) {
    const percentage = Math.round((score / questions.length) * 100)
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="case-panel p-8 text-center">
          <h1 className="medcess-display mb-4 text-3xl text-gray-900 dark:text-[#F8FAFC]">Done</h1>
          <div className="mb-6">
            <p className="text-5xl font-bold text-primary-600 dark:text-primary-400 mb-2">{percentage}%</p>
            <p className="text-lg text-gray-700 dark:text-[#CBD5E1]">
              {score}/{questions.length} correct.
            </p>
          </div>
          <div className="flex gap-4 justify-center flex-wrap">
            <button
              type="button"
              onClick={() => generateQuiz()}
              className="px-6 py-3 bg-primary-600 text-white rounded-md hover:bg-primary-700 transition"
            >
              New quiz
            </button>
            <Link
              href="/vocab"
              className="px-6 py-3 bg-gray-200 dark:bg-[#0a1f3d] text-gray-700 dark:text-[#CBD5E1] rounded-md hover:bg-gray-300 dark:hover:bg-[#14345C]/50 transition border border-transparent dark:border-[#14345C]"
            >
              Vocabulary
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const question = questions[currentQuestion]
  const progress = ((currentQuestion + 1) / questions.length) * 100

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6 flex justify-between items-center flex-wrap gap-4">
        <h1 className="medcess-display text-2xl text-gray-900 dark:text-[#F8FAFC]">Quiz</h1>
      </div>

      <div className="mb-6">
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm text-gray-600 dark:text-[#94a3b8]">
            Question {currentQuestion + 1} of {questions.length}
          </span>
          <span className="text-sm font-medium text-gray-700 dark:text-[#CBD5E1]">
            Score: {score} / {currentQuestion + (showResult ? 1 : 0)}
          </span>
        </div>
        <div className="w-full bg-gray-200 dark:bg-[#14345C] rounded-full h-2">
          <div className="bg-primary-600 dark:bg-primary-500 h-2 rounded-full transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="case-panel p-8 mb-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-[#F8FAFC] mb-4">
            What best matches{' '}
            <span className="text-primary-600 dark:text-primary-400">{question.term.display}</span>?
          </h2>
          <p className="text-sm text-gray-600 dark:text-[#94a3b8] mb-2">
            <strong className="text-gray-700 dark:text-[#CBD5E1]">Why it matters:</strong>{' '}
            {question.term.whyItMatters}
          </p>
        </div>

        <div className="space-y-3 mb-6">
          {question.options.map((option, index) => {
            const isSelected = selectedAnswer === index
            const isCorrect = index === question.correctIndex
            const showCorrect = showResult && isCorrect
            const showIncorrect = showResult && isSelected && !isCorrect

            return (
              <button
                key={index}
                type="button"
                onClick={() => handleAnswerSelect(index)}
                disabled={showResult}
                className={`w-full text-left p-4 rounded-lg border-2 transition ${
                  showCorrect
                    ? 'border-green-500 bg-green-50 dark:bg-green-950/40 dark:border-green-600'
                    : showIncorrect
                      ? 'border-red-500 bg-red-50 dark:bg-red-950/40 dark:border-red-600'
                      : isSelected
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30 dark:border-primary-500'
                        : 'border-gray-200 dark:border-[#14345C] bg-white dark:bg-[#0a1f3d] hover:border-primary-300 dark:hover:border-primary-500 hover:bg-gray-50 dark:hover:bg-[#14345C]/50'
                } ${showResult ? 'cursor-default' : 'cursor-pointer'}`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                      showCorrect
                        ? 'border-green-500 bg-green-500 text-white'
                        : showIncorrect
                          ? 'border-red-500 bg-red-500 text-white'
                          : isSelected
                            ? 'border-primary-500 bg-primary-500 text-white'
                            : 'border-gray-300 dark:border-[#475569]'
                    }`}
                  >
                    {showCorrect ? '✓' : showIncorrect ? '×' : String.fromCharCode(65 + index)}
                  </div>
                  <span className="text-gray-900 dark:text-[#F8FAFC]">{option}</span>
                </div>
              </button>
            )
          })}
        </div>

        {showResult && (
          <div
            className={`p-4 rounded-lg mb-4 ${
              selectedAnswer === question.correctIndex
                ? 'bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-700'
                : 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-700'
            }`}
          >
            <p
              className={`font-medium ${
                selectedAnswer === question.correctIndex
                  ? 'text-green-800 dark:text-green-300'
                  : 'text-red-800 dark:text-red-300'
              }`}
            >
              {selectedAnswer === question.correctIndex
                ? 'Correct.'
                : `Incorrect. Correct: ${question.options[question.correctIndex]}`}
            </p>
            {question.term.exampleSimple && (
              <p className="text-sm text-gray-700 dark:text-[#CBD5E1] mt-2 italic">
                Example: {question.term.exampleSimple}
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end">
          {!showResult ? (
            <button
              type="button"
              onClick={handleSubmitAnswer}
              disabled={selectedAnswer === null}
              className="px-6 py-3 bg-primary-600 text-white rounded-md hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              Submit
            </button>
          ) : (
            <button
              type="button"
              onClick={handleContinue}
              className="px-6 py-3 bg-primary-600 text-white rounded-md hover:bg-primary-700 transition"
            >
              {currentQuestion < questions.length - 1 ? 'Next' : 'Finish'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
