import { NextResponse } from 'next/server'
import { db, genreList } from '@/db'
import { desc } from 'drizzle-orm'

// Trả về đầy đủ id + name để quản lý
export async function GET() {
  try {
    const rows = await db.select().from(genreList).orderBy(desc(genreList.usageCount), genreList.name)
    return NextResponse.json(rows.map(r => ({ id: r.id, name: r.name })))
  } catch {
    return NextResponse.json([])
  }
}
