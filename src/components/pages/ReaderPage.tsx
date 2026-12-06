'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import { saveReadingEntry, incrementReadCount, updateScrollProgress } from '@/lib/readingProgress'
import { loadReaderSettings, BG_COLORS, type ReaderSettings } from '@/lib/readerSettings'
import dynamic from 'next/dynamic'
import s from './ReaderPage.module.css'

const ReaderSettingsPanel = dynamic(() => import('@/components/ReaderSettingsPanel'), { ssr: false })
const ChapterEditor = dynamic(() => import('@/components/ChapterEditor'), { ssr: false })

type Book = { id: string; title: string }
type Chapter = { id: string; index: number; title: string; content?: string; wordCount: number }

export default function ReaderClient({ book, chapter, allChapters }: {
  book: Book; chapter: Chapter; allChapters: Chapter[]
}) {
  const [showSettings, setShowSettings] = useState(false)
  const [showEditor, setShowEditor] = useState(false)
  const [showToc, setShowToc] = useState(false)
  const [showBookMenu, setShowBookMenu] = useState(false)
  const [deletingBook, setDeletingBook] = useState(false)
  const [chapterData, setChapterData] = useState(chapter)
  const [settings, setSettings] = useState<ReaderSettings>(loadReaderSettings)

  // All chapters currently rendered (first chapter + loaded extras)
  const [loadedChapters, setLoadedChapters] = useState<Chapter[]>([chapter])
  const [loadingMore, setLoadingMore] = useState(false)
  const loadingRef = useRef(false)

  // Sentinel div at bottom — IntersectionObserver watches it
  const sentinelRef = useRef<HTMLDivElement>(null)

  // Track which chapter is currently in view (for breadcrumb + nav)
  const [activeIndex, setActiveIndex] = useState(chapter.index)
  const chapterRefs = useRef<Map<string, HTMLDivElement>>(new Map())

  // Auto-load initial 2 chapters
  useEffect(() => {
    const toLoad = allChapters.filter(c => c.index > chapter.index).slice(0, 2)
    if (toLoad.length === 0) return
    Promise.all(
      toLoad.map(c =>
        fetch(`/api/books/${book.id}/chapters/${c.id}`)
          .then(r => r.ok ? r.json() : null)
          .catch(() => null)
      )
    ).then(loaded => {
      const valid = loaded.filter(Boolean) as Chapter[]
      if (valid.length > 0) setLoadedChapters(prev => {
        const ids = new Set(prev.map(c => c.id))
        return [...prev, ...valid.filter(c => !ids.has(c.id))]
      })
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Load 2 more chapters
  const loadMore = useCallback(async () => {
    if (loadingRef.current) return
    const lastLoaded = loadedChapters[loadedChapters.length - 1]
    const toLoad = allChapters.filter(c => c.index > lastLoaded.index).slice(0, 2)
    if (toLoad.length === 0) return
    loadingRef.current = true
    setLoadingMore(true)
    try {
      const loaded = await Promise.all(
        toLoad.map(c =>
          fetch(`/api/books/${book.id}/chapters/${c.id}`)
            .then(r => r.ok ? r.json() : null)
            .catch(() => null)
        )
      )
      const valid = loaded.filter(Boolean) as Chapter[]
      if (valid.length > 0) setLoadedChapters(prev => {
        const ids = new Set(prev.map(c => c.id))
        return [...prev, ...valid.filter(c => !ids.has(c.id))]
      })
    } finally {
      loadingRef.current = false
      setLoadingMore(false)
    }
  }, [loadedChapters, allChapters, book.id])

  // IntersectionObserver on sentinel — trigger load when sentinel visible
  useEffect(() => {
    const el = sentinelRef.current
    if (!el) return
    const obs = new IntersectionObserver(
      entries => { if (entries[0].isIntersecting) loadMore() },
      { rootMargin: '400px' }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [loadMore])

  // IntersectionObserver on each chapter — track active chapter
  useEffect(() => {
    const obs = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const ch = loadedChapters.find(c => c.id === entry.target.getAttribute('data-chapter-id'))
            if (ch) setActiveIndex(ch.index)
          }
        })
      },
      { rootMargin: '-40% 0px -55% 0px' }
    )
    chapterRefs.current.forEach(el => obs.observe(el))
    return () => obs.disconnect()
  }, [loadedChapters])

  const activeChapter = loadedChapters.find(c => c.index === activeIndex) ?? loadedChapters[0]
  const prevChapter = allChapters.find(c => c.index === activeIndex - 1) ?? null
  const nextInList = loadedChapters.find(c => c.index === activeIndex + 1) ?? null
  const nextAvailable = allChapters.find(c => c.index === activeIndex + 1) ?? null

  // Scroll to chapter by id
  const scrollToChapter = useCallback((chId: string) => {
    const el = chapterRefs.current.get(chId)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  // Navigate to prev/next loaded chapter, or load+scroll if not loaded yet
  const goToPrev = useCallback(() => {
    if (!prevChapter) return
    const el = chapterRefs.current.get(prevChapter.id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      window.location.href = `/books/${book.id}/chapter/${prevChapter.id}`
    }
  }, [prevChapter, book.id])

  const goToNext = useCallback(async () => {
    if (!nextAvailable) return
    if (nextInList) {
      scrollToChapter(nextInList.id)
      return
    }
    // Not loaded yet — load it then scroll
    if (loadingRef.current) return
    loadingRef.current = true
    setLoadingMore(true)
    try {
      const res = await fetch(`/api/books/${book.id}/chapters/${nextAvailable.id}`)
      if (res.ok) {
        const ch = await res.json() as Chapter
        setLoadedChapters(prev => {
          const ids = new Set(prev.map(c => c.id))
          if (ids.has(ch.id)) return prev
          return [...prev, ch]
        })
        // Wait for DOM then scroll
        setTimeout(() => scrollToChapter(nextAvailable.id), 100)
      }
    } finally {
      loadingRef.current = false
      setLoadingMore(false)
    }
  }, [nextAvailable, nextInList, book.id, scrollToChapter])

  // Scroll to top on initial load
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [chapter.id])

  // Track reading progress
  useEffect(() => {
    incrementReadCount(book.id)
    saveReadingEntry({
      bookId: book.id, bookTitle: book.title,
      chapterId: chapter.id, chapterTitle: chapter.title,
      chapterIndex: chapter.index, totalChapters: allChapters.length,
      progress: 0,
    })
  }, [book.id, book.title, chapter.id, chapter.title, chapter.index, allChapters.length])

  // Scroll progress
  useEffect(() => {
    const handler = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight
      if (total > 0) updateScrollProgress(book.id, (window.scrollY / total) * 100)
    }
    window.addEventListener('scroll', handler, { passive: true })
    return () => window.removeEventListener('scroll', handler)
  }, [book.id])

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (showSettings || showToc) return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      if (e.key === 'ArrowLeft') goToPrev()
      if (e.key === 'ArrowRight') goToNext()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [goToPrev, goToNext, showSettings, showToc])

  const handleSettingsChange = useCallback((s: ReaderSettings) => setSettings(s), [])

  // Delete book
  const handleDeleteBook = useCallback(async () => {
    if (!confirm(`Xóa truyện "${book.title}"?\n\nToàn bộ chương sẽ bị xóa.`)) return
    setDeletingBook(true)
    setShowBookMenu(false)
    try {
      await fetch(`/api/books/${book.id}`, { method: 'DELETE' })
      window.location.href = '/'
    } catch {
      setDeletingBook(false)
    }
  }, [book.id, book.title])

  const bgCfg = BG_COLORS[settings.bgColor]
  const isDark = settings.bgColor === 'black'
  const fontStack = ['Roboto','Verdana','Tahoma','Patrick Hand','Dancing Script','Literata'].includes(settings.fontFamily)
    ? `'${settings.fontFamily}', sans-serif`
    : `'${settings.fontFamily}', 'Times New Roman', serif`

  const contentStyle: React.CSSProperties = {
    fontFamily: fontStack,
    fontSize: `${settings.fontSize}px`,
    lineHeight: `${settings.lineHeight}%`,
    color: bgCfg.text,
  }

  const lastLoaded = loadedChapters[loadedChapters.length - 1]
  const hasMore = lastLoaded && allChapters.some(c => c.index > lastLoaded.index)

  return (
    <>
      {showSettings && (
        <ReaderSettingsPanel
          onClose={() => setShowSettings(false)}
          onChange={handleSettingsChange}
        />
      )}

      {showEditor && (
        <ChapterEditor
          bookId={book.id}
          chapterId={chapterData.id}
          initialTitle={chapterData.title}
          onClose={() => setShowEditor(false)}
          onSaved={async () => {
            try {
              const res = await fetch(`/api/books/${book.id}/chapters/${chapterData.id}`)
              if (res.ok) {
                const fresh = await res.json()
                setChapterData(prev => ({ ...prev, title: fresh.title, content: fresh.content }))
                setLoadedChapters(prev => prev.map(c => c.id === fresh.id ? { ...c, ...fresh } : c))
              }
            } catch {}
          }}
        />
      )}

      {/* TOC overlay */}
      {showToc && (
        <div className={s.tocOverlay} onClick={e => e.target === e.currentTarget && setShowToc(false)}>
          <div className={s.tocPanel} style={isDark ? { background: '#1a2235', color: '#e0e8f0' } : {}}>
            <div className={s.tocHeader}>
              <span className={s.tocTitle}>Mục lục</span>
              <button className={s.tocClose} onClick={() => setShowToc(false)}>✕</button>
            </div>
            <div className={s.tocList}>
              {allChapters.map(ch => {
                const isLoaded = loadedChapters.some(lc => lc.id === ch.id)
                const isActive = ch.index === activeIndex
                return (
                  <button
                    key={ch.id}
                    className={`${s.tocItem} ${isActive ? s.tocActive : ''}`}
                    style={isDark ? { color: isActive ? '#7ecfa0' : '#c0d0e0' } : {}}
                    onClick={() => {
                      setShowToc(false)
                      if (isLoaded) {
                        setTimeout(() => scrollToChapter(ch.id), 50)
                      } else {
                        window.location.href = `/books/${book.id}/chapter/${ch.id}`
                      }
                    }}
                  >
                    <span className={s.tocIdx}>{ch.index + 1}.</span>
                    <span className={s.tocName}>{ch.title.normalize('NFC')}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      <div className={s.page} style={{ background: bgCfg.bg }}>
        {/* Breadcrumb */}
        <div className={s.bcBar} style={isDark ? { background: '#111827' } : {}}>
          <div className="container">
            <nav className={s.bc}>
              <Link href="/" className={s.bcLink}>⌂ Truyện</Link>
              <span className={s.bcSep}>/</span>
              <Link href={`/books/${book.id}`} className={s.bcLink}>{book.title.normalize('NFC')}</Link>
              <span className={s.bcSep}>/</span>
              <span className={s.bcCur}>{activeChapter.title.normalize('NFC')}</span>
            </nav>
          </div>
        </div>

        {/* Floating nav */}
        <div className={s.floatNav} style={isDark ? { background: 'rgba(20,30,48,0.92)', borderColor: 'rgba(255,255,255,0.12)' } : {}}>
          <button
            className={`${s.floatBtn} ${!prevChapter ? s.floatDisabled : ''}`}
            onClick={goToPrev}
            title="Chương trước"
            disabled={!prevChapter}
          >▲</button>
          <button
            className={s.floatBtn}
            onClick={() => setShowToc(v => !v)}
            title="Mục lục"
          >☰</button>
          <button
            className={`${s.floatBtn} ${!nextAvailable ? s.floatDisabled : ''}`}
            onClick={goToNext}
            title="Chương sau"
            disabled={!nextAvailable}
          >▼</button>
          <div className={s.floatSep} />
          <button
            className={s.floatBtn}
            onClick={() => setShowEditor(true)}
            title="Sửa chương đang đọc"
          >✏</button>
          <div className={s.floatBookMenuWrap}>
            <button
              className={`${s.floatBtn} ${s.floatDanger}`}
              onClick={() => setShowBookMenu(v => !v)}
              title="Tùy chọn truyện"
              disabled={deletingBook}
            >⋯</button>
            {showBookMenu && (
              <div className={s.floatBookMenu} style={isDark ? { background: '#1a2235', borderColor: 'rgba(255,255,255,0.12)', color: '#e0e8f0' } : {}}>
                <Link href={`/books/${book.id}`} className={s.bookMenuItem} onClick={() => setShowBookMenu(false)}>
                  📖 Mục lục truyện
                </Link>
                <Link href={`/admin/write?bookId=${book.id}`} className={s.bookMenuItem} onClick={() => setShowBookMenu(false)}>
                  ✏ Sửa thông tin
                </Link>
                <button className={`${s.bookMenuItem} ${s.bookMenuDel}`} onClick={handleDeleteBook}>
                  🗑 Xóa truyện
                </button>
              </div>
            )}
          </div>
          <button
            className={s.floatBtn}
            onClick={() => setShowSettings(true)}
            title="Cài đặt"
          >⚙</button>
        </div>

        <div className={s.readerWrap}>
          <div className={s.readerCard}>

            {/* Chapters */}
            {loadedChapters.map((ch, i) => (
              <div
                key={ch.id}
                data-chapter-id={ch.id}
                ref={el => {
                  if (el) chapterRefs.current.set(ch.id, el)
                  else chapterRefs.current.delete(ch.id)
                }}
                className={i > 0 ? s.extraChapter : undefined}
              >
                {i > 0 && <hr className={s.hr} style={isDark ? { borderColor: 'rgba(255,255,255,0.12)' } : {}} />}

                <div className={s.chHeader}>
                  {i === 0 && (
                    <h1 className={s.bookName} style={{ color: isDark ? '#7ecfa0' : undefined }}>
                      <Link href={`/books/${book.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                        {book.title.normalize('NFC').toUpperCase()}
                      </Link>
                    </h1>
                  )}
                  <p className={s.chTitle} style={{
                    color: isDark ? '#a0b8c0' : undefined,
                    fontFamily: "'Times New Roman', serif",
                    textRendering: 'optimizeLegibility',
                    WebkitFontSmoothing: 'antialiased',
                  }}>
                    {ch.title.normalize('NFC')}
                  </p>
                  <div className={s.ornament} style={{ color: isDark ? '#5a9d72' : undefined }}>— ✦ —</div>
                </div>

                <div
                  className={s.content}
                  style={contentStyle}
                  dangerouslySetInnerHTML={{ __html: (ch.content ?? '').normalize('NFC') }}
                />

                <p className={s.pos} style={{ color: isDark ? 'rgba(255,255,255,0.35)' : undefined }}>
                  Chương {ch.index + 1} / {allChapters.length}
                </p>
              </div>
            ))}

            {/* Loading indicator */}
            {loadingMore && (
              <p className={s.loadingMore} style={{ color: isDark ? 'rgba(255,255,255,0.4)' : undefined }}>
                Đang tải...
              </p>
            )}

            {/* Sentinel for IntersectionObserver */}
            {hasMore && <div ref={sentinelRef} style={{ height: 1 }} />}

            {/* End of book */}
            {!hasMore && !loadingMore && (
              <p className={s.endMark} style={{ color: isDark ? 'rgba(255,255,255,0.3)' : undefined }}>
                — Hết —
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
