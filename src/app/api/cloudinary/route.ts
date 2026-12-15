import { NextResponse } from 'next/server'

const CLOUD  = process.env.CLOUDINARY_CLOUD_NAME!
const KEY    = process.env.CLOUDINARY_API_KEY!
const SEC    = process.env.CLOUDINARY_API_SECRET!
const PRESET = process.env.CLOUDINARY_UPLOAD_PRESET ?? 'covers_unsigned'

function basicAuth() {
  return 'Basic ' + Buffer.from(`${KEY}:${SEC}`).toString('base64')
}

// GET /api/cloudinary?folder=covers
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const folder = searchParams.get('folder') ?? 'covers'

  try {
    // Thử lấy theo folder path trực tiếp
    const url = `https://api.cloudinary.com/v1_1/${CLOUD}/resources/image/upload?prefix=${encodeURIComponent(folder)}&type=upload&max_results=200`
    const r = await fetch(url, { headers: { Authorization: basicAuth() } })

    if (!r.ok) {
      const err = await r.text()
      console.error('Cloudinary GET error:', r.status, err)
      return NextResponse.json({ error: err }, { status: r.status })
    }

    const data = await r.json() as {
      resources?: { public_id: string; secure_url: string }[]
    }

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

// POST /api/cloudinary — upload ảnh dùng unsigned preset
export async function POST(req: Request) {
  try {
    const formData = await req.formData()
    const files = formData.getAll('file') as File[]
    if (files.length === 0) return NextResponse.json({ error: 'No file' }, { status: 400 })

    const results: string[] = []

    for (const file of files) {
      const upload = new FormData()
      upload.append('file', file)
      upload.append('upload_preset', PRESET)

      const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, {
        method: 'POST',
        body: upload,
      })
      const data = await r.json() as { secure_url?: string; public_id?: string; error?: { message: string } }
      if (data.secure_url) {
        results.push(data.secure_url)
      } else {
        return NextResponse.json({ error: data.error?.message ?? 'Upload failed' }, { status: 500 })
      }
    }

    return NextResponse.json({ urls: results, url: results[0] })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
