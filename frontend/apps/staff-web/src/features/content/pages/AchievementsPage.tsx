import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge, Button, EmptyBlock, ErrorBlock, InputField, LoadingBlock, Modal } from '@english-center/ui'
import { getTodayIsoInVietnam } from '@english-center/utils'
import { cmsApi, formatAnonymizedStudentName } from '../api/cmsApi'
import type { ManagedAchievementRecord } from '../types/cms.types'
import { MediaUploadBox } from '@/shared/components/MediaUploadBox'
import { useUploadingMedia } from '../hooks/useUploadingMedia'
import type { MediaRef } from '@/shared/types/media.types'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'

import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getInitials } from '@/shared/utils/staffFormatters'
import { Plus } from 'lucide-react'

function AchievementThumbnail({ source, name }: { source?: string; name: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span aria-hidden="true" className="section-score grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border text-sm font-bold">
      {source && !failed
        ? <img src={source} alt="" className="size-full min-h-0 min-w-0 object-contain" onError={() => setFailed(true)} />
        : getInitials(name)}
    </span>
  )
}

export function AchievementsPage() {
  useDocumentTitle('Vinh danh học viên')
  const { can } = useStaffAuth()
  const cache = useQueryClient()
  const uploading = useUploadingMedia()
  const query = useQuery({ queryKey: ['staff', 'cms', 'achievements'], queryFn: cmsApi.listAchievements })
  const profiles = query.data ?? []
  const [editing, setEditing] = useState<ManagedAchievementRecord | 'new' | null>(null)
  const [image, setImage] = useState<MediaRef | null>(null)
  const [listeningScore, setListeningScore] = useState('')
  const [readingScore, setReadingScore] = useState('')
  const [error, setError] = useState('')
  const existing = editing && editing !== 'new' ? editing : null
  const parsedListening = listeningScore.trim() === '' ? NaN : Number(listeningScore)
  const parsedReading = readingScore.trim() === '' ? NaN : Number(readingScore)
  const computedTotal =
    Number.isFinite(parsedListening) && Number.isFinite(parsedReading)
      ? parsedListening + parsedReading
      : ''
  const save = useMutation({
    mutationFn: cmsApi.upsertAchievement,
    onSuccess: async () => {
      setEditing(null)
      await cache.invalidateQueries({ queryKey: ['staff', 'cms', 'achievements'] })
    },
  })
  function open(record: ManagedAchievementRecord | 'new') {
    setError('')
    save.reset()
    setImage(record !== 'new' && record.certificateImageUrl ? { id: record.id, kind: 'image', url: record.certificateImageUrl,
      fileName: record.studentFullName, mimeType: 'image/*', status: 'ready' } : null)
    setListeningScore(record !== 'new' && record.listeningScore != null ? String(record.listeningScore) : '')
    setReadingScore(record !== 'new' && record.readingScore != null ? String(record.readingScore) : '')
    setEditing(record)
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending || uploading) return
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    const year = String(data.get('year'))
    if (!name) { setError('Vui lòng nhập họ tên học viên.'); return }
    if (
      !Number.isInteger(parsedListening) || parsedListening < 5 || parsedListening > 495 || parsedListening % 5 !== 0 ||
      !Number.isInteger(parsedReading) || parsedReading < 5 || parsedReading > 495 || parsedReading % 5 !== 0
    ) {
      setError('Điểm Listening và Reading phải từ 5 đến 495, theo bước 5 điểm.')
      return
    }
    const status = String(data.get('status')) as ManagedAchievementRecord['status']
    const consent = data.has('consent')
    if (status === 'published' && !consent) {
      setError('Cần có sự đồng ý của học viên để xuất bản thành tích.')
      return
    }
    save.mutate({
      ...existing, studentFullName: name, examYear: Number(year),
      listeningScore: parsedListening, readingScore: parsedReading, status,
      anonymizeName: data.has('anonymous'), publicConsentGranted: consent,
      courseName: String(data.get('courseName') ?? '').trim(), shareQuote: String(data.get('quote') ?? '').trim(),
      certificateImageUrl: image?.url ?? '',
      publishedDate: existing?.publishedDate ?? getTodayIsoInVietnam(),
    })
  }
  return <ThemedSection as="section" theme="copper" className="space-y-3">
    <PageHeader title="Vinh danh học viên"
      badge={!query.isPending && <Badge className="section-count">{profiles.length} hồ sơ</Badge>}
      actions={can('achievements.create') &&
        <Button className="staff-action-shine" onClick={() => open('new')}><Plus size={16} />Thêm hồ sơ thành tích học viên</Button>} />
    {query.isPending && <LoadingBlock label="Đang tải hồ sơ…" />}
    {query.error && <ErrorBlock message={query.error.message} onRetry={() => void query.refetch()} />}
    {query.isSuccess && !profiles.length && <EmptyBlock title="Chưa có hồ sơ thành tích" />}
    {profiles.length > 0 && (
      <ul className="section-list overflow-hidden border">
        {profiles.map((profile) => {
          const name = formatAnonymizedStudentName(profile.studentFullName, !!profile.anonymizeName)
          return (
            <li key={profile.id} className="flex flex-wrap items-center gap-3 border-b px-4 py-3 last:border-0">
              <AchievementThumbnail key={profile.certificateImageUrl} source={profile.certificateImageUrl} name={name} />
              <div className="mr-auto min-w-0">
                <strong className="section-emphasis">{name}</strong>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                  <span>Năm {profile.examYear}</span>
                  <Badge className="section-score tabular-nums">TOEIC {profile.totalScore}</Badge>
                  {profile.listeningScore != null && profile.readingScore != null && (
                    <span className="text-xs font-semibold tabular-nums text-slate-500">
                      L {profile.listeningScore} · R {profile.readingScore}
                    </span>
                  )}
                </p>
              </div>
              <Badge tone={profile.status === 'published' ? 'success' : 'neutral'}>
                {{ published: 'Đã xuất bản', archived: 'Lưu trữ', draft: 'Bản nháp', hidden: 'Đã ẩn' }[profile.status]}
              </Badge>
              <div className="flex gap-2">
                {can('achievements.update') && <Button size="sm" variant="secondary" onClick={() => open(profile)}>Sửa</Button>}
                {can('achievements.update') && can('achievements.publish') && profile.publicConsentGranted !== false && (
                  <Button size="sm" variant="secondary" disabled={save.isPending} onClick={() => save.mutate({ ...profile,
                    status: profile.status === 'published' ? 'archived' : 'published' })}>
                    {profile.status === 'published' ? 'Lưu trữ' : 'Xuất bản'}
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    )}
    {save.error && !editing && <p role="alert">{save.error.message}</p>}
    <Modal open={!!editing} title={existing ? 'Sửa hồ sơ thành tích học viên' : 'Thêm hồ sơ thành tích học viên'}
      onClose={() => setEditing(null)} maxWidthClassName="max-w-xl">
      {editing && <form key={existing?.id ?? 'new'} className="space-y-4" onSubmit={submit}>
        <InputField id="achievement-name" label="Họ tên" name="name" required maxLength={150} defaultValue={existing?.studentFullName} />
        <InputField id="achievement-year" label="Năm dự thi" name="year" type="number" required min={2015}
          max={2100} defaultValue={existing ? existing.examYear : getTodayIsoInVietnam().slice(0, 4)} />
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <InputField
            id="achievement-listening"
            label="Điểm Listening"
            name="listeningScore"
            type="number"
            required
            min={5}
            max={495}
            step={5}
            value={listeningScore}
            onChange={(e) => setListeningScore(e.target.value)}
          />
          <InputField
            id="achievement-reading"
            label="Điểm Reading"
            name="readingScore"
            type="number"
            required
            min={5}
            max={495}
            step={5}
            value={readingScore}
            onChange={(e) => setReadingScore(e.target.value)}
          />
        </div>
        <InputField
          id="achievement-total"
          label="Tổng điểm đạt được (tự động tính)"
          name="score"
          type="number"
          readOnly
          value={computedTotal}
        />
        <InputField id="achievement-course" label="Khóa học" name="courseName" maxLength={160} defaultValue={existing?.courseName} />
        <InputField id="achievement-quote" label="Chia sẻ của học viên" name="quote" defaultValue={existing?.shareQuote} />
        <MediaUploadBox label="Ảnh chứng chỉ" category="ACHIEVEMENT" kind="image" value={image} onChange={setImage} />
        <label className="grid gap-1 text-sm font-medium">Trạng thái
          <select name="status" className="rounded-lg border border-slate-200 bg-white p-2" defaultValue={existing?.status ?? 'draft'}>
            <option value="draft">Bản nháp</option>
            {can('achievements.publish') && <option value="published">Đã xuất bản</option>}
            <option value="hidden">Đã ẩn</option>
            <option value="archived">Lưu trữ</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="anonymous" defaultChecked={existing?.anonymizeName} />Viết tắt tên học viên
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="consent" defaultChecked={existing?.publicConsentGranted ?? false} />
          Học viên đã đồng ý công khai thành tích
        </label>
        {(error || save.error) && <p role="alert">{error || save.error?.message}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setEditing(null)}>Hủy</Button>
          <Button type="submit" disabled={uploading} loading={save.isPending}>Lưu hồ sơ</Button></div>
      </form>}
    </Modal>
  </ThemedSection>
}
