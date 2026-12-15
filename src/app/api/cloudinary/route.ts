import { NextResponse } from 'next/server'

const CLOUD = process.env.CLOUDINARY_CLOUD_NAME!
const KEY   = process.env.CLOUDINARY_API_KEY!
const SEC   = process.env.CLOUDINARY_API_SECRET!

function basicAuth() {
  return 'Basic ' + Buffer.from(`${KEY}:${SEC}`).toString('base64')
}

// GET /api/cloudinary?folder=covers — lấy danh sách ảnh trong folder
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const folder = searchParams.get('folder') ?? 'covers'
  try {
    const url = `https://api.cloudinary.com/v1_1/${CLOUD}/resources/image?type=upload&prefix=${encodeURIComponent(folder)}&max_results=100`
    const r = await fetch(url, { headers: { Authorization: basicAuth() } })
    const data = await r.json() as { resources?: { public_id: string; secure_url: string; width: number; height: number }[] }
    const images = (data.resources ?? []).map(img => ({
      publicId: img.public_id,
      url: img.secure_url,
      thumbnail: img.secure_url.replace('/upload/', '/upload/w_200,h_280,c_fill/'),
    }))
    return NextResponse.json(images)
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

// POST /api/cloudinary — upload ảnh từ client lên folder covers
export async function POST(req: Request) {
  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const folder = (formData.get('folder') as string | null) ?? 'covers'
    if (!file) return NextResponse.json({ error: 'No file' }, { status: 400 })

    // Tạo signature
    const timestamp = Math.floor(Date.now() / 1000)
    const toSign = `folder=${folder}&timestamp=${timestamp}${SEC}`
    const msgBuffer = new TextEncoder().encode(toSign)
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer)
    const signature = Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('')

    const upload = new FormData()
    upload.append('file', file)
    upload.append('api_key', KEY)
    upload.append('timestamp', String(timestamp))
    upload.append('folder', folder)
    upload.append('signature', signature)

    const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, {
      method: 'POST', body: upload,
    })
    const data = await r.json() as { secure_url?: string; error?: { message: string } }
    if (!r.ok || data.error) return NextResponse.json({ error: data.error?.message ?? 'Upload failed' }, { status: 500 })
    return NextResponse.json({ url: data.secure_url })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
