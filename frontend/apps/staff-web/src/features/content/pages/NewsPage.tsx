import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import {
  Badge,
  Button,
  DataTable,
  DataTableCell,
  DataTableContainer,
  DataTableHead,
  DataTableHeaderCell,
  DataTableRow,
  EmptyBlock,
  ErrorBlock,
  InputField,
  LoadingBlock,
  Modal,
  Pagination,
  SelectField,
} from '@english-center/ui'
import {
  getTodayIsoInVietnam,
  matchText,
  paginate,
  toSafeHttpUrl,
} from '@english-center/utils'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { cmsApi } from '@/features/content/api/cmsApi'
import type {
  ManagedNewsRecord,
  NewsInput,
  NewsPublishStatus,
  StructuredContentBlock,
} from '@/features/content/types/cms.types'
import { hasPermission } from '@/services/permissions/permissions.config'
import { ActionGuard } from '@/app/guards/ActionGuard'
import { MediaUploadBox } from '@/shared/components/MediaUploadBox'
import { useUploadingMedia } from '../hooks/useUploadingMedia'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { useToast } from '@/shared/feedback/useToast'
import { createUniqueId } from '@/shared/utils/staffFormatters'

const NEWS_STATUS_META: Record<
  NewsPublishStatus,
  { label: string; tone: 'success' | 'info' | 'warning' | 'neutral' }
> = {
  draft: { label: 'Bản nháp', tone: 'warning' },
  published: { label: 'Đã xuất bản', tone: 'success' },
  archived: { label: 'Lưu trữ', tone: 'neutral' },
}

type NewsSortKey = 'date_desc' | 'updated_desc' | 'title_asc'

const PAGE_SIZE = 6

