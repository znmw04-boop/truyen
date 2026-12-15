import { NextResponse } from 'next/server'
import { db, genreList } from '@/db'
import { eq, desc } from 'drizzle-orm'
import { getAllGenres } from '@/lib/bookService'

// GET — trả về danh sách thể loại (sort theo usageCount desc, rồi name)
export async function GET() {
  try {
    const rows = await db.select().from(genreList).orderBy(desc(genreList.usageCount), genreList.name)
    if (rows.length > 0) return NextResponse.json(rows.map(r => r.name))
    // fallback: lấy từ books nếu chưa có genre_list
    const genres = await getAllGenres()
    return NextResponse.json(genres)
  } catch {
    const genres = await getAllGenres()
    return NextResponse.json(genres)
  }
}

// POST — thêm thể loại mới
export async function POST(req: Request) {
  const { name } = await req.json() as { name?: string }
  if (!name?.trim()) return NextResponse.json({ error: 'Tên thể loại không được trống' }, { status: 400 })
  const id = crypto.randomUUID()
  try {
    await db.insert(genreList).values({ id, name: name.trim(), usageCount: 0 })
    return NextResponse.json({ ok: true, id, name: name.trim() })
  } catch {
    return NextResponse.json({ error: 'Thể loại đã tồn tại' }, { status: 409 })
  }
}

// PATCH — đổi tên thể loại
export async function PATCH(req: Request) {
  const { id, name } = await req.json() as { id?: string; name?: string }
  if (!id || !name?.trim()) return NextResponse.json({ error: 'Thiếu id hoặc tên' }, { status: 400 })
  await db.update(genreList).set({ name: name.trim() }).where(eq(genreList.id, id))
  return NextResponse.json({ ok: true })
}

// DELETE — xóa thể loại
export async function DELETE(req: Request) {
  const { id } = await req.json() as { id?: string }
  if (!id) return NextResponse.json({ error: 'Thiếu id' }, { status: 400 })
  await db.delete(genreList).where(eq(genreList.id, id))
  return NextResponse.json({ ok: true })
}
