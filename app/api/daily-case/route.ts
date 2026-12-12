import { NextResponse } from 'next/server'
import { prepareDailyCaseView } from '@/lib/dailyCase/actor'

export async function GET(req: Request) {
  const url = new URL(req.url)
  const focus = url.searchParams.get('daily')
  try {
    const view = await prepareDailyCaseView(focus)
    return NextResponse.json(view)
  } catch (error) {
    console.error('daily-case GET:', error)
    return NextResponse.json({ error: 'Could not load the Daily Case.' }, { status: 500 })
  }
}
