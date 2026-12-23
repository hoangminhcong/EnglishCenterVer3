import type { Content, TDocumentDefinitions, TableCell } from 'pdfmake/interfaces'

const ink = '#163754'
const blue = '#125887'
const tint = '#E8F4FB'
const line = '#D6E4EE'
type Row = (string | number)[]

const heading = (title: string, subtitle: string): Content[] => [
  { text: 'ENGLISH CENTER', bold: true, characterSpacing: 1.4, color: blue, fontSize: 11 },
  { text: title, margin: [0, 14, 0, 4], bold: true, fontSize: 22 },
  { text: subtitle, color: '#536E84', margin: [0, 0, 0, 18] },
]

function reportRow(row: Row, kind: 'head' | 'total' | 'even' | 'odd'): TableCell[] {
  return row.map((cell, index) => ({
    text: typeof cell === 'number' ? cell.toLocaleString('vi-VN') : cell,
    alignment: index === 0 ? 'left' : 'right',
    color: kind === 'head' ? '#FFFFFF' : Number(cell) < 0 ? '#A52943' : ink,
    fillColor: kind === 'head' ? blue : kind === 'total' ? tint : kind === 'even' ? '#F4F8FA' : '#FFFFFF',
    bold: kind === 'head' || kind === 'total',
    margin: [3, 5, 3, 5],
  }))
}

export function revenuePdf(period: string, branch: string, headers: string[], rows: Row[],
  totals: Row, shares: [string, number][]): TDocumentDefinitions {
  const title = 'Tổng quan doanh thu'
  const details = (data: Row[]) => data.map((row, index) => reportRow(row, index % 2 ? 'even' : 'odd'))
  return {
    info: { title }, pageSize: 'A4', pageOrientation: 'landscape', pageMargins: [32, 32, 32, 44],
    defaultStyle: { fontSize: 9, color: ink },
    footer: (page, count) => ({ text: page + ' / ' + count, alignment: 'right', margin: [0, 12, 32, 0] }),
    content: [
      ...heading(title, period + '    /    ' + branch + '    /    Đơn vị tiền tệ VND'),
      { layout: 'noBorders', table: {
        widths: [134, 49, '*', '*', '*', '*', '*', '*'], headerRows: 1, dontBreakRows: true,
        body: [reportRow(headers, 'head'), ...details(rows), reportRow(totals, 'total')],
      } },
      { text: 'Doanh thu theo khóa học và combo', fontSize: 14, bold: true, margin: [0, 20, 0, 10] },
      shares.length ? { layout: 'noBorders', table: {
        widths: ['*', 126], headerRows: 1, dontBreakRows: true,
        body: [reportRow(['Khóa học / Combo', 'Thực thu'], 'head'), ...details(shares)],
      } } : { text: 'Chưa có phiếu thu đã duyệt trong kỳ.' },
    ],
  }
}

export function receiptPdf(title: string, rows: [string, string][]): TDocumentDefinitions {
  const compact = rows.reduce((n, [, value]) => n + (value?.length ?? 0), 0) > 460
  const padding = compact ? 4 : 9
  return {
    info: { title }, pageSize: 'A4', pageMargins: [42, 42, 42, 32],
    defaultStyle: { fontSize: compact ? 8.5 : 11, color: ink },
    content: [
      ...heading(title, 'Phòng Kế toán'),
      {
        layout: {
          hLineWidth: () => 0.6, hLineColor: () => line, vLineWidth: () => 0,
          paddingTop: () => padding, paddingBottom: () => padding,
          paddingLeft: () => 9, paddingRight: () => 9,
        },
        table: {
          widths: [112, '*'],
          body: rows.map(([label, value], index) => {
            const total = index === rows.length - 1
            const fillColor = total ? tint : '#FFFFFF'
            const text = (value || '—').replace(/\s+/g, ' ').trim().replace(/(\S{32})(?=\S)/gu, '$1\u200B')
            return [
              { text: label, bold: total, fillColor },
              { text, alignment: 'right', bold: true, fillColor, color: total ? blue : ink },
            ]
          }),
        },
      },
    ],
  }
}

export async function exportPdf(document: TDocumentDefinitions, filename: string, print = false) {
  const preview = print ? window.open('', '_blank') : null
  if (print && !preview) throw new Error('Trình duyệt đã chặn cửa sổ in.')
  try {
    const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
      import('pdfmake/build/pdfmake.js'), import('pdfmake/build/vfs_fonts.js'),
    ])
    pdfMake.addVirtualFileSystem(fonts)
    const file = pdfMake.createPdf(document)
    if (preview) await file.print(preview)
    else await file.download(filename + '.pdf')
  } catch (error) {
    preview?.close()
    throw error
  }
}
