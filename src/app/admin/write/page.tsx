import WritePageClient from '@/components/pages/WritePage'

export default async function Page({ searchParams }: { searchParams: Promise<{ bookId?: string; t?: string }> }) {
  const { bookId, t } = await searchParams
  // key thay đổi khi bấm Viết mới → force remount component
  const key = bookId ?? `new-${t ?? '0'}`
  return <WritePageClient key={key} bookId={bookId} />
}
