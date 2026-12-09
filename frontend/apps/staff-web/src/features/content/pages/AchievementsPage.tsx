import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge, Button, EmptyBlock, ErrorBlock, InputField, LoadingBlock, Modal } from '@english-center/ui'
import { getTodayIsoInVietnam, slugifyVi } from '@english-center/utils'
import { cmsApi, formatAnonymizedStudentName } from '../api/cmsApi'
import type { ManagedAchievementRecord } from '../types/cms.types'
import { MediaUploadBox } from '@/shared/components/MediaUploadBox'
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
        ? <img src={source} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
        : getInitials(name)}
    </span>
  )
}

export function AchievementsPage() {
  useDocumentTitle('Vinh danh học viên')
  const { can } = useStaffAuth()
  const cache = useQueryClient()
  const query = useQuery({ queryKey: ['staff', 'cms', 'achievements'], queryFn: cmsApi.listAchievements })
  const profiles = query.data ?? []
  const [editing, setEditing] = useState<ManagedAchievementRecord | 'new' | null>(null)
  const [image, setImage] = useState<MediaRef | null>(null)
  const [error, setError] = useState('')
  const existing = editing && editing !== 'new' ? editing : null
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
    setEditing(record)
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    const year = String(data.get('year'))
    const score = String(data.get('score'))
    if (!image || !name) { setError('Vui lòng nhập họ tên và chọn ảnh học viên.'); return }
    save.mutate({
      ...existing, studentFullName: name, examYear: Number(year), totalScore: Number(score),
      slug: existing?.slug ?? (slugifyVi(name) || 'hoc-vien') + '-' + crypto.randomUUID(),
      certificateImageUrl: image.url, status: existing?.status ?? 'published',
      publishedDate: existing?.publishedDate ?? getTodayIsoInVietnam(),
      ...(existing && existing.totalScore !== Number(score) ? { listeningScore: undefined, readingScore: undefined } : {}),
    })
  }
  return <ThemedSection as="section" theme="copper" className="space-y-3">
    <PageHeader title="Vinh danh học viên"
      badge={!query.isPending && <Badge className="section-count">{profiles.length} hồ sơ</Badge>}
      actions={can('achievements.create') && can('achievements.publish') &&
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
                </p>
              </div>
              <Badge tone={profile.status === 'published' ? 'success' : 'neutral'}>
                {{ published: 'Đã xuất bản', archived: 'Lưu trữ', draft: 'Bản nháp', hidden: 'Đã ẩn' }[profile.status]}
              </Badge>
              <div className="flex gap-2">
                {can('achievements.update') && <Button size="sm" variant="secondary" onClick={() => open(profile)}>Sửa</Button>}
                {can('achievements.publish') && profile.publicConsentGranted !== false && (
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
        <InputField id="achievement-year" label="Năm dự thi" name="year" type="number" required min={1979}
          max={Number(getTodayIsoInVietnam().slice(0, 4))} defaultValue={existing ? existing.examYear : getTodayIsoInVietnam().slice(0, 4)} />
        <InputField id="achievement-total" label="Tổng điểm đạt được" name="score" type="number" required min={10} max={990} step={5}
          defaultValue={existing ? existing.totalScore : ''} />
        <MediaUploadBox label="Ảnh học viên" kind="image" fileOnly persistImage value={image} onChange={setImage} />
        {(error || save.error) && <p role="alert">{error || save.error?.message}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setEditing(null)}>Hủy</Button>
          <Button type="submit" loading={save.isPending}>Lưu hồ sơ</Button></div>
      </form>}
    </Modal>
  </ThemedSection>
}
