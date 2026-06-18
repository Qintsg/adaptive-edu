/**
 * CSV 构建与下载工具。
 *
 * :Project: adaptive-edu
 * :File: csv.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */

const DANGEROUS_CSV_PREFIX_PATTERN = /^[=+\-@\t\r]/

/**
 * 中和可能被表格软件当作公式执行的 CSV 文本。
 *
 * :param text: 原始单元格文本。
 * :returns: 已中和公式前缀的文本。
 */
export function neutralizeCsvFormula(text: string): string {
  return DANGEROUS_CSV_PREFIX_PATTERN.test(text) ? `'${text}` : text
}

/**
 * 转义并保护 CSV 单元格。
 *
 * :param value: 单元格原始值。
 * :returns: 可安全写入 CSV 的文本。
 */
export function escapeCsvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value)
  return `"${neutralizeCsvFormula(text).replace(/"/g, '""')}"`
}

/**
 * 构造带 BOM 的 CSV 文本。
 *
 * :param headers: 表头文本。
 * :param rows: 行数据。
 * :returns: CSV 文本。
 */
export function buildCsv(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map(row => row.map(escapeCsvCell).join(','))
  ]
  return `\ufeff${lines.join('\n')}`
}

/**
 * 下载文本或二进制文件。
 *
 * :param content: Blob 或文本内容。
 * :param filename: 下载文件名。
 * :param contentType: 文本内容的 MIME 类型。
 * :returns: 无返回值。
 */
export function downloadFile(
  content: Blob | string,
  filename: string,
  contentType = 'text/csv;charset=utf-8'
): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: contentType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}
