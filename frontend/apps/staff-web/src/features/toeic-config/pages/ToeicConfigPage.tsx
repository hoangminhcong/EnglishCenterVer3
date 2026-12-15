import { tabs } from '@/shared/workflow'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Eye, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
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
} from '@english-center/ui'
import { getTodayIsoInVietnam } from '@english-center/utils'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import {
  buildStandardToeicConversionRows,
  toeicConfigApi,
} from '@/features/toeic-config/api/toeicConfigApi'
import type {
  ScoreConversionTableVersion,
  VerifiedConversionRow,
} from '@/features/toeic-config/types/toeicConfig.types'
import { ActionGuard } from '@/app/guards/ActionGuard'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { ConfirmDialog } from '@/shared/feedback/ConfirmDialog'
import { useToast } from '@/shared/feedback/useToast'

export function ToeicConfigPage() {
  useDocumentTitle('Cấu hình TOEIC')
  const { notify } = useToast()
  const queryClient = useQueryClient()

  const [activateConvTarget, setActivateConvTarget] =
    useState<ScoreConversionTableVersion | null>(null)
  const [deleteConvTarget, setDeleteConvTarget] =
    useState<ScoreConversionTableVersion | null>(null)
  const [inspectConvTarget, setInspectConvTarget] =
    useState<ScoreConversionTableVersion | null>(null)
  const [inspectConvView, setInspectConvView] = useState<'listening' | 'reading' | 'both'>(
    'listening',
  )

  const [convModalOpen, setConvModalOpen] = useState(false)
  const [convError, setConvError] = useState<string | null>(null)
  const [convForm, setConvForm] = useState<{
    id?: string
    title: string
    effectiveFrom: string
    rows: VerifiedConversionRow[]
  }>({
    title: '',
    effectiveFrom: getTodayIsoInVietnam(),
    rows: buildStandardToeicConversionRows(),
  })

  const {
    data: conversions = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['staff', 'toeic-conversions'],
    queryFn: () => toeicConfigApi.listConversionTables(),
  })

  const saveConvMutation = useMutation({
    mutationFn: () => {
      if (convForm.id) {
        return toeicConfigApi.updateConversionTable(convForm.id, {
          title: convForm.title,
          effectiveFrom: convForm.effectiveFrom,
          rows: convForm.rows,
        })
      }
      return toeicConfigApi.registerVerifiedConversionTable({
        versionCode: '',
        title: convForm.title,
        scaleVersionId: '',
        verifiedSourceUrlOrCitation: '',
        effectiveFrom: convForm.effectiveFrom,
        status: 'draft',
        rows: convForm.rows,
      })
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'toeic-conversions'] })
      setConvModalOpen(false)
      notify({
        tone: 'success',
        title: convForm.id
          ? 'Đã cập nhật bảng quy đổi điểm TOEIC'
          : 'Đã tạo bảng quy đổi điểm TOEIC',
        description: saved.title,
      })
    },
    onError: (err) => {
      setConvError(err instanceof Error ? err.message : 'Không thể lưu bảng quy đổi.')
    },
  })

  const activateConvMutation = useMutation({
    mutationFn: (id: string) => toeicConfigApi.activateConversionTable(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'toeic-conversions'] })
      setActivateConvTarget(null)
      notify({
        tone: 'success',
        title: 'Đã kích hoạt bảng quy đổi điểm TOEIC',
        description: 'Bảng áp dụng trước đó (nếu có) đã được chuyển sang trạng thái Đã lưu trữ.',
      })
    },
    onError: (err) => {
      setActivateConvTarget(null)
      notify({
        tone: 'error',
        title: 'Không thể kích hoạt bảng quy đổi',
        description: err instanceof Error ? err.message : 'Vui lòng kiểm tra lại cấu hình.',
      })
    },
  })

  const deleteConvMutation = useMutation({
    mutationFn: (id: string) => toeicConfigApi.deleteConversionTable(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'toeic-conversions'] })
      setDeleteConvTarget(null)
      notify({
        tone: 'success',
        title: 'Đã xóa bảng quy đổi điểm TOEIC',
      })
    },
    onError: (err) => {
      setDeleteConvTarget(null)
      notify({
        tone: 'error',
        title: 'Không thể xóa bảng quy đổi',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    },
  })

  const openCreateModal = () => {
    setConvError(null)
    setConvForm({
      title: '',
      effectiveFrom: getTodayIsoInVietnam(),
      rows: buildStandardToeicConversionRows(),
    })
    setConvModalOpen(true)
  }

  const openEditModal = (cv: ScoreConversionTableVersion) => {
    setConvError(null)
    setConvForm({
      id: cv.id,
      title: cv.title,
      effectiveFrom: cv.effectiveFrom,
      rows: cv.rows.map((row) => ({ ...row })),
    })
    setConvModalOpen(true)
  }

  if (isLoading) return <LoadingBlock label="Đang tải cấu hình bảng quy đổi điểm TOEIC..." />
  if (error) {
    return (
      <ErrorBlock
        message="Không thể tải cấu hình bảng quy đổi điểm TOEIC."
        onRetry={() => {
          void refetch()
        }}
      />
    )
  }

  return (
    <ThemedSection theme="amber" className="space-y-5">
      <PageHeader
        title="Bảng quy đổi điểm TOEIC"
        badge={<Badge className="section-count">{conversions.length} bảng</Badge>}
        actions={
          <ActionGuard permission="toeic_config.create">
            <Button className="staff-action-shine" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              <span>Tạo bảng quy đổi điểm</span>
            </Button>
          </ActionGuard>
        }
      />

      {conversions.length === 0 ? (
        <EmptyBlock title="Chưa có bảng quy đổi điểm TOEIC" />
      ) : (
        <DataTableContainer>
          <DataTable>
            <DataTableHead>
              <tr>
                <DataTableHeaderCell className="whitespace-nowrap">
                  Tên bảng
                </DataTableHeaderCell>
                <DataTableHeaderCell className="whitespace-nowrap">
                  Ngày hiệu lực
                </DataTableHeaderCell>
                <DataTableHeaderCell className="section-status-heading whitespace-nowrap">
                  Trạng thái
                </DataTableHeaderCell>
                <DataTableHeaderCell className="whitespace-nowrap text-right">
                  Thao tác
                </DataTableHeaderCell>
              </tr>
            </DataTableHead>
            <tbody>
              {conversions.map((cv) => (
                <DataTableRow key={cv.id}>
                  <DataTableCell>
                    <p className="section-emphasis font-bold">{cv.title}</p>
                  </DataTableCell>
                  <DataTableCell className="whitespace-nowrap text-xs">
                    {cv.effectiveFrom}
                  </DataTableCell>
                  <DataTableCell className="whitespace-nowrap">
                    <Badge
                      tone={
                        cv.status === 'active'
                          ? 'success'
                          : cv.status === 'draft'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {cv.status === 'active'
                        ? 'Đang áp dụng'
                        : cv.status === 'draft'
                          ? 'Dự thảo'
                          : 'Đã lưu trữ'}
                    </Badge>
                  </DataTableCell>
                  <DataTableCell className="whitespace-nowrap text-right">
                    <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setInspectConvView('listening')
                          setInspectConvTarget(cv)
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Chi tiết</span>
                      </Button>

                      <ActionGuard permission="toeic_config.update">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => openEditModal(cv)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Sửa</span>
                        </Button>
                      </ActionGuard>

                      <ActionGuard permission="toeic_config.activate">
                        {cv.status !== 'active' && (
                          <Button size="sm" onClick={() => setActivateConvTarget(cv)}>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Kích hoạt</span>
                          </Button>
                        )}
                      </ActionGuard>

                      <ActionGuard permission="toeic_config.update">
                        <Button
                          size="sm"
                          variant="danger"
                          aria-label={`Xóa ${cv.title}`}
                          onClick={() => setDeleteConvTarget(cv)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Xóa</span>
                        </Button>
                      </ActionGuard>
                    </div>
                  </DataTableCell>
                </DataTableRow>
              ))}
            </tbody>
          </DataTable>
        </DataTableContainer>
      )}

      {/* Modal tạo / sửa bảng quy đổi theo chuẩn 0–100 câu đúng */}
      <Modal
        open={convModalOpen}
        title={convForm.id ? 'Sửa Bảng quy đổi điểm TOEIC' : 'Tạo Bảng quy đổi điểm TOEIC'}
        onClose={() => setConvModalOpen(false)}
        maxWidthClassName="max-w-3xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConvModalOpen(false)}>
              Hủy
            </Button>
            <Button
              loading={saveConvMutation.isPending}
              onClick={() => saveConvMutation.mutate()}
            >
              {convForm.id ? 'Lưu thay đổi' : 'Lưu bảng quy đổi'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {convError && (
            <div className="rounded-xl bg-[#FDECE9] p-3 text-xs font-semibold text-[#B93A2E]">
              {convError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <InputField
              label="Tên bảng"
              value={convForm.title}
              onChange={(e) => setConvForm({ ...convForm, title: e.target.value })}
            />
            <InputField
              label="Ngày bắt đầu hiệu lực"
              type="date"
              value={convForm.effectiveFrom}
              onChange={(e) => setConvForm({ ...convForm, effectiveFrom: e.target.value })}
            />
          </div>

          <div className="space-y-3 rounded-2xl border border-[#DCEAF3] bg-[#F8FBFD] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase text-[#243B53]">
                Bảng quy đổi chuẩn Listening & Reading (0–100 câu đúng)
              </p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setConvForm((prev) => ({
                    ...prev,
                    rows: buildStandardToeicConversionRows(),
                  }))
                }
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Khôi phục chuẩn 0–100</span>
              </Button>
            </div>

            <div className="max-h-80 overflow-y-auto rounded-xl border border-[#DCEAF3] bg-white">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-[#F1F5F9] text-[#243B53]">
                  <tr>
                    <th className="px-3 py-2 text-left font-bold">Số câu đúng</th>
                    <th className="px-3 py-2 text-left font-bold">Điểm Listening (5–495)</th>
                    <th className="px-3 py-2 text-left font-bold">Điểm Reading (5–495)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF4F8]">
                  {convForm.rows.map((row, idx) => (
                    <tr key={`conv-edit-${row.rawCorrectCount ?? idx}`}>
                      <td className="px-3 py-1.5 font-bold text-[#243B53]">
                        {row.rawCorrectCount ?? idx}
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          min={5}
                          max={495}
                          step={5}
                          aria-label={`Điểm Listening cho ${row.rawCorrectCount ?? idx} câu đúng`}
                          value={row.listeningScaledScore}
                          onChange={(e) => {
                            const lc = Math.min(495, Math.max(5, Number(e.target.value) || 5))
                            setConvForm((prev) => ({
                              ...prev,
                              rows: prev.rows.map((r, i) =>
                                i === idx ? { ...r, listeningScaledScore: lc } : r,
                              ),
                            }))
                          }}
                          className="w-24 rounded-lg border border-[#DCEAF3] px-2 py-1 text-xs font-semibold outline-none focus:border-[#75BDEB]"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          min={5}
                          max={495}
                          step={5}
                          aria-label={`Điểm Reading cho ${row.rawCorrectCount ?? idx} câu đúng`}
                          value={row.readingScaledScore}
                          onChange={(e) => {
                            const rc = Math.min(495, Math.max(5, Number(e.target.value) || 5))
                            setConvForm((prev) => ({
                              ...prev,
                              rows: prev.rows.map((r, i) =>
                                i === idx ? { ...r, readingScaledScore: rc } : r,
                              ),
                            }))
                          }}
                          className="w-24 rounded-lg border border-[#DCEAF3] px-2 py-1 text-xs font-semibold outline-none focus:border-[#75BDEB]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal xem chi tiết các dòng của Bảng quy đổi theo chuẩn 2 bảng Listening & Reading */}
      <Modal
        open={Boolean(inspectConvTarget)}
        title={inspectConvTarget ? inspectConvTarget.title : ''}
        onClose={() => setInspectConvTarget(null)}
        maxWidthClassName="max-w-4xl"
        footer={<Button onClick={() => setInspectConvTarget(null)}>Đóng</Button>}
      >
        {inspectConvTarget && (() => {
          const orderedRows = [...inspectConvTarget.rows].sort(
            (a, b) => (a.rawCorrectCount ?? 0) - (b.rawCorrectCount ?? 0),
          )
          const columns = [
            orderedRows.slice(0, 25),
            orderedRows.slice(25, 50),
            orderedRows.slice(50, 75),
            orderedRows.slice(75, 101),
          ]
          const maxRowsPerCol = Math.max(...columns.map((col) => col.length))
          return (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {tabs(
                  [
                    ['listening', 'Thang điểm Listening'],
                    ['reading', 'Thang điểm Reading'],
                    ['both', 'Bảng tổng hợp LC & RC'],
                  ],
                  inspectConvView,
                  setInspectConvView,
                  'Chế độ xem bảng quy đổi',
                )}
                <span className="font-semibold text-[#243B53]">
                  Hiệu lực từ: {inspectConvTarget.effectiveFrom}
                </span>
              </div>

              {inspectConvView === 'both' ? (
                <div className="max-h-[60vh] overflow-y-auto">
                  <DataTableContainer>
                    <DataTable>
                      <DataTableHead>
                        <tr>
                          <DataTableHeaderCell className="whitespace-nowrap">
                            Số câu trả lời đúng
                          </DataTableHeaderCell>
                          <DataTableHeaderCell className="whitespace-nowrap text-right">
                            Điểm Listening
                          </DataTableHeaderCell>
                          <DataTableHeaderCell className="whitespace-nowrap text-right">
                            Điểm Reading
                          </DataTableHeaderCell>
                        </tr>
                      </DataTableHead>
                      <tbody>
                        {orderedRows.map((row, idx) => (
                          <DataTableRow key={`${row.rawCorrectCount ?? idx}`}>
                            <DataTableCell className="whitespace-nowrap font-semibold">
                              {row.rawCorrectCount ?? idx}
                            </DataTableCell>
                            <DataTableCell className="whitespace-nowrap text-right font-bold text-[#2878B8]">
                              {row.listeningScaledScore}
                            </DataTableCell>
                            <DataTableCell className="whitespace-nowrap text-right font-bold text-[#1F7A4C]">
                              {row.readingScaledScore}
                            </DataTableCell>
                          </DataTableRow>
                        ))}
                      </tbody>
                    </DataTable>
                  </DataTableContainer>
                </div>
              ) : (
                <div className="max-h-[60vh] overflow-auto rounded-xl border border-[#DCEAF3]">
                  <table className="w-full border-collapse text-center text-xs">
                    <thead className="sticky top-0 bg-[#EBF5FB] text-[#243B53]">
                      <tr>
                        {[0, 1, 2, 3].map((colIdx) => (
                          <th
                            key={`h-raw-${colIdx}`}
                            colSpan={2}
                            className="border-b border-r border-[#DCEAF3] px-2 py-2 font-bold last:border-r-0"
                          >
                            <div className="grid grid-cols-2 gap-1">
                              <span>Số câu đúng</span>
                              <span>Điểm ước tính</span>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: maxRowsPerCol }, (_, rowIdx) => (
                        <tr
                          key={`grid-row-${rowIdx}`}
                          className="border-b border-[#EEF4F8] last:border-b-0"
                        >
                          {columns.map((col, colIdx) => {
                            const item = col[rowIdx]
                            const score = item
                              ? inspectConvView === 'listening'
                                ? item.listeningScaledScore
                                : item.readingScaledScore
                              : null
                            return (
                              <td
                                key={`cell-${colIdx}-${rowIdx}`}
                                colSpan={2}
                                className="border-r border-[#DCEAF3] p-0 last:border-r-0"
                              >
                                <div className="grid grid-cols-2">
                                  <span className="bg-[#D6ECFA] px-2 py-1 font-bold text-[#1E293B]">
                                    {item ? (item.rawCorrectCount ?? '') : ''}
                                  </span>
                                  <span
                                    className={`px-2 py-1 font-bold ${
                                      inspectConvView === 'listening'
                                        ? 'text-[#2878B8]'
                                        : 'text-[#1F7A4C]'
                                    }`}
                                  >
                                    {score ?? ''}
                                  </span>
                                </div>
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )
        })()}
      </Modal>

      <ConfirmDialog
        open={Boolean(activateConvTarget)}
        title="Kích hoạt Bảng Quy đổi Điểm TOEIC"
        description={
          activateConvTarget ? (
            <>
              Xác nhận kích hoạt bảng quy đổi <strong>{activateConvTarget.title}</strong>? Bảng đang
              áp dụng trước đó (nếu có) sẽ tự động chuyển về trạng thái <strong>Đã lưu trữ</strong>.
            </>
          ) : (
            ''
          )
        }
        loading={activateConvMutation.isPending}
        onClose={() => setActivateConvTarget(null)}
        onConfirm={() => {
          if (activateConvTarget) activateConvMutation.mutate(activateConvTarget.id)
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteConvTarget)}
        title="Xóa Bảng Quy đổi Điểm TOEIC"
        description={
          deleteConvTarget ? (
            <>
              Bạn có chắc chắn muốn xóa bảng quy đổi <strong>{deleteConvTarget.title}</strong>? Hành
              động này không thể hoàn tác.
            </>
          ) : (
            ''
          )
        }
        variant="danger"
        confirmLabel="Xóa bảng"
        loading={deleteConvMutation.isPending}
        onClose={() => setDeleteConvTarget(null)}
        onConfirm={() => {
          if (deleteConvTarget) deleteConvMutation.mutate(deleteConvTarget.id)
        }}
      />
    </ThemedSection>
  )
}
