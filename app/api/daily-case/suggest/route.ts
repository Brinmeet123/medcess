import { NextResponse } from 'next/server'
import { suggestDiagnoses } from '@/lib/diagnosisMatch'

export async function GET(req: Request) {
  const query = new URL(req.url).searchParams.get('q') ?? ''
  if (query.trim().length > 80) {
    return NextResponse.json({ suggestions: [] })
  }
  return NextResponse.json({ suggestions: suggestDiagnoses(query, 8) })
}
