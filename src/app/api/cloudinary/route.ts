import { NextResponse } from 'next/server'
import { createHash } from 'crypto'

const CLOUD = process.env.CLOUDINARY_CLOUD_NAME!
const KEY   = process.env.CLOUDINARY_API_KEY!
const SEC   = process.env.CLOUDINARY_API_SECRET!

function basicAuth() {
  return 'Basic ' + Buffer.from(`${KEY}:${SEC}`).toString('base64')
}

// Cloudinary signature: SHA1 của "param1=val1&param2=val2...SECRET"
// params phải sort theo alphabetical, không bao gồm file, api_key, resource_type, type
function makeSignature(params: Record<string, string | number>): string {
  const sorted = Object.keys(params).sort()
  const str = sorted.map(k => `${k}=${params[k]}`).join('&') + SEC
  return createHash('sha1').update(str).digest('hex')
}

// GET /api/cloudinary?folder=covers
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const folder = searchParams.get('folder') ?? 'covers'
  try {
    const url = `https://api.cloudinary.com/v1_1/${CLOUD}/resources/image?type=upload&prefix=${encodeURIComponent(folder + '/')}&max_results=200`
    const r = await fetch(url, { headers: { Authorization: basicAuth() } })
    if (!r.ok) return NextResponse.json({ error: await r.text() }, { status: r.status })
    const data = await r.json() as { resources?: { public_id: string; secure_url: string }[] }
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

// POST /api/cloudinary — upload 1 hoặc nhiều ảnh
export async function POST(req: Request) {
  try {
    const formData = await req.formData()
    const files = formData.getAll('file') as File[]
    const folder = (formData.get('folder') as string | null) ?? 'covers'
    if (files.length === 0) return NextResponse.json({ error: 'No file' }, { status: 400 })

    const results: string[] = []

    for (const file of files) {
      const timestamp = Math.floor(Date.now() / 1000)
      const params = { folder, timestamp }
      const signature = makeSignature(params)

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
