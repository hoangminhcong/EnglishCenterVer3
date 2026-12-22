import type { CourseDetails } from '@english-center/contracts'
import { CourseDetailsEditor } from './CourseDetailsEditor'
import { Promotions, TuitionCell } from './Promotions'
import { usePromotions } from '../api/promotionsApi'
import { readCourseDetails } from './courseDetailsForm'
import { coursesApi, type CourseStatus } from '../api/coursesApi'
import { matchText, slugifyVi } from '@english-center/utils'
import '@/styles/workflow.css'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import {
  rows,
  text,
  type Row,
} from '@/services/api/workflowData'
import {
  select,
  tabs,
  search,
  table,
  field,
  dialog,
  feedback,
  formSelect,
  formActions,
  choices,
  values,
  translated,
  courseStates,
  comboStates,
} from '@/shared/workflow'
export function CoursesPage() {
  const { can } = useStaffAuth()
  const [params, setParams] = useSearchParams()
  const [adding,setAdding] = useState(false)
  const tab = params.get('tab') === 'promotions' ? 'promotions' : params.get('tab') === 'combo' ? 'combo' : 'course',
    [q, setQ] = useState(''),
    [status, setStatus] = useState(''),
    [page, setPage] = useState(1),
    [item, setItem] = useState<Row | null>(null),
    [showDetails, setShowDetails] = useState(false),
    [order, setOrder] = useState<string[]>([]),
    [pick, setPick] = useState(''),
    [error, setError] = useState('')
  const combo = tab === 'combo',
    states = combo ? comboStates : courseStates
  const promo = tab === 'promotions'
  const programs = usePromotions(can('courses.view'))
  const prices = new Map(programs.data?.prices.map(p => [p.comboId ?? p.courseId, p.quote]))
  const catalog = useQuery({
    queryKey: ['staff', 'courses', 'catalog', 'details'],
    queryFn: () => coursesApi.listCourses(),
  })
  const combos = useQuery({
    queryKey: ['staff', 'course-combos'],
    queryFn: coursesApi.listCombos,
    enabled: combo || promo,
  })
  const options = catalog.data ?? []
  const comboRows = (combos.data ?? []).map((record) => ({ ...record,
    orderedCourses: record.courseIds.map((id) => options.find((c) => c.id === id) ?? { id, name: id }) }))
  const filtered: Row[] = (combo ? comboRows : options).filter((row) => matchText(row.name + ' ' + row.code, q) && (status === 'PROMO' ? prices.has(row.id) : !status || row.status === status))
  const data = filtered.slice((page - 1) * 25, page * 25)
  const cache = useQueryClient()
  const save = useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSuccess: async () => {
      await cache.invalidateQueries()
    },
  })
  const close = () => setItem(null)
  const open = (r: Row = {}, detail = false) => {
    setShowDetails(detail)
    setError('')
    setPick('')
    save.reset()
    setItem(r)
    setOrder(Array.isArray(r.courseIds) ? r.courseIds.map(String) : [])
  }
  const edit = Boolean(item && item.id)
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    const form = e.currentTarget
    const f = values(e)
    const invalid = form.querySelector<HTMLElement>(':invalid')
    if (invalid) {
      setShowDetails(Boolean(invalid.closest('[data-course-details]')))
      invalid.closest('details')?.setAttribute('open', '')
      requestAnimationFrame(() => form.reportValidity())
      return
    }
    if (combo && order.length < 2) {
      setError('Chọn ít nhất hai khóa khác nhau.')
      return
    }
    const minEntryScore = f.minEntryScore ? Number(f.minEntryScore) : null
    const passingScore = f.passingScore ? Number(f.passingScore) : null
    if (minEntryScore != null && passingScore != null && passingScore < minEntryScore) {
      setShowDetails(false)
      setError('Điểm đầu ra không được thấp hơn điểm đầu vào.')
      return
    }
    setError('')
    // Giữ phiên bản tại thời điểm mở form, kể cả khi danh sách được tải lại.
    const identity = edit ? { id: String(item?.id), version: Number(item?.version) } : {}
    const name = f.name.trim()
    if (!name) {
      setShowDetails(false)
      setError(combo ? 'Nhập tên combo.' : 'Nhập tên khóa học.')
      return
    }
    const status = f.status as CourseStatus
    save.mutate(
      async () => {
        if (combo) {
          return coursesApi.upsertCombo({
            ...identity, name, status, code: f.code.trim() || undefined,
            priceVnd: Number(f.priceVnd), courseIds: [...order],
          })
        }
        // Form mở từ phiên bản API cũ có thể thiếu nội dung đã lưu dù version vẫn khớp.
        if (edit && !item?.details) {
          const current = (await coursesApi.listCourses()).find((course) => course.id === item?.id)
          if (current?.details) {
            throw new Error('Khóa học đã có nội dung chưa tải vào form. Hãy sao chép phần vừa nhập và mở lại Sửa chi tiết để tránh ghi đè.')
          }
        }
        const suffix = crypto.randomUUID().slice(0, 8)
        const details = await readCourseDetails(form)
        const thumbnailUrl = (form.elements.namedItem('thumbnailUrl') as HTMLInputElement).value.trim()
        const saved = await coursesApi.upsertCourse({
          ...identity, name, status, thumbnailUrl, details, minEntryScore, passingScore,
          slug: f.slug.trim() || (slugifyVi(name).slice(0, 150).replace(/-+$/, '') || 'toeic') + '-' + suffix,
          code: f.code.trim() || 'KH-' + suffix,
          scheduleTitle: f.scheduleTitle.trim() || (edit ? '' : name),
          scheduleSubtitle: f.scheduleSubtitle,
          targetScoreLabel: f.targetScoreLabel,
          levelLabel: f.levelLabel,
          durationLabel: f.durationLabel,
          sessionsCount: Number(f.sessionsCount),
          listedTuitionVnd: Number(f.listedTuitionVnd),
          shortDescription: f.shortDescription,
          description: f.description,
          highlights: f.highlights.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
          isFeatured: f.isFeatured === 'on',
          displayOrder: Number(f.displayOrder),
        })
        if (!saved.details) {
          throw new Error('Máy chủ chưa xác nhận lưu trang chi tiết. Hãy sao chép nội dung trước khi đóng form và kiểm tra phiên bản backend.')
        }
        return saved
      },
      {
        onSuccess: close,
        onError: () => { void (combo ? combos : catalog).refetch() },
      },
    )
  }
  const move = (idx: number, by: number) => {
    const copy = [...order]
    ;[copy[idx], copy[idx + by]] = [copy[idx + by], copy[idx]]
    setOrder(copy)
  }
  return (
    <ThemedSection as="section" theme="green" className="wf course-admin">
      <PageHeader
        title="Quản lý khóa học TOEIC"
        badge={
          <span className="count-badge section-count">
            {promo ? programs.data?.items.length ?? 0 : filtered.length}{' '}
            {promo ? 'ưu đãi' : combo ? 'combo' : 'khóa học'}
          </span>
        }
        actions={
          <>
            <button className="primary staff-action-shine" disabled={!can('courses.create') || (combo && !catalog.data) || (promo && !programs.data)}
              onClick={() => promo ? setAdding(true) : open()}>
              + Thêm {promo ? 'ưu đãi' : combo ? 'combo' : 'khóa học'}
            </button>
          </>
        }
      />
      {tabs(
        [
          ['course', 'Khóa học'],
          ['combo', 'Combo khóa học'],
          ['promotions', 'Ưu đãi'],
        ],
        tab,
        (v) => {
          setParams(v === 'course' ? {} : { tab: v })
          setAdding(false)
          setPage(1)
          setQ('')
          setStatus('')
        },
      )}
      {promo ? <>
        {feedback(programs,catalog,combos)}
        {programs.data && <Promotions catalog={programs.data} courses={options} combos={comboRows}
          adding={adding} endAdd={()=>setAdding(false)} />}
      </> : <div key={tab} className="tab-panel">
        <div className="wf-bar staff-filter-panel">
          {search(
            combo ? 'Tìm tên combo' : 'Tìm tên khóa học',
            q,
            (v) => {
              setQ(v)
              setPage(1)
            },
            { icon: <Search size={16} aria-hidden="true" /> },
          )}
          {select(
            'Trạng thái',
            status,
            (v) => {
              setStatus(v)
              setPage(1)
            },
            [...states, ['PROMO', 'Đang có ưu đãi']],
            'Tất cả',
          )}
        </div>
        {combo ? feedback(catalog, combos) : feedback(catalog)}
        {table(
          combo
            ? [
                'Tên combo',
                'Lộ trình theo thứ tự',
                'Khóa xếp lớp đầu tiên',
                'Học phí',
                'Trạng thái',
                'Thao tác',
              ]
            : [
                'Tên khóa',
                'Điểm đầu vào',
                'Điểm đầu ra',
                'Số buổi',
                'Học phí niêm yết',
                'Trạng thái',
                'Thao tác',
              ],
          data.map((r) => {
            const parts = rows(r.orderedCourses)
            return {
              key: String(r.id),
              cells: [
                text(r, 'name'),
                ...(combo
                  ? [
                      parts.map((c) => text(c, 'name', 'courseName')).join(' → '),
                      text(parts[0] ?? {}, 'name', 'courseName') || text(r, 'firstCourseId'),
                      <TuitionCell key="price" price={r.priceVnd} quote={prices.get(String(r.id))}/>,
                    ]
                  : [
                      text(r, 'minEntryScore'),
                      text(r, 'passingScore'),
                      text(r, 'sessionsCount'),
                      <TuitionCell key="price" price={r.listedTuitionVnd} quote={prices.get(String(r.id))}/>,
                    ]),
                translated(text(r, 'status'), states),
                <div key="edit" className="wf-buttons">
                  <button disabled={!can('courses.update') || (combo && !catalog.data)} onClick={() => open(r)}>
                    Sửa
                  </button>
                  {!combo && (
                    <button disabled={!can('courses.update')} onClick={() => open(r, true)}>
                      Sửa chi tiết
                    </button>
                  )}
                </div>,
              ],
            }
          }),
        )}
        <div className="wf-pagination">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Trước
          </button>
          Trang {page}
          <button disabled={page * 25 >= filtered.length} onClick={() => setPage(page + 1)}>
            Sau
          </button>
        </div>
      </div>}
      {item &&
        dialog(
          edit && !combo ? 'Sửa khóa học · ' + text(item, 'name') : (edit ? 'Sửa ' : 'Thêm ') + (combo ? 'combo khóa học' : 'khóa học TOEIC'),
          close,
          <form onSubmit={submit} className="course-editor" noValidate>
            {!combo && tabs([
              ['general', 'Thông tin chung'],
              ['details', 'Trang chi tiết'],
            ], showDetails ? 'details' : 'general', (value) => setShowDetails(value === 'details'), 'Nội dung khóa học')}
            <div hidden={showDetails} inert={save.isPending}>
              <div className="wf-grid course-form">
                {field(combo ? 'Tên combo' : 'Tên khóa học', 'name', item.name, 'text', true, {
                  maxLength: combo ? 200 : 180,
                })}
                {field(combo ? 'Mã combo' : 'Mã khóa học', 'code', item.code, 'text', edit, {
                  maxLength: combo ? 60 : 40,
                  placeholder: 'Tự tạo nếu bỏ trống',
                })}
                {combo ? (
                  <>
                    {field('Học phí combo (VNĐ)', 'priceVnd', item.priceVnd, 'number', true, {
                      min: 0,
                    })}
                    {formSelect('Trạng thái', 'status', states, text(item, 'status') || 'ACTIVE', true)}
                    <div className="wf-wide combo-sequence">
                      {select(
                        'Chọn khóa',
                        pick,
                        setPick,
                        choices(
                          options.filter((c) => !order.includes(String(c.id))),
                          'id',
                          'name',
                        ),
                      )}
                      <button
                        type="button"
                        disabled={!pick}
                        onClick={() => {
                          setOrder([...order, pick])
                          setPick('')
                        }}
                      >
                        Thêm khóa vào combo
                      </button>
                      <ol>
                        {order.map((id, i) => (
                          <li key={id} className="wf-buttons">
                            {i + 1}. {text(options.find((c) => c.id === id) ?? {}, 'name') || id}{' '}
                            {i === 0 && '(Xếp lớp đầu tiên)'}{' '}
                            <button
                              type="button"
                              aria-label="Đưa lên"
                              disabled={i === 0}
                              onClick={() => move(i, -1)}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              aria-label="Đưa xuống"
                              disabled={i === order.length - 1}
                              onClick={() => move(i, 1)}
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => setOrder(order.filter((x) => x !== id))}
                            >
                              Gỡ
                            </button>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </>
                ) : (
                  <>
                    {field(
                      'Điểm đầu vào tối thiểu',
                      'minEntryScore',
                      item.minEntryScore,
                      'number',
                      false,
                      { min: 0, max: 990 },
                    )}
                    {field('Điểm đầu ra', 'passingScore', item.passingScore, 'number', false, {
                      min: 10,
                      max: 990,
                    })}
                    {field('Tổng số buổi', 'sessionsCount', item.sessionsCount, 'number', true, {
                      min: 1,
                    })}
                    {field(
                      'Học phí niêm yết (VNĐ)',
                      'listedTuitionVnd',
                      item.listedTuitionVnd,
                      'number',
                      true,
                      { min: 0 },
                    )}
                    {formSelect('Trạng thái', 'status', states, text(item, 'status') || 'DRAFT', true)}
                    {field('Đường dẫn (slug)', 'slug', item.slug, 'text', edit, {
                      maxLength: 160,
                      pattern: '[a-z0-9]+(-[a-z0-9]+)*',
                      title: 'Dùng chữ thường, số và dấu gạch ngang giữa các từ',
                      placeholder: 'Tự tạo theo tên khóa học',
                    })}
                    <label className="wf-field wf-wide">
                      Mô tả tóm tắt
                      <textarea
                        name="shortDescription"
                        defaultValue={text(item, 'shortDescription')}
                      />
                    </label>
                    <label className="wf-field wf-wide upload-field">
                      Ảnh đại diện khóa học (chọn tệp để thay ảnh hiện tại)
                      <input name="image" data-image-for="thumbnailUrl" type="file" accept="image/png,image/jpeg,image/webp,image/gif" />
                    </label>
                    {field('Đường dẫn ảnh', 'thumbnailUrl', item.thumbnailUrl)}
                    {field('Thứ tự hiển thị', 'displayOrder', item.displayOrder ?? 1, 'number', true, { min: 0 })}
                    <label className="wf-wide">
                      <input type="checkbox" name="isFeatured" defaultChecked={Boolean(item.isFeatured)} /> Khóa học nổi bật
                    </label>
                    <details className="wf-wide">
                      <summary>Thông tin lịch học và giới thiệu khóa học</summary>
                      <div className="wf-grid course-form">
                        {field('Tiêu đề lịch học', 'scheduleTitle', item.scheduleTitle, 'text', false, { maxLength: 180 })}
                        {field('Phụ đề lịch học', 'scheduleSubtitle', item.scheduleSubtitle, 'text', false, { maxLength: 240 })}
                        {field('Mục tiêu điểm', 'targetScoreLabel', item.targetScoreLabel, 'text', false, { maxLength: 120 })}
                        {field('Trình độ', 'levelLabel', item.levelLabel, 'text', false, { maxLength: 120 })}
                        {field('Thời lượng', 'durationLabel', item.durationLabel, 'text', false, { maxLength: 80 })}
                        <label className="wf-field wf-wide">
                          Mô tả chi tiết
                          <textarea name="description" defaultValue={text(item, 'description')} />
                        </label>
                        <label className="wf-field wf-wide">
                          Điểm nổi bật (mỗi dòng một ý)
                          <textarea name="highlights" defaultValue={Array.isArray(item.highlights) ? item.highlights.join('\n') : ''} />
                        </label>
                      </div>
                    </details>
                  </>
                )}
              </div>
            </div>
            {!combo && (
              <div hidden={!showDetails} data-course-details inert={save.isPending}>
                <CourseDetailsEditor details={item.details as CourseDetails | undefined} />
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            {feedback(save, catalog)}
            {formActions(
              close,
              save.isPending,
              edit ? 'Lưu thay đổi' : combo ? 'Tạo combo' : 'Tạo khóa học',
            )}
          </form>,
        )}
    </ThemedSection>
  )
}
