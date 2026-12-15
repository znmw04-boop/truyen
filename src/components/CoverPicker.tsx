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
  const [uploadProgress, setUploadProgress] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const loadImages = () => {
    setLoading(true)
    fetch('/api/cloudinary?folder=covers')
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) {
          setImages(data)
        } else {
          console.error('Cloudinary error:', data)
          setImages([])
        }
        setLoading(false)
      })
      .catch(e => { console.error(e); setLoading(false) })
  }

  useEffect(() => { loadImages() }, [])

  const handleRandom = () => {
    if (images.length === 0) return
    const img = images[Math.floor(Math.random() * images.length)]
    onSelect(img.url)
    onClose()
  }

  const handleUpload = async (files: FileList) => {
    if (files.length === 0) return
    setUploading(true)
    setUploadProgress(`0 / ${files.length}`)
    try {
      const form = new FormData()
      Array.from(files).forEach(f => form.append('file', f))
      form.append('folder', 'covers')

      const r = await fetch('/api/cloudinary', { method: 'POST', body: form })
      const data = await r.json() as { urls?: string[]; url?: string; error?: string }

      if (data.error) {
        alert('Upload lỗi: ' + data.error)
        return
      }

      setUploadProgress(`${files.length} / ${files.length}`)
      // Reload lại danh sách ảnh
      loadImages()
      // Nếu chỉ upload 1 ảnh thì tự chọn luôn
      if (files.length === 1 && data.url) {
        onSelect(data.url)
        onClose()
      }
    } finally {
      setUploading(false)
      setUploadProgress('')
    }
  }

  return (
    <div className={s.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div className={s.panel}>
        <div className={s.header}>
          <span className={s.title}>Chọn ảnh bìa</span>
          <div className={s.headerBtns}>
            <button className={s.randomBtn} onClick={handleRandom} disabled={images.length === 0 || uploading}>
              🎲 Random
            </button>
            <button className={s.uploadBtn} onClick={() => fileRef.current?.click()} disabled={uploading}>
              {uploading ? `⬆ Đang upload ${uploadProgress}...` : '⬆ Upload ảnh'}
            </button>
            <button className={s.closeBtn} onClick={onClose}>✕</button>
          </div>
          {/* multiple cho phép chọn nhiều file */}
          <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: 'none' }}
            onChange={e => { if (e.target.files?.length) handleUpload(e.target.files) }} />
        </div>

        <div className={s.body}>
          {loading && <p className={s.msg}>Đang tải ảnh từ Cloudinary...</p>}
          {!loading && images.length === 0 && (
            <p className={s.msg}>
              Chưa có ảnh nào trong folder <code>covers</code>.<br />
              Bấm <strong>Upload ảnh</strong> để thêm (có thể chọn nhiều ảnh cùng lúc).
            </p>
          )}
          {!loading && images.length > 0 && (
            <p className={s.count}>{images.length} ảnh — click để chọn, hoặc bấm 🎲 Random</p>
          )}
          <div className={s.grid}>
            {images.map(img => (
              <button key={img.publicId} className={s.imgBtn}
                onClick={() => { onSelect(img.url); onClose() }}>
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
