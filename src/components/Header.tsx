'use client'
import React from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect, useRef } from 'react'
import { BookOpen, Library, Upload, Settings, Tag, ChevronDown, PenLine, User, LogIn } from 'lucide-react'
import s from './Header.module.css'

export default function Header() {
  const pathname = usePathname()
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<{ id: string; title: string; chapterCount: number }[]>([])
  const [genreOpen, setGenreOpen] = useState(false)
  const [genres, setGenres] = useState<string[]>([])
  const [username, setUsername] = useState<string | null>(null)
  const [showManageGenres, setShowManageGenres] = useState(false)
  const [genreItems, setGenreItems] = useState<{ id: string; name: string }[]>([])
  const [newGenreName, setNewGenreName] = useState('')
  const [editingGenre, setEditingGenre] = useState<{ id: string; name: string } | null>(null)
  const genreRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Load session và genres
  useEffect(() => {
    fetch('/api/genres').then(r => r.json()).then(setGenres).catch(() => {})
    fetch('/api/auth/me').then(r => r.json()).then(d => setUsername(d?.username ?? null)).catch(() => {})
  }, [pathname])

  const loadGenreItems = async () => {
    try {
      const r = await fetch('/api/genres/list')
      if (r.ok) setGenreItems(await r.json())
    } catch {}
  }

  useEffect(() => {
    if (showManageGenres) loadGenreItems()
  }, [showManageGenres])

  const handleAddGenre = async () => {
    if (!newGenreName.trim()) return
    await fetch('/api/genres', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: newGenreName.trim() }) })
    setNewGenreName('')
    loadGenreItems()
    fetch('/api/genres').then(r => r.json()).then(setGenres).catch(() => {})
  }

  const handleEditGenre = async () => {
    if (!editingGenre || !editingGenre.name.trim()) return
    await fetch('/api/genres', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: editingGenre.id, name: editingGenre.name.trim() }) })
    setEditingGenre(null)
    loadGenreItems()
    fetch('/api/genres').then(r => r.json()).then(setGenres).catch(() => {})
  }

  const handleDeleteGenre = async (id: string, name: string) => {
    if (!confirm(`Xóa thể loại "${name}"?`)) return
    await fetch('/api/genres', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
    loadGenreItems()
    fetch('/api/genres').then(r => r.json()).then(setGenres).catch(() => {})
  }

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (genreRef.current && !genreRef.current.contains(e.target as Node)) setGenreOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (!query.trim()) { setSuggestions([]); return }
    debounceRef.current = setTimeout(() => {
      fetch(`/api/books?q=${encodeURIComponent(query)}`).then(r => r.json()).then(setSuggestions).catch(() => {})
    }, 200)
  }, [query])

  const navItems: { href: string; label: string; icon: React.ReactNode; forceNew?: boolean }[] = [
    { href: '/', label: 'Thư viện', icon: <Library size={15} /> },
    { href: '/admin/import', label: 'Import', icon: <Upload size={15} /> },
    { href: '/admin/write', label: 'Viết', icon: <PenLine size={15} />, forceNew: true },
    { href: '/admin/books', label: 'Quản lý', icon: <Settings size={15} /> },
  ]

  return (
    <header className={s.header}>
      <div className={`container ${s.inner}`}>
        <Link href="/" className={s.logo}>
          <span className={s.logoIcon}><BookOpen size={22} strokeWidth={2.2} /></span>
          <span className={s.logoText}>TRUYỆN MỚI</span>
        </Link>

        <nav className={s.nav}>
          {navItems.map(item => (
            item.forceNew
              ? <button key={item.href}
                  className={`${s.navLink} ${pathname.startsWith(item.href) ? s.active : ''}`}
                  onClick={() => router.push(`${item.href}?t=${Date.now()}`)}
                >
                  {item.icon}<span>{item.label}</span>
                </button>
              : <Link key={item.href} href={item.href}
                  className={`${s.navLink} ${pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href)) ? s.active : ''}`}>
                  {item.icon}<span>{item.label}</span>
                </Link>
          ))}

          <div className={s.genreWrap} ref={genreRef}>
            <button className={`${s.navLink} ${genreOpen ? s.active : ''}`}
              onClick={() => setGenreOpen(v => !v)}>
              <Tag size={15} /><span>Thể loại</span>
              <ChevronDown size={12} style={{ transform: genreOpen ? 'rotate(180deg)' : 'none', transition: '0.2s' }} />
            </button>
            {genreOpen && (
              <div className={s.genreMenu}>
                <div className={s.genreMenuTitle}>Chọn thể loại</div>
                {genres.length === 0
                  ? <div className={s.genreEmpty}>Chưa có thể loại</div>
                  : genres.map(g => (
                      <button key={g} className={s.genreItem}
                        onClick={() => { router.push(`/?genre=${encodeURIComponent(g)}`); setGenreOpen(false) }}>
                        {g}
                      </button>
                    ))
                }
                <div className={s.genreManageRow}>
                  <button className={s.genreManageBtn} onClick={() => { setGenreOpen(false); setShowManageGenres(true) }}>
                    ⚙ Quản lý thể loại
                  </button>
                </div>
              </div>
            )}
          </div>
        </nav>

        {/* Search */}
        <div className={s.searchWrap}>
          <div className={s.searchBox}>
            <input className={s.searchInput} placeholder="Tìm tên truyện..."
              value={query} onChange={e => setQuery(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { setQuery(''); setSuggestions([]) } }} />
            <span className={s.searchIcon}>🔍</span>
          </div>
          {suggestions.length > 0 && (
            <div className={s.suggest}>
              {suggestions.map(b => (
                <button key={b.id} className={s.suggestItem}
                  onClick={() => { router.push(`/books/${b.id}`); setQuery(''); setSuggestions([]) }}>
                  <span className={s.suggestTitle}>{b.title}</span>
                  <span className={s.suggestMeta}>{b.chapterCount} chương</span>
                </button>
              ))}
            </div>
          )}
          {query && suggestions.length === 0 && (
            <div className={s.suggest}><div className={s.suggestEmpty}>Không tìm thấy</div></div>
          )}
        </div>

        {/* Auth button */}
        {username ? (
          <Link href="/profile" className={s.authBtn} title={`Tài khoản: ${username}`}>
            <User size={15} />
            <span className={s.authBtnText}>{username}</span>
          </Link>
        ) : (
          <Link href="/login" className={s.authBtn}>
            <LogIn size={15} />
            <span className={s.authBtnText}>Đăng nhập</span>
          </Link>
        )}
      </div>

      {/* Modal quản lý thể loại */}
      {showManageGenres && (
        <div className={s.mgOverlay} onClick={e => e.target === e.currentTarget && setShowManageGenres(false)}>
          <div className={s.mgPanel}>
            <div className={s.mgHeader}>
              <span className={s.mgTitle}>Quản lý thể loại</span>
              <button className={s.mgClose} onClick={() => setShowManageGenres(false)}>✕</button>
            </div>
            <div className={s.mgBody}>
              {/* Thêm mới */}
              <div className={s.mgAddRow}>
                <input className={s.mgInput} placeholder="Tên thể loại mới..." value={newGenreName}
                  onChange={e => setNewGenreName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleAddGenre()} />
                <button className={s.mgAddBtn} onClick={handleAddGenre}>+ Thêm</button>
              </div>
              {/* Danh sách */}
              <div className={s.mgList}>
                {genreItems.length === 0
                  ? <p className={s.mgEmpty}>Chưa có thể loại nào</p>
                  : genreItems.map(g => (
                    <div key={g.id} className={s.mgItem}>
                      {editingGenre?.id === g.id
                        ? <>
                            <input className={s.mgItemInput} value={editingGenre.name}
                              onChange={e => setEditingGenre({ ...editingGenre, name: e.target.value })}
                              onKeyDown={e => e.key === 'Enter' && handleEditGenre()}
                              autoFocus />
                            <button className={s.mgSaveBtn} onClick={handleEditGenre}>✓</button>
                            <button className={s.mgCancelBtn} onClick={() => setEditingGenre(null)}>✕</button>
                          </>
                        : <>
                            <span className={s.mgItemName}>{g.name}</span>
                            <button className={s.mgEditBtn} onClick={() => setEditingGenre(g)}>✏</button>
                            <button className={s.mgDelBtn} onClick={() => handleDeleteGenre(g.id, g.name)}>🗑</button>
                          </>
                      }
                    </div>
                  ))
                }
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
