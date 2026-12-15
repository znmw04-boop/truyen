'use client'
import { useState, useRef, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import BookCover from '@/components/BookCover'
import { useImageResize } from '@/lib/useImageResize'
import s from './WritePage.module.css'

const CoverPicker = dynamic(() => import('@/components/CoverPicker'), { ssr: false })

function genId() { return crypto.randomUUID() }
interface ChapterDraft { id: string; title: string; content: string; isNew?: boolean }

export default function WritePage({ bookId }: { bookId?: string }) {
  const router = useRouter()
  const isEdit = !!bookId

  const [loading, setLoading] = useState(isEdit)
  const [title, setTitle] = useState('')
  const [selectedGenres, setSelectedGenres] = useState<string[]>([])
  const [description, setDescription] = useState('')
  const [cover, setCover] = useState('')
  const [chapters, setChapters] = useState<ChapterDraft[]>([{ id: genId(), title: 'Chương 1', content: '', isNew: true }])
  const [activeIdx, setActiveIdx] = useState(0)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [showCoverPicker, setShowCoverPicker] = useState(false)

  // Genre dropdown
  const [allGenres, setAllGenres] = useState<string[]>([])
  const [genreOpen, setGenreOpen] = useState(false)
  const genreRef = useRef<HTMLDivElement>(null)

  const editorRef = useRef<HTMLDivElement>(null)
  const { selected, box, startDrag, scaleSelected } = useImageResize(editorRef)

  // 1. Random ảnh bìa khi tạo truyện mới (không trùng cho đến khi hết kho)
  useEffect(() => {
    if (isEdit) return
    fetch('/api/cloudinary?folder=covers')
      .then(r => r.json())
      .then((imgs: { url: string }[]) => {
        if (!Array.isArray(imgs) || imgs.length === 0) return
        const allUrls = imgs.map(i => i.url)
        // Lấy danh sách đã dùng từ localStorage
        let used: string[] = []
        try { used = JSON.parse(localStorage.getItem('usedCovers') ?? '[]') } catch {}
        // Lọc những ảnh chưa dùng
        let pool = allUrls.filter(u => !used.includes(u))
        // Hết kho → reset
        if (pool.length === 0) { pool = allUrls; used = [] }
        const pick = pool[Math.floor(Math.random() * pool.length)]
        used.push(pick)
        try { localStorage.setItem('usedCovers', JSON.stringify(used)) } catch {}
        setCover(pick)
      })
      .catch(() => {})
  }, [isEdit])

  // Load genres + áp dụng thể loại nhớ từ lần trước
  useEffect(() => {
    fetch('/api/genres').then(r => r.json()).then((gs: string[]) => {
      setAllGenres(gs)
      // Áp dụng thể loại nhớ từ lần trước (chỉ khi tạo mới)
      if (!isEdit) {
        try {
          const saved = localStorage.getItem('lastGenres')
          if (saved) {
            const parsed: string[] = JSON.parse(saved)
            // Chỉ giữ những thể loại còn tồn tại
            setSelectedGenres(parsed.filter(g => gs.includes(g)))
          }
        } catch {}
      }
    }).catch(() => {})
  }, [isEdit])

  // Close genre dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (genreRef.current && !genreRef.current.contains(e.target as Node)) setGenreOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Load existing book data when editing
  useEffect(() => {
    if (!bookId) return
    ;(async () => {
      try {
        const [bookRes, chsRes] = await Promise.all([
          fetch(`/api/books/${bookId}`),
          fetch(`/api/books/${bookId}/chapters`),
        ])
        const book = await bookRes.json()
        const chs = await chsRes.json()

        setTitle(book.title ?? '')
        setSelectedGenres(Array.isArray(book.genres) ? book.genres : [])
        setDescription(book.description ?? '')
        setCover(book.cover ?? '')

        const drafts: ChapterDraft[] = await Promise.all(
          (chs as { id: string; title: string }[]).map(async (c) => {
            const r = await fetch(`/api/books/${bookId}/chapters/${c.id}`)
            const full = r.ok ? await r.json() : c
            return { id: c.id, title: c.title, content: full.content ?? '', isNew: false }
          })
        )
        setChapters(drafts.length > 0 ? drafts : [{ id: genId(), title: 'Chương 1', content: '', isNew: true }])
        setActiveIdx(0)
      } finally {
        setLoading(false)
      }
    })()
  }, [bookId])

  // Set editor content when switching chapters or after loading
  useEffect(() => {
    if (loading) return
    if (editorRef.current) {
      editorRef.current.innerHTML = chapters[activeIdx]?.content ?? ''
      editorRef.current.focus()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIdx, loading])

  const sync = useCallback(() => {
    if (!editorRef.current) return
    const html = editorRef.current.innerHTML
    setChapters(prev => { const n = [...prev]; n[activeIdx] = { ...n[activeIdx], content: html }; return n })
  }, [activeIdx])

  const switchChapter = (idx: number) => { sync(); setActiveIdx(idx) }

  const exec = (cmd: string, val?: string) => { document.execCommand(cmd, false, val); editorRef.current?.focus() }

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault()
    const html = e.clipboardData.getData('text/html')
    const text = e.clipboardData.getData('text/plain')
    if (html) {
      const parser = new DOMParser()
      const doc = parser.parseFromString(html, 'text/html')
      doc.body.querySelectorAll('*').forEach(el => {
        el.removeAttribute('style'); el.removeAttribute('class'); el.removeAttribute('bgcolor')
        if (el.tagName === 'SPAN' && !el.querySelector('img,a,b,i,u,strong,em')) {
          const p = el.parentNode; if (p) { while (el.firstChild) p.insertBefore(el.firstChild, el); p.removeChild(el) }
        }
      })
      exec('insertHTML', doc.body.innerHTML)
    } else {
      const paras = text.split(/\n\n+/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('')
      exec('insertHTML', paras || text)
    }
    sync()
  }

  const addChapter = () => {
    sync()
    const c: ChapterDraft = { id: genId(), title: `Chương ${chapters.length + 1}`, content: '', isNew: true }
    setChapters(prev => [...prev, c])
    setActiveIdx(chapters.length)
  }

  const toggleGenre = (g: string) => {
    setSelectedGenres(prev => {
      const next = prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g]
      try { localStorage.setItem('lastGenres', JSON.stringify(next)) } catch {}
      return next
    })
  }

  // ── Save ──────────────────────────────────────────────────
  const handleSave = async () => {
    if (!title.trim()) { alert('Vui lòng nhập tên truyện.'); return }
    setSaving(true)
    try {
      const currentContent = editorRef.current?.innerHTML ?? ''
      const finalChapters = chapters.map((c, i) =>
        i === activeIdx ? { ...c, content: currentContent } : c
      )
      const wc = (c: ChapterDraft) => c.content.replace(/<[^>]+>/g, '').split(/\s+/).filter(Boolean).length

      if (isEdit && bookId) {
        await fetch(`/api/books/${bookId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(), description, cover,
            genres: selectedGenres, chapterCount: finalChapters.length,
          }),
        })

        const res = await fetch('/api/write/chapters', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookId,
            chapters: finalChapters.map((c, i) => ({
              id: c.id, bookId, index: i, title: c.title,
              content: c.content, wordCount: wc(c),
            })),
          }),
        })
        if (!res.ok) { alert('Lỗi lưu chương'); return }

        // Cập nhật isNew → false sau khi lưu, ở lại trang
        setChapters(finalChapters.map(c => ({ ...c, isNew: false })))
        setSavedMsg('✓ Đã lưu')
        setTimeout(() => setSavedMsg(''), 2500)
      } else {
        const newBookId = genId()
        const res = await fetch('/api/write', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            book: {
              id: newBookId, title: title.trim(), author: '', description, cover,
              genres: selectedGenres, sourceFileName: `${title.trim()}.written`,
              sourceFileType: 'docx', chapterCount: finalChapters.length,
            },
            chapters: finalChapters.map((c, i) => ({
              id: genId(), bookId: newBookId, index: i, title: c.title,
              content: c.content, wordCount: wc(c),
            })),
          }),
        })
        const data = await res.json()
        if (!res.ok || data.error) { alert(`Lỗi lưu truyện: ${data.error ?? res.status}`); return }
        // Sau khi tạo mới → chuyển sang edit mode (URL đổi thành ?bookId=...)
        router.replace(`/admin/write?bookId=${data.bookId}`)
      }
    } catch (err) {
      alert(`Lỗi kết nối: ${String(err)}`)
    } finally { setSaving(false) }
  }

  const wc = chapters[activeIdx]?.content.replace(/<[^>]+>/g, '').split(/\s+/).filter(Boolean).length ?? 0

  if (loading) {
    return (
      <div className={s.page} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: '#888', fontSize: 16 }}>Đang tải truyện...</p>
      </div>
    )
  }

  return (
    <div className={s.page}>
      {showCoverPicker && (
        <CoverPicker
          onSelect={url => setCover(url)}
          onClose={() => setShowCoverPicker(false)}
        />
      )}
      <div className={s.layout}>

        {/* ── Sidebar ── */}
        <aside className={s.sidebar}>
          <div className={s.sbHeader}>
            <h2 className={s.sbTitle}>{isEdit ? 'Chỉnh sửa truyện' : 'Viết truyện mới'}</h2>
          </div>

          {/* 1 vùng cuộn duy nhất */}
          <div className={s.sbScroll}>

            {/* Ảnh bìa */}
            <div className={s.coverBlock} onClick={() => setShowCoverPicker(true)}>
              {cover
                ? <img src={cover} alt="cover" className={s.coverImg} />
                : <BookCover title={title || 'Truyện'} size={90} radius={6} />}
              <span className={s.coverHover}>📎 Đổi ảnh bìa</span>
            </div>

            {/* Tên truyện */}
            <div className={s.metaFields}>
              <div className={s.field}>
                <label className={s.fieldLabel}>Tên truyện *</label>
                <input className={s.fieldInput} value={title} onChange={e => setTitle(e.target.value)} placeholder="Tên truyện" />
              </div>

              {/* Thể loại — dropdown multi-select */}
              <div className={s.field}>
                <label className={s.fieldLabel}>Thể loại</label>
                <div className={s.genreDropWrap} ref={genreRef}>
                  <button className={s.genreDropBtn} onClick={() => setGenreOpen(v => !v)} type="button">
                    <span className={s.genreDropVal}>
                      {selectedGenres.length === 0
                        ? <span className={s.genrePlaceholder}>Chọn thể loại...</span>
                        : selectedGenres.map(g => <span key={g} className={s.genreTag}>{g}</span>)
                      }
                    </span>
                    <span className={s.genreArrow}>{genreOpen ? '▲' : '▼'}</span>
                  </button>
                  {genreOpen && (
                    <div className={s.genreMenu}>
                      {allGenres.length === 0
                        ? <div className={s.genreEmpty}>Chưa có thể loại — thêm trong menu Thể loại</div>
                        : allGenres.map(g => (
                          <button key={g} className={`${s.genreOpt} ${selectedGenres.includes(g) ? s.genreOptActive : ''}`}
                            onClick={() => toggleGenre(g)} type="button">
                            <span className={s.genreOptCheck}>{selectedGenres.includes(g) ? '✓' : ''}</span>
                            {g}
                          </button>
                        ))
                      }
                    </div>
                  )}
                </div>
              </div>

              {/* Mô tả */}
              <div className={s.field}>
                <label className={s.fieldLabel}>Mô tả</label>
                <textarea className={s.fieldTextarea} rows={3} value={description} onChange={e => setDescription(e.target.value)} />
              </div>
            </div>

            {/* Danh sách chương */}
            <div className={s.chListHeader}>
              <span className={s.chListTitle}>Danh sách chương</span>
              <button className={s.addChBtn} onClick={addChapter}>+ Thêm</button>
            </div>
            {chapters.map((ch, i) => (
              <div key={ch.id} className={`${s.chItem} ${i === activeIdx ? s.chActive : ''}`}>
                <button className={s.chBtn} onClick={() => switchChapter(i)}>
                  <span className={s.chNum}>{i + 1}</span>
                  <span className={s.chName}>{ch.title || `Chương ${i + 1}`}</span>
                  {ch.isNew && <span className={s.newBadge}>Mới</span>}
                </button>
                {chapters.length > 1 && (
                  <button className={s.chDel} onClick={() => {
                    if (!confirm(`Xóa "${ch.title}"?`)) return
                    const n = chapters.filter((_, j) => j !== i)
                    setChapters(n)
                    setActiveIdx(Math.min(i, n.length - 1))
                  }}>✕</button>
                )}
              </div>
            ))}

            {/* Footer nút lưu */}
            <div className={s.sbFooter}>
              <button className={s.saveBtn} onClick={handleSave} disabled={saving || !title.trim()}>
                {saving ? 'Đang lưu...' : savedMsg || (isEdit ? 'Lưu thay đổi' : 'Lưu truyện')}
              </button>
              <button className={s.cancelBtn} onClick={() => router.back()}>Hủy</button>
            </div>

          </div>{/* end sbScroll */}
        </aside>

        {/* ── Editor ── */}
        <main className={s.editorArea}>
          <input className={s.chTitleInput}
            value={chapters[activeIdx]?.title ?? ''}
            placeholder="Tên chương..."
            onChange={e => setChapters(prev => {
              const n = [...prev]; n[activeIdx] = { ...n[activeIdx], title: e.target.value }; return n
            })} />

          <div className={s.toolbar}>
            {[['B','bold'],['I','italic'],['U','underline'],['S','strikeThrough']].map(([l,c]) => (
              <button key={c} className={s.toolBtn} onClick={() => exec(c)} title={c}>
                <span style={c==='bold'?{fontWeight:700}:c==='italic'?{fontStyle:'italic'}:c==='underline'?{textDecoration:'underline'}:{textDecoration:'line-through'}}>{l}</span>
              </button>
            ))}
            <span className={s.sep}/>
            {[['H1','h1'],['H2','h2'],['H3','h3'],['¶','p']].map(([l,tag]) => (
              <button key={tag} className={s.toolBtn} onClick={() => exec('formatBlock', tag)}>{l}</button>
            ))}
            <span className={s.sep}/>
            <button className={s.toolBtnIcon} onClick={() => {
              const i = document.createElement('input'); i.type='file'; i.accept='image/*'
              i.onchange = () => {
                const f = i.files?.[0]; if (!f) return
                const r = new FileReader()
                r.onload = ev => exec('insertHTML', `<img src="${ev.target?.result}" style="max-width:100%" />`)
                r.readAsDataURL(f)
              }; i.click()
            }}>🖼 Hình</button>
            <button className={s.toolBtnIcon} onClick={() => { if (!scaleSelected(0.5)) alert('Bấm vào ảnh trước.') }} title="Thu nhỏ ảnh 50%">↘ 50%</button>
            <span className={s.sep}/>
            <button className={s.toolBtn} onClick={() => exec('undo')}>↩</button>
            <button className={s.toolBtn} onClick={() => exec('redo')}>↪</button>
          </div>

          <div className={s.editorWrap}>
            <div ref={editorRef} className={s.editor} contentEditable suppressContentEditableWarning
              onInput={sync} onPaste={handlePaste} data-placeholder="Bắt đầu viết nội dung..." spellCheck={false} />
            {selected && box && (
              <div className={s.resizeBox} style={{ top: box.top, left: box.left, width: box.width, height: box.height }}>
                <span className={`${s.handle} ${s.hSE}`} onMouseDown={startDrag} />
              </div>
            )}
          </div>

          <div className={s.editorFooter}>
            <span>{wc} từ</span>
            <span>Chương {activeIdx + 1} / {chapters.length}</span>
          </div>
        </main>
      </div>
    </div>
  )
}
