'use client'
import Link from 'next/link'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useState, useEffect, useCallback } from 'react'
import BookCover from '@/components/BookCover'
import { getReadingHistory, getTopReadBooks, type ReadingEntry } from '@/lib/readingProgress'
import { getFavorites, type FavoriteEntry } from '@/lib/favorites'
import s from './HomePage.module.css'

type Book = { id: string; title: string; author: string; genres: string[]; cover: string; chapterCount: number; createdAt: number; updatedAt: number }

function fmtTime(ts: number) {
  const d = Date.now() - ts
  if (d < 60000) return 'Vừa xong'
  if (d < 3600000) return `${Math.floor(d/60000)} phút trước`
  if (d < 86400000) return `${Math.floor(d/3600000)} giờ trước`
  return `${Math.floor(d/86400000)} ngày trước`
}

const PER_PAGE = 30
const SECTION_LIMIT = 5

export default function HomePage({ books, genre }: { books: Book[]; allBooks: Book[]; genre?: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  // Lấy page từ URL để giữ trang khi nhấn Back
  const urlPage = parseInt(searchParams.get('page') ?? '1', 10)
  const [page, setPageState] = useState(isNaN(urlPage) || urlPage < 1 ? 1 : urlPage)

  // Sync khi URL thay đổi (Back/Forward)
  useEffect(() => {
    const p = parseInt(searchParams.get('page') ?? '1', 10)
    setPageState(isNaN(p) || p < 1 ? 1 : p)
  }, [searchParams])

  // Đổi trang → cập nhật URL
  const setPage = useCallback((p: number) => {
    const params = new URLSearchParams(searchParams.toString())
    if (p <= 1) params.delete('page')
    else params.set('page', String(p))
    const qs = params.toString()
    router.push(pathname + (qs ? '?' + qs : ''), { scroll: false })
  }, [router, pathname, searchParams])

  const [readingList, setReadingList] = useState<ReadingEntry[]>([])
  const [topBooks, setTopBooks] = useState<{ book: Book; count: number }[]>([])
  const [favorites, setFavorites] = useState<FavoriteEntry[]>([])
  const [showAllReading, setShowAllReading] = useState(false)
  const [showAllTop, setShowAllTop] = useState(false)
  const [showAllFav, setShowAllFav] = useState(false)

  useEffect(() => {
    const history = getReadingHistory(50).filter(e => books.some(b => b.id === e.bookId))
    setReadingList(history)
    const topRaw = getTopReadBooks(20)
    const resolved = topRaw
      .map(({ bookId, count }) => ({ book: books.find(b => b.id === bookId), count }))
      .filter((r): r is { book: Book; count: number } => !!r.book)
    setTopBooks(resolved)
    const favs = getFavorites().filter(f => books.some(b => b.id === f.bookId))
    setFavorites(favs)
  }, [books])

  const totalPages = Math.max(1, Math.ceil(books.length / PER_PAGE))
  const paged = books.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  const visReading = showAllReading ? readingList : readingList.slice(0, SECTION_LIMIT)
  const visTop = showAllTop ? topBooks : topBooks.slice(0, SECTION_LIMIT)
  const visFav = showAllFav ? favorites : favorites.slice(0, SECTION_LIMIT)

  return (
    <div className={s.page}>
      <div className="container">

        {/* ══ TOP ROW ══ */}
        <div className={s.topRow}>

          {/* ── Đang đọc ── */}
          <section className={s.cardReading}>
            <div className={s.cardHeader}>
              <div className={s.cardLeft}>
                <span className={s.iconBoxReading}>🕐</span>
                <div>
                  <h2 className={s.cardTitle}>TRUYỆN ĐANG ĐỌC</h2>
                  <p className={s.cardSub}>Những truyện bạn vừa đọc gần đây</p>
                </div>
              </div>
              {readingList.length > SECTION_LIMIT && (
                <button className={s.seeMore} onClick={() => setShowAllReading(v => !v)}>
                  {showAllReading ? 'Thu gọn ←' : 'Xem thêm →'}
                </button>
              )}
            </div>
            <div className={s.listBody}>
              {visReading.length === 0 ? (
                <div className={s.empty}>
                  <p>Chưa có truyện đang đọc</p>
                  <button className={s.emptyBtn}
                    onClick={() => document.getElementById('sec-new')?.scrollIntoView({ behavior: 'smooth' })}>
                    Khám phá thư viện
                  </button>
                </div>
              ) : visReading.map(e => (
                <ReadingRow key={e.bookId} entry={e} navigate={router.push.bind(router)} />
              ))}
            </div>
          </section>

          {/* ── Đọc nhiều nhất ── */}
          <section className={s.cardPopular}>
            <div className={s.cardHeader}>
              <div className={s.cardLeft}>
                <span className={s.iconBoxPopular}>📊</span>
                <div>
                  <h2 className={s.cardTitle}>TRUYỆN ĐỌC NHIỀU NHẤT</h2>
                  <p className={s.cardSub}>Top những truyện được đọc nhiều nhất</p>
                </div>
              </div>
              {topBooks.length > SECTION_LIMIT && (
                <button className={s.seeMore} onClick={() => setShowAllTop(v => !v)}>
                  {showAllTop ? 'Thu gọn ←' : 'Xem thêm →'}
                </button>
              )}
            </div>
            <div className={s.listBody}>
              {visTop.length === 0 ? (
                <div className={s.empty}><p>Chưa có dữ liệu đọc</p></div>
              ) : visTop.map(({ book, count }, i) => (
                <PopularRow key={book.id} book={book} rank={i+1} count={count}
                  onClick={() => router.push(`/books/${book.id}`)} />
              ))}
            </div>
          </section>
        </div>

        {/* ══ YÊU THÍCH ══ */}
        {favorites.length > 0 && (
          <section className={s.sectionFav}>
            <div className={s.favHeader}>
              <div className={s.cardLeft}>
                <span className={s.iconBoxFav}>❤</span>
                <div>
                  <h2 className={s.cardTitle}>TRUYỆN YÊU THÍCH</h2>
                  <p className={s.cardSub}>Những truyện bạn đã đánh dấu yêu thích</p>
                </div>
              </div>
              {favorites.length > SECTION_LIMIT && (
                <button className={s.seeMore} onClick={() => setShowAllFav(v => !v)}>
                  {showAllFav ? 'Thu gọn ←' : `Xem thêm (${favorites.length}) →`}
                </button>
              )}
            </div>
            <div className={s.listBody}>
              {visFav.map(fav => (
                <FavRow key={fav.bookId} fav={fav} navigate={router.push.bind(router)} />
              ))}
            </div>
          </section>
        )}

        {/* ══ Mới nhất ══ */}
        <section className={s.sectionNew} id="sec-new">          <div className={s.newHeader}>
            <div className={s.newLeft}>
              <span className={s.newIcon}>📚</span>
              <div>
                <h2 className={s.newTitle}>
                  {genre ? `THỂ LOẠI: ${genre.toUpperCase()}` : 'TRUYỆN MỚI NHẤT'}
                </h2>
                <p className={s.newSub}>
                  {genre ? (
                    <>{books.length} truyện · <button onClick={() => router.push('/')} className={s.clearFilter}>✕ Xóa lọc</button></>
                  ) : 'Những truyện vừa được import gần đây'}
                </p>
              </div>
            </div>
            <div className={s.newRight}>
              <Link href="/admin/import" className={s.importBtn}>+ Import truyện</Link>
            </div>
          </div>

          {books.length === 0 ? (
            <div className={s.emptyFull}>
              <p className={s.emptyTitle}>Thư viện trống</p>
              <p className={s.emptySub}>Import file Word, EPUB để bắt đầu.</p>
              <Link href="/admin/import" className={s.importBtnLg}>Import ngay</Link>
            </div>
          ) : (
            <>
              <div className={s.tableHead}>
                <span/><span>TÊN TRUYỆN</span>
                <span>THỂ LOẠI</span><span>SỐ CHƯƠNG</span>
              </div>
              {paged.map((book, i) => (
                <div key={book.id} className={s.row} onClick={() => router.push(`/books/${book.id}`)}>
                  <span className={s.rCover}><BookCover title={book.title} cover={book.cover} size={40} radius={5} /></span>
                  <div className={s.rName}>
                    <span className={s.rTitle}>{book.title}</span>
                    {/* Mobile: chương + thời gian dưới tên */}
                    <div className={s.rMeta}>
                      <span className={s.rChap}>Chương {book.chapterCount}</span>
                      <span className={s.rDate}>{fmtTime(book.updatedAt)}</span>
                    </div>
                  </div>
                  {/* Desktop only columns */}
                  <span className={s.rGenre}>{book.genres.slice(0,2).join(', ') || '—'}</span>
                  <span className={s.rChapDesk}>Chương {book.chapterCount}</span>
                </div>
              ))}
              {totalPages > 1 && (
                <Pagination page={page} totalPages={totalPages} setPage={setPage} />
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}

// ── Reading row ──────────────────────────────────────────────
function ReadingRow({ entry, navigate }: { entry: ReadingEntry; navigate: (url: string) => void }) {
  const bookPct = entry.totalChapters > 0
    ? Math.min(100, Math.round(((entry.chapterIndex + 1) / entry.totalChapters) * 100)) : 0
  return (
    <div className={s.readingRow}>
      <BookCover title={entry.bookTitle} size={44} />
      <div className={s.readMeta}>
        <button className={s.readTitle} onClick={() => navigate(`/books/${entry.bookId}`)}>
          {entry.bookTitle}
        </button>
        <span className={s.readChap}>{entry.chapterTitle}</span>
        <div className={s.progWrap}>
          <div className={s.progBar}><div className={s.progFill} style={{ width: `${bookPct}%` }} /></div>
          <span className={s.progPct}>{bookPct}%</span>
        </div>
      </div>
      <button className={s.continueBtn} onClick={() => navigate(`/books/${entry.bookId}/chapter/${entry.chapterId}`)}>
        Đọc tiếp
      </button>
    </div>
  )
}

// ── Popular row ─────────────────────────────────────────────
function PopularRow({ book, rank, count, onClick }: { book: Book; rank: number; count: number; onClick: () => void }) {
  void count
  return (
    <div className={s.popularRow} onClick={onClick}>
      <BookCover title={book.title} cover={book.cover} size={44} />
      <div className={s.popMeta}>
        <span className={s.popTitle}>{book.title}</span>
        {book.genres.length > 0 && <span className={s.popGenres}>{book.genres.slice(0,2).join(' · ')}</span>}
      </div>
      <span className={s.popCount}>🔥 {book.chapterCount} chương</span>
    </div>
  )
}

// ── Favorite row ─────────────────────────────────────────────
function FavRow({ fav, navigate }: { fav: FavoriteEntry; navigate: (url: string) => void }) {
  return (
    <div className={s.favRow} onClick={() => navigate(`/books/${fav.bookId}`)}>
      <BookCover title={fav.bookTitle} cover={fav.cover} size={44} />
      <div className={s.favMeta}>
        <span className={s.favTitle}>{fav.bookTitle}</span>
        <span className={s.favCount}>{fav.chapterCount} chương</span>
      </div>
      <button
        className={s.favReadBtn}
        onClick={e => { e.stopPropagation(); navigate(`/books/${fav.bookId}`) }}
      >
        Đọc ngay
      </button>
    </div>
  )
}

// ── Pagination ───────────────────────────────────────────────
function Pagination({ page, totalPages, setPage }: { page: number; totalPages: number; setPage: (p: number) => void }) {
  const [input, setInput] = useState('')

  const WING = 2
  const pages: (number | '...')[] = []
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || (i >= page - WING && i <= page + WING)) {
      pages.push(i)
    } else if (pages[pages.length - 1] !== '...') {
      pages.push('...')
    }
  }

  const go = () => {
    const n = parseInt(input, 10)
    if (!isNaN(n) && n >= 1 && n <= totalPages) { setPage(n); setInput('') }
  }

  return (
    <div className={s.pagination}>
      <button className={s.pageBtn} disabled={page === 1} onClick={() => setPage(1)} title="Trang đầu">«</button>
      <button className={s.pageBtn} disabled={page === 1} onClick={() => setPage(page - 1)} title="Trang trước">‹</button>
      {pages.map((p, i) =>
        p === '...'
          ? <span key={`e${i}`} className={s.pageDots}>…</span>
          : <button key={p} className={`${s.pageBtn} ${p === page ? s.pageBtnActive : ''}`} onClick={() => setPage(p as number)}>{p}</button>
      )}
      <button className={s.pageBtn} disabled={page === totalPages} onClick={() => setPage(page + 1)} title="Trang sau">›</button>
      <button className={s.pageBtn} disabled={page === totalPages} onClick={() => setPage(totalPages)} title="Trang cuối">»</button>
      <input
        className={s.pageInput}
        type="number"
        min={1}
        max={totalPages}
        value={input}
        onChange={e => setInput(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && go()}
        placeholder="Tr..."
      />
      <button className={s.pageGoBtn} onClick={go}>Go</button>
    </div>
  )
}