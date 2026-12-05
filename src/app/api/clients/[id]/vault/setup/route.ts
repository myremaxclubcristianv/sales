import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function POST() {
  return NextResponse.json(
    { error: 'Password setup is obsolete. Client vault access is deterministic.' },
    { status: 410 }
  )
}
