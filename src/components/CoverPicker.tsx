'use client'
import { useState, useEffect, useRef } from 'react'
import s from './CoverPicker.module.css'

type CloudImage = { publicId: string; url: string; thumbnail: string }

export default function CoverPicker({
  onSelect,
  onClose,
}: {
  onSelect: (url: string) => void
  onClose: () => void
}) {
  const [images, setImages] = useState<CloudImage[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/cloudinary?folder=covers')
      .then(r => r.json())
      .then(data => { setImages(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const handleRandom = () => {
    if (images.length === 0) return
    const img = images[Math.floor(Math.random() * images.length)]
    onSelect(img.url)
    onClose()
  }

  const handleUpload = async (file: File) => {
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('folder', 'covers')
      const r = await fetch('/api/cloudinary', { method: 'POST', body: form })
      const data = await r.json() as { url?: string; error?: string }
      if (data.url) {
        setImages(prev => [{ publicId: data.url!, url: data.url!, thumbnail: data.url!.replace('/upload/', '/upload/w_200,h_280,c_fill/') }, ...prev])
        onSelect(data.url)
        onClose()
      } else {
        alert('Upload lỗi: ' + (data.error ?? 'unknown'))
      }
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className={s.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div className={s.panel}>
        <div className={s.header}>
          <span className={s.title}>Chọn ảnh bìa</span>
          <div className={s.headerBtns}>
            <button className={s.randomBtn} onClick={handleRandom} disabled={images.length === 0}>🎲 Random</button>
            <button className={s.uploadBtn} onClick={() => fileRef.current?.click()} disabled={uploading}>
              {uploading ? 'Đang upload...' : '⬆ Upload ảnh mới'}
            </button>
            <button className={s.closeBtn} onClick={onClose}>✕</button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }}
            onChange={e => { const f = e.target.files?.[0]; if (f) handleUpload(f) }} />
        </div>

        <div className={s.body}>
          {loading && <p className={s.msg}>Đang tải ảnh từ Cloudinary...</p>}
          {!loading && images.length === 0 && (
            <p className={s.msg}>Chưa có ảnh nào trong folder <code>covers</code> trên Cloudinary.<br />Upload ảnh lên để bắt đầu.</p>
          )}
          <div className={s.grid}>
            {images.map(img => (
              <button key={img.publicId} className={s.imgBtn} onClick={() => { onSelect(img.url); onClose() }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.thumbnail} alt="" className={s.thumb} loading="lazy" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