export function NewsPage() {
  useDocumentTitle('Tin tức & Thông báo')
  const { user } = useStaffAuth()
  const { notify } = useToast()
  const queryClient = useQueryClient()

  const uploading = useUploadingMedia()
  const canPublish = hasPermission(user, 'news.publish')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | NewsPublishStatus>('ALL')
  const [sortBy, setSortBy] = useState<NewsSortKey>('date_desc')
  const [page, setPage] = useState(1)

  const [previewTarget, setPreviewTarget] = useState<ManagedNewsRecord | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formState, setFormState] = useState<
    NewsInput
  >({
    slug: '',
    title: '',
    excerpt: '',
    category: 'Tin tức',
    thumbnailUrl: '',
    blocks: [{ id: 'blk-init', type: 'paragraph', text: '' }],
    status: canPublish ? 'published' : 'draft',
    publishedDate: getTodayIsoInVietnam(),
    authorName: user?.fullName ?? '',
  })

  const { data: newsList = [], isLoading, error, refetch } = useQuery({
    queryKey: ['staff', 'cms', 'news'],
    queryFn: () => cmsApi.listNews(),
  })

  const saveMutation = useMutation({
    mutationFn: (payload: NewsInput) =>
      cmsApi.upsertNews(payload),
    onSuccess: (saved, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'cms', 'news'] })
      setEditorOpen(false)
      notify({
        tone: 'success',
        title: vars.id ? 'Đã lưu bài viết tin tức' : 'Đã tạo bài tin tức mới',
        description: `${saved.title} (${NEWS_STATUS_META[saved.status].label})`,
      })
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu bài viết.')
    },
  })

  const quickStatusMutation = useMutation({
    mutationFn: ({ item, status }: { item: ManagedNewsRecord; status: NewsPublishStatus }) =>
      cmsApi.upsertNews({ ...item, status }),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'cms', 'news'] })
      notify({
        tone: 'success',
        title: 'Đã cập nhật trạng thái tin tức',
        description: `${saved.title} -> ${NEWS_STATUS_META[saved.status].label}`,
      })
    },
    onError: (err) => {
      notify({
        tone: 'error',
        title: 'Không thể cập nhật trạng thái',
        description: err instanceof Error ? err.message : 'Vui lòng mở trình biên tập kiểm tra.',
      })
    },
  })

  const sortedFiltered = useMemo(() => {
    const filtered = newsList.filter((n) => {
      if (statusFilter !== 'ALL' && n.status !== statusFilter) return false
      if (search.trim()) {
        return matchText(n.title, search)
      }
      return true
    })

    return [...filtered].sort((a, b) => {
      if (sortBy === 'title_asc') return a.title.localeCompare(b.title, 'vi')
      if (sortBy === 'updated_desc') return b.updatedAt.localeCompare(a.updatedAt)
      return b.publishedDate.localeCompare(a.publishedDate)
    })
  }, [newsList, statusFilter, search, sortBy])

  const paginated = useMemo(
    () => paginate(sortedFiltered, page, PAGE_SIZE),
    [sortedFiltered, page],
  )

  const openCreate = () => {
    setFormError(null)
    setFormState({
      slug: '',
      title: '',
      excerpt: '',
      category: 'Tin tức',
      thumbnailUrl: '',
      blocks: [{ id: createUniqueId('blk'), type: 'paragraph', text: '' }],
      status: canPublish ? 'published' : 'draft',
      publishedDate: getTodayIsoInVietnam(),
      authorName: user?.fullName ?? '',
    })
    setEditorOpen(true)
  }

  const openEdit = (record: ManagedNewsRecord) => {
    setFormError(null)
    setFormState(record)
    setEditorOpen(true)
  }

  const addBlock = (type: StructuredContentBlock['type']) => {
    const id = createUniqueId('blk')
    const newBlock: StructuredContentBlock =
      type === 'heading'
        ? { id, type: 'heading', text: '' }
        : type === 'paragraph'
          ? { id, type: 'paragraph', text: '' }
          : type === 'list'
            ? { id, type: 'list', items: [''] }
            : type === 'image'
              ? { id, type: 'image', src: '', alt: '', caption: '' }
              : { id, type: 'link', label: '', href: '' }

    setFormState((prev) => ({ ...prev, blocks: [...prev.blocks, newBlock] }))
  }

  const moveBlock = (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir
    if (targetIdx < 0 || targetIdx >= formState.blocks.length) return
    const next = [...formState.blocks]
    const currentItem = next[index]
    const swapItem = next[targetIdx]
    if (!currentItem || !swapItem) return
    next[index] = swapItem
    next[targetIdx] = currentItem
    setFormState((prev) => ({ ...prev, blocks: next }))
  }

  const handleSave = () => {
    if (!formState.title.trim()) {
      setFormError('Vui lòng nhập tiêu đề bài viết.')
      return
    }
    if (
      formState.thumbnailUrl.trim() &&
      !toSafeHttpUrl(formState.thumbnailUrl.trim())
    ) {
      setFormError('Vui lòng chọn ảnh đại diện hợp lệ từ máy.')
      return
    }
    if (formState.blocks.length === 0) {
      setFormError('Bài viết tin tức bắt buộc có ít nhất 1 khối nội dung.')
      return
    }
    for (const blk of formState.blocks) {
      if ((blk.type === 'heading' || blk.type === 'paragraph') && !blk.text.trim()) {
        setFormError('Không được để trống nội dung của khối Tiêu đề mục hoặc Đoạn văn.')
        return
      }
      if (blk.type === 'list' && blk.items.map((i) => i.trim()).filter(Boolean).length === 0) {
        setFormError('Khối Danh sách ý phải có ít nhất 1 dòng nội dung.')
        return
      }
      if (blk.type === 'link' && (!blk.label.trim() || !toSafeHttpUrl(blk.href.trim()))) {
        setFormError('Mọi khối Liên kết phải có nhãn hiển thị và URL an toàn http/https.')
        return
      }
      if (
        blk.type === 'image' &&
        (!blk.src.trim() ||
          !toSafeHttpUrl(blk.src.trim()))
      ) {
        setFormError('Khối Hình ảnh phải có đường dẫn URL ảnh hợp lệ.')
        return
      }
    }

    saveMutation.mutate({
      ...formState,
      excerpt: formState.blocks.find(block => block.type === 'paragraph')?.text?.slice(0, 250) ?? '',
      blocks: formState.blocks.map((blk) =>
        blk.type === 'list'
          ? { ...blk, items: blk.items.map((i) => i.trim()).filter(Boolean) }
          : blk,
      ),
    })
  }

  if (isLoading) return <LoadingBlock label="Đang tải bài viết tin tức..." />
  if (error) {
    return (
      <ErrorBlock
        message="Không thể tải danh sách tin tức."
        onRetry={() => {
          void refetch()
        }}
      />
    )
  }

  return (
    <ThemedSection theme="rose" className="space-y-5">
      <PageHeader
        title="Tin tức & Thông báo"
        badge={<Badge className="section-count">{newsList.length} bài tin</Badge>}
        actions={
          <ActionGuard permission="news.create">
            <Button className="staff-action-shine" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              <span>Soạn tin tức mới</span>
            </Button>
          </ActionGuard>
        }
      />

      <div className="staff-filter-panel grid grid-cols-1 gap-3 border p-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="sm:col-span-2">
          <InputField
            id="nw-search"
            label="Tìm kiếm bài tin"
            placeholder="Tìm theo tiêu đề bài viết…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>
        <SelectField
          id="nw-status"
          className="section-status-field"
          label="Trạng thái xuất bản"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'ALL' | NewsPublishStatus)
            setPage(1)
          }}
          options={[
            { value: 'ALL', label: 'Tất cả trạng thái' },
            { value: 'draft', label: 'Bản nháp' },
            { value: 'published', label: 'Đã xuất bản' },
            { value: 'archived', label: 'Lưu trữ' },
          ]}
        />
        <SelectField
          id="nw-sort"
          className="section-support-field"
          label="Sắp xếp"
          value={sortBy}
          onChange={(e) => {
            setSortBy(e.target.value as NewsSortKey)
            setPage(1)
          }}
          options={[
            { value: 'date_desc', label: 'Ngày đăng mới nhất' },
            { value: 'updated_desc', label: 'Cập nhật gần nhất' },
            { value: 'title_asc', label: 'Tiêu đề A -> Z' },
          ]}
        />
      </div>

      {paginated.items.length === 0 ? (
        <EmptyBlock title="Không có bài tin tức nào phù hợp" />
      ) : (
        <div className="space-y-3">
          <DataTableContainer>
            <DataTable>
              <DataTableHead>
                <tr>
                  <DataTableHeaderCell className="min-w-[240px]">
                    Bài viết
                  </DataTableHeaderCell>
                  <DataTableHeaderCell className="section-support-heading whitespace-nowrap">
                    Ngày đăng
                  </DataTableHeaderCell>
                  <DataTableHeaderCell className="section-status-heading whitespace-nowrap">
                    Trạng thái
                  </DataTableHeaderCell>
                  <DataTableHeaderCell className="text-right whitespace-nowrap">
                    Thao tác
                  </DataTableHeaderCell>
                </tr>
              </DataTableHead>
              <tbody>
                {paginated.items.map((item) => {
                  const st = NEWS_STATUS_META[item.status]
                  return (
                    <DataTableRow key={item.id}>
                      <DataTableCell>
                        <p className="section-emphasis font-bold">{item.title}</p>
                      </DataTableCell>
                      <DataTableCell className="section-support-text text-xs font-medium whitespace-nowrap">
                        {item.publishedDate}
                      </DataTableCell>
                      <DataTableCell className="whitespace-nowrap">
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </DataTableCell>
                      <DataTableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPreviewTarget(item)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Xem trước</span>
                          </Button>

                          <ActionGuard permission="news.update">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openEdit(item)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Biên tập</span>
                            </Button>
                          </ActionGuard>

                          <ActionGuard permission="news.publish">
                            {item.status !== 'published' && (
                              <Button
                                aria-label="Xuất bản ngay"
                                size="sm"
                                variant="ghost"
                                title="Xuất bản ngay"
                                onClick={() =>
                                  quickStatusMutation.mutate({ item, status: 'published' })
                                }
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#1F7A4C]" />
                              </Button>
                            )}
                            {item.status !== 'archived' && (
                              <Button
                                aria-label="Lưu trữ bài viết"
                                size="sm"
                                variant="ghost"
                                title="Lưu trữ bài viết"
                                onClick={() =>
                                  quickStatusMutation.mutate({ item, status: 'archived' })
                                }
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </ActionGuard>
                        </div>
                      </DataTableCell>
                    </DataTableRow>
                  )
                })}
              </tbody>
            </DataTable>
          </DataTableContainer>

          <Pagination
            page={paginated.page}
            totalPages={paginated.totalPages}
            onChange={setPage}
          />
        </div>
      )}

      {/* Modal Xem trước an toàn */}
      <Modal
        open={Boolean(previewTarget)}
        title="Xem trước bài tin tức trên Client Web"
        onClose={() => setPreviewTarget(null)}
        maxWidthClassName="max-w-2xl"
      >
        {previewTarget && (
          <article className="space-y-4 text-sm text-[#243B53]">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#64748B]">
                {previewTarget.publishedDate} • {previewTarget.authorName}
              </span>
            </div>
            <h1 className="text-xl font-extrabold text-[#243B53]">{previewTarget.title}</h1>
            {previewTarget.thumbnailUrl &&
              toSafeHttpUrl(previewTarget.thumbnailUrl) && (
                <img
                  src={previewTarget.thumbnailUrl}
                  alt={previewTarget.title}
                  className="max-h-60 w-full rounded-xl object-contain"
                />
              )}
            <p className="font-medium text-[#475569]">{previewTarget.excerpt}</p>
            <div className="space-y-3 border-t border-[#DCEAF3] pt-3">
              {previewTarget.blocks.map((blk) => {
                if (blk.type === 'heading') {
                  return (
                    <h2 key={blk.id} className="text-base font-bold text-[#2878B8]">
                      {blk.text}
                    </h2>
                  )
                }
                if (blk.type === 'paragraph') {
                  return (
                    <p key={blk.id} className="leading-relaxed">
                      {blk.text}
                    </p>
                  )
                }
                if (blk.type === 'list') {
                  return (
                    <ul key={blk.id} className="list-disc space-y-1 pl-5">
                      {blk.items.map((li) => (
                        <li key={li}>{li}</li>
                      ))}
                    </ul>
                  )
                }
                if (blk.type === 'image') {
                  const safeSrc = toSafeHttpUrl(blk.src)
                  return safeSrc ? (
                    <figure key={blk.id} className="space-y-1">
                      <img
                        src={safeSrc}
                        alt={blk.alt}
                        className="max-h-64 w-full rounded-xl object-contain"
                      />
                      {blk.caption && (
                        <figcaption className="text-center text-xs text-[#64748B]">
                          {blk.caption}
                        </figcaption>
                      )}
                    </figure>
                  ) : null
                }
                const safeHref = toSafeHttpUrl(blk.href)
                return safeHref ? (
                  <p key={blk.id}>
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#2878B8] underline"
                    >
                      {blk.label}
                    </a>
                  </p>
                ) : null
              })}
            </div>
          </article>
        )}
      </Modal>

      {/* Modal Biên tập khối có cấu trúc */}
      <Modal
        open={editorOpen}
        title={formState.id ? 'Biên tập bài tin tức' : 'Soạn bài tin tức mới'}
        onClose={() => setEditorOpen(false)}
        maxWidthClassName="max-w-3xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditorOpen(false)}>
              Hủy
            </Button>
            <Button onClick={handleSave} disabled={uploading} loading={saveMutation.isPending}>
              {formState.status === 'draft' ? 'Lưu bản nháp' : formState.id ? 'Lưu thay đổi' : 'Xuất bản'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FDECE9] px-3.5 py-2.5 text-xs font-semibold text-[#B93A2E]">
              {formError}
            </div>
          )}

          <div>
            <InputField
              id="nf-title"
              label="Tiêu đề bài viết"
              value={formState.title}
              onChange={(e) => setFormState({ ...formState, title: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField id="nf-status" label="Trạng thái" value={formState.status}
              onChange={e => setFormState({ ...formState, status: e.target.value as NewsPublishStatus })}
              options={Object.entries(NEWS_STATUS_META)
                .filter(([status]) => (status !== 'published' || canPublish) && (status !== 'archived' || !!formState.id))
                .map(([value, meta]) => ({ value, label: meta.label }))} />
            <InputField id="nf-category" label="Chuyên mục" value={formState.category} maxLength={80}
              onChange={e => setFormState({ ...formState, category: e.target.value })} />
          </div>
          <div>
            <MediaUploadBox
              category="NEWS"
              label="Ảnh đại diện"
              kind="image"
              value={
                formState.thumbnailUrl
                  ? {
                      id: 'nf-thumb',
                      kind: 'image',
                      fileName: 'news-thumbnail.jpg',
                      mimeType: 'image/jpeg',
                      url: formState.thumbnailUrl,
                      status: 'ready',
                    }
                  : null
              }
              onChange={(media) =>
                setFormState(current => ({ ...current, thumbnailUrl: media?.url ?? '' }))
              }
            />
          </div>

          {/* Structured Block Editor */}
          <div className="rounded-2xl border border-[#DCEAF3] bg-[#F8FBFD] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wide text-[#243B53]">
                Các khối nội dung bài viết ({formState.blocks.length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => addBlock('heading')}>
                  + Tiêu đề mục
                </Button>
                <Button size="sm" variant="secondary" onClick={() => addBlock('paragraph')}>
                  + Đoạn văn
                </Button>
                <Button size="sm" variant="secondary" onClick={() => addBlock('list')}>
                  + Danh sách ý
                </Button>
                <Button size="sm" variant="secondary" onClick={() => addBlock('image')}>
                  + Hình ảnh
                </Button>
                <Button size="sm" variant="secondary" onClick={() => addBlock('link')}>
                  + Liên kết an toàn
                </Button>
              </div>
            </div>

            <div className="mt-3 space-y-3">
              {formState.blocks.map((blk, idx) => (
                <div
                  key={blk.id}
                  className="rounded-xl border border-[#DCEAF3] bg-white p-3 shadow-2xs"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <Badge tone="info">
                      Khối #{idx + 1} – {blk.type.toUpperCase()}
                    </Badge>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveBlock(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Đưa khối lên"
                        data-action-variant="secondary"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBlock(idx, 1)}
                        disabled={idx === formState.blocks.length - 1}
                        aria-label="Đưa khối xuống"
                        data-action-variant="secondary"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={formState.blocks.length <= 1}
                        onClick={() =>
                          setFormState((prev) => ({
                            ...prev,
                            blocks: prev.blocks.filter((b) => b.id !== blk.id),
                          }))
                        }
                        aria-label="Xóa khối"
                        data-action-variant="danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {(blk.type === 'heading' || blk.type === 'paragraph') && (
                    <textarea
                      aria-label={blk.type === 'heading' ? 'Tiêu đề mục' : 'Đoạn văn'}
                      rows={blk.type === 'heading' ? 1 : 2}
                      value={blk.text}
                      onChange={(e) => {
                        const val = e.target.value
                        setFormState((prev) => ({
                          ...prev,
                          blocks: prev.blocks.map((b) =>
                            b.id === blk.id ? ({ ...b, text: val } as StructuredContentBlock) : b,
                          ),
                        }))
                      }}
                      className="w-full rounded-lg border border-[#DCEAF3] px-3 py-2 text-xs outline-none focus:border-[#75BDEB]"
                    />
                  )}

                  {blk.type === 'list' && (
                    <textarea
                      rows={3}
                      value={blk.items.join('\n')}
                      aria-label="Danh sách ý"
                      onChange={(e) => {
                        const items = e.target.value.split('\n')
                        setFormState((prev) => ({
                          ...prev,
                          blocks: prev.blocks.map((b) =>
                            b.id === blk.id ? { ...blk, items } : b,
                          ),
                        }))
                      }}
                      className="w-full rounded-lg border border-[#DCEAF3] px-3 py-2 text-xs outline-none focus:border-[#75BDEB]"
                    />
                  )}

                  {blk.type === 'image' && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <MediaUploadBox label="Ảnh nội dung" category="NEWS" kind="image"
                        value={blk.src ? { id: blk.id, kind: 'image', fileName: blk.alt || 'Ảnh nội dung',
                          url: blk.src, mimeType: 'image/*', status: 'ready' } : null}
                        onChange={media => setFormState(prev => ({ ...prev, blocks: prev.blocks.map(b =>
                          b.id === blk.id && b.type === 'image' ? { ...b, src: media?.url ?? '' } : b) }))}
                      />
                      <InputField
                        label="Chú thích ảnh"
                        value={blk.caption ?? ''}
                        onChange={(e) => {
                          const caption = e.target.value
                          setFormState((prev) => ({
                            ...prev,
                            blocks: prev.blocks.map((b) =>
                              b.id === blk.id ? { ...blk, caption } : b,
                            ),
                          }))
                        }}
                      />
                    </div>
                  )}

                  {blk.type === 'link' && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <InputField
                        label="Nhãn hiển thị"
                        value={blk.label}
                        onChange={(e) => {
                          const label = e.target.value
                          setFormState((prev) => ({
                            ...prev,
                            blocks: prev.blocks.map((b) =>
                              b.id === blk.id ? { ...blk, label } : b,
                            ),
                          }))
                        }}
                      />
                      <InputField
                        label="URL đích (https://...)"
                        value={blk.href}
                        onChange={(e) => {
                          const href = e.target.value
                          setFormState((prev) => ({
                            ...prev,
                            blocks: prev.blocks.map((b) =>
                              b.id === blk.id ? { ...blk, href } : b,
                            ),
                          }))
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </ThemedSection>
  )
}
