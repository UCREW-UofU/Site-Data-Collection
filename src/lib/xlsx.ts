import ExcelJS from 'exceljs'
import { downscaleBlob } from './image'
import { normalizeSystemName } from './systems'
import type { MergedPhoto, MergeResult } from './merge'

const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

// Display size for embedded photos (px). Nameplate text stays readable; the
// full-resolution files are in the folders alongside.
const EMBED_MAX_EDGE = 1100
const DISPLAY_W = 340
const DISPLAY_H_CAP = 430
const PX_PER_ROW = 15 // approx default Excel row height in px

/** Excel worksheet names: ≤31 chars, no []:*?/\, unique, non-blank. */
function sheetNamer() {
  const used = new Set<string>(['summary', 'equipment'])
  return (raw: string) => {
    let base = (raw || 'System').replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 28) || 'System'
    let name = base
    let n = 2
    while (used.has(name.toLowerCase())) name = `${base} ${n++}`.slice(0, 31)
    used.add(name.toLowerCase())
    return name
  }
}

/* ------------------------------ U-CREW theme ----------------------------- */
const RED = 'FFBE0000' // U of U crimson
const DARK = 'FF2B2B2B'
const LIGHT = 'FFF3F4F4'
const BAND = 'FFFAFAFA'
const LINE = 'FFD9DCDC'
const MUTED = 'FF6B7280'
const WHITE = 'FFFFFFFF'
const FONT = 'Calibri'

const fill = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })
const thin = (argb = LINE): Partial<ExcelJS.Borders> => ({
  top: { style: 'thin', color: { argb } },
  left: { style: 'thin', color: { argb } },
  bottom: { style: 'thin', color: { argb } },
  right: { style: 'thin', color: { argb } },
})

/** Sheet title block. With a logo: white band (logo left, title right) over a
 *  crimson rule; without one: a solid crimson banner. A charcoal subtitle strip
 *  follows when `sub` is given. */
function banner(
  ws: ExcelJS.Worksheet,
  row: number,
  fromCol: number,
  toCol: number,
  text: string,
  sub?: string,
  logo?: { id: number; cols: number; width: number },
) {
  const textFrom = logo ? fromCol + logo.cols : fromCol
  ws.mergeCells(row, textFrom, row, toCol)
  const c = ws.getCell(row, textFrom)
  c.value = text
  if (logo) {
    c.font = { name: FONT, bold: true, size: 18, color: { argb: DARK } }
    c.alignment = { vertical: 'middle', indent: 1 }
    for (let col = fromCol; col <= toCol; col++) {
      const cell = ws.getCell(row, col)
      cell.fill = fill(WHITE)
      cell.border = { bottom: { style: 'thick', color: { argb: RED } } }
    }
    ws.getRow(row).height = 44
    ws.addImage(logo.id, {
      tl: { col: fromCol - 1 + 0.06, row: row - 1 + 0.1 },
      ext: { width: logo.width, height: Math.round((logo.width * 145) / 640) },
    })
  } else {
    c.font = { name: FONT, bold: true, size: 18, color: { argb: WHITE } }
    c.fill = fill(RED)
    c.alignment = { vertical: 'middle', indent: 1 }
    ws.getRow(row).height = 36
  }
  if (sub) {
    ws.mergeCells(row + 1, fromCol, row + 1, toCol)
    const sc = ws.getCell(row + 1, fromCol)
    sc.value = sub
    sc.font = { name: FONT, size: 10, color: { argb: WHITE } }
    sc.fill = fill(DARK)
    sc.alignment = { vertical: 'middle', indent: 1 }
    ws.getRow(row + 1).height = 20
  }
}

/** U-CREW logo as a PNG (Excel can't embed SVG). Best effort: skipped where the
 *  asset can't be fetched (tests, odd hosting). */
async function loadLogo(wb: ExcelJS.Workbook): Promise<number | undefined> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}ucrew-logo.png`)
    if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) return undefined
    return wb.addImage({ buffer: await res.arrayBuffer(), extension: 'png' })
  } catch {
    return undefined
  }
}

function headerRow(row: ExcelJS.Row, fromCol = 1) {
  row.height = 22
  row.eachCell({ includeEmpty: true }, (cell, col) => {
    if (col < fromCol) return
    cell.font = { name: FONT, bold: true, color: { argb: WHITE } }
    cell.fill = fill(DARK)
    cell.alignment = { vertical: 'middle', wrapText: true, indent: 1 }
    cell.border = thin(DARK)
  })
}

function landscape(ws: ExcelJS.Worksheet) {
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
}

export async function buildIndexWorkbook(result: MergeResult): Promise<Blob> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'U-CREW Site Collection'
  wb.created = new Date()

  const siteTitle = result.site?.name || result.site?.code || 'Assessment'
  const logoId = await loadLogo(wb)

  /* ---- group observations by final system name (needed for links) ---- */
  const nameSheet = sheetNamer()
  const bySystem = new Map<
    string,
    {
      system: string
      sheet: string
      obs: { name: string; location: string; note: string; contributors: string[]; photos: MergedPhoto[] }[]
    }
  >()
  for (const o of result.observations) {
    const key = normalizeSystemName(o.system)
    let g = bySystem.get(key)
    if (!g) {
      g = { system: o.system, sheet: '', obs: [] }
      bySystem.set(key, g)
    }
    g.obs.push({
      name: o.name,
      location: o.location || '',
      note: o.note,
      contributors: o.contributors,
      photos: result.photos.filter((p) => p.folder === o.folder),
    })
  }
  const groups = [...bySystem.values()].sort((a, b) => a.system.localeCompare(b.system))
  for (const g of groups) g.sheet = nameSheet(g.system)

  /* ------------------------------ Summary ----------------------------- */
  const sum = wb.addWorksheet('Summary', {
    properties: { tabColor: { argb: RED } },
    views: [{ showGridLines: false }],
  })
  sum.columns = [
    { width: 28 },
    { width: 16 },
    { width: 12 },
    { width: 34 },
    { width: 22 },
  ]
  banner(
    sum,
    1,
    1,
    5,
    `${siteTitle} — Equipment Log`,
    'University of Utah · U-CREW energy assessment',
    logoId === undefined ? undefined : { id: logoId, cols: 1, width: 180 },
  )

  let r = 4
  const facts: [string, string | number][] = [
    ['Site', result.site?.name || result.site?.code || ''],
    ['Site code', result.site?.code || ''],
    ['Assessment date', result.site?.assessmentDate || ''],
    ['Contributors', [...new Set(result.bundles.map((b) => b.person))].join(', ')],
  ]
  for (const [label, value] of facts) {
    sum.mergeCells(r, 2, r, 5)
    const l = sum.getCell(r, 1)
    l.value = label
    l.font = { name: FONT, bold: true, color: { argb: DARK } }
    l.fill = fill(LIGHT)
    l.border = thin()
    l.alignment = { vertical: 'middle', indent: 1 }
    const v = sum.getCell(r, 2)
    v.value = value
    v.font = { name: FONT }
    v.alignment = { vertical: 'middle', wrapText: true, indent: 1 }
    v.border = thin()
    sum.getRow(r).height = 20
    r++
  }

  // Headline numbers.
  r++
  const stats: [string, number][] = [
    ['Observations', result.totals.observations],
    ['Photos', result.totals.photos],
    ['Systems', result.totals.systems],
  ]
  stats.forEach(([label, n], i) => {
    const col = 1 + i
    const num = sum.getCell(r, col)
    num.value = n
    num.font = { name: FONT, bold: true, size: 22, color: { argb: RED } }
    num.alignment = { horizontal: 'center', vertical: 'middle' }
    num.fill = fill(LIGHT)
    num.border = { top: { style: 'medium', color: { argb: RED } }, left: { style: 'thin', color: { argb: LINE } }, right: { style: 'thin', color: { argb: LINE } } }
    const cap = sum.getCell(r + 1, col)
    cap.value = label
    cap.font = { name: FONT, size: 10, color: { argb: MUTED } }
    cap.alignment = { horizontal: 'center' }
    cap.fill = fill(LIGHT)
    cap.border = { bottom: { style: 'thin', color: { argb: LINE } }, left: { style: 'thin', color: { argb: LINE } }, right: { style: 'thin', color: { argb: LINE } } }
  })
  sum.getRow(r).height = 36
  r += 3

  const sectionTitle = sum.getCell(r, 1)
  sectionTitle.value = 'Systems overview'
  sectionTitle.font = { name: FONT, bold: true, size: 13, color: { argb: RED } }
  r++
  const usageHead = sum.getRow(r)
  usageHead.values = ['System', 'Observations', 'Photos', 'Contributors', 'Folded into']
  headerRow(usageHead)
  r++
  const sheetByNorm = new Map(groups.map((g) => [normalizeSystemName(g.system), g.sheet]))
  let band = false
  for (const u of result.systemUsage) {
    const row = sum.getRow(r)
    const target = sheetByNorm.get(normalizeSystemName(u.renamedTo ?? u.system))
    row.values = [
      target ? { text: u.system, hyperlink: `#'${target}'!A1` } : u.system,
      u.observations,
      u.photos,
      u.contributors.join(', '),
      u.renamedTo ?? '',
    ]
    row.eachCell((cell, col) => {
      cell.font =
        col === 1 && target
          ? { name: FONT, color: { argb: RED }, underline: true }
          : { name: FONT }
      cell.border = thin()
      cell.alignment = {
        vertical: 'middle',
        wrapText: true,
        indent: 1,
        horizontal: col === 2 || col === 3 ? 'center' : 'left',
      }
      if (band) cell.fill = fill(BAND)
    })
    band = !band
    r++
  }
  landscape(sum)

  /* ----------------------------- Equipment ---------------------------- */
  const equipment = wb.addWorksheet('Equipment', {
    properties: { tabColor: { argb: DARK } },
    views: [{ state: 'frozen', ySplit: 1, showGridLines: false }],
  })
  // Location is optional in the app; only show its column when someone used it.
  const hasLocation = result.observations.some((o) => o.location)
  equipment.columns = [
    { header: 'System', key: 'system', width: 22 },
    { header: 'Equipment name', key: 'name', width: 30 },
    ...(hasLocation ? [{ header: 'Location', key: 'location', width: 36 }] : []),
    { header: 'Notes', key: 'note', width: 55 },
    { header: 'Photos', key: 'photoCount', width: 10 },
    { header: 'Contributors', key: 'contributors', width: 28 },
    { header: 'Photo folder', key: 'folder', width: 60 },
  ]
  headerRow(equipment.getRow(1))
  equipment.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: equipment.columnCount },
  }
  result.observations.forEach((o, i) => {
    const row = equipment.addRow({
      ...o,
      folder: `extra/${o.folder}`,
      location: o.location || '',
      contributors: o.contributors.join(', '),
    })
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      const key = equipment.getColumn(col).key
      cell.font = key === 'system' ? { name: FONT, bold: true, color: { argb: RED } } : { name: FONT }
      cell.alignment = {
        wrapText: true,
        vertical: 'top',
        indent: key === 'photoCount' ? 0 : 1,
        horizontal: key === 'photoCount' ? 'center' : 'left',
      }
      cell.border = thin()
      if (i % 2 === 1) cell.fill = fill(BAND)
    })
  })
  landscape(equipment)

  /* --------------------------- per-system tabs ------------------------ */
  for (const g of groups) {
    const ws = wb.addWorksheet(g.sheet, {
      properties: { tabColor: { argb: RED } },
      views: [{ showGridLines: false }],
    })
    ws.getColumn(1).width = 3
    ws.getColumn(2).width = 22
    for (let c = 3; c <= 20; c++) ws.getColumn(c).width = 9

    const totalPhotos = g.obs.reduce((n, o) => n + o.photos.length, 0)
    banner(
      ws,
      1,
      2,
      14,
      g.system,
      `${siteTitle} · ${g.obs.length} observation${g.obs.length === 1 ? '' : 's'} · ${totalPhotos} photo${totalPhotos === 1 ? '' : 's'}`,
      logoId === undefined ? undefined : { id: logoId, cols: 2, width: 200 },
    )
    const back = ws.getCell(3, 2)
    back.value = { text: '← Summary', hyperlink: "#'Summary'!A1" }
    back.font = { name: FONT, size: 10, color: { argb: RED }, underline: true }
    let row = 5

    for (const o of g.obs) {
      // Observation header bar
      ws.mergeCells(row, 2, row, 14)
      const h = ws.getCell(row, 2)
      h.value = o.name
      h.font = { name: FONT, bold: true, size: 13, color: { argb: WHITE } }
      h.fill = fill(DARK)
      h.alignment = { vertical: 'middle', indent: 1 }
      ws.getRow(row).height = 24
      row++

      ws.mergeCells(row, 2, row, 14)
      const meta = ws.getCell(row, 2)
      meta.value = `${o.photos.length} photo${o.photos.length === 1 ? '' : 's'}${
        o.contributors.length ? ` · ${o.contributors.join(', ')}` : ''
      }`
      meta.font = { name: FONT, italic: true, size: 10, color: { argb: MUTED } }
      meta.fill = fill(LIGHT)
      meta.alignment = { indent: 1, vertical: 'middle' }
      row++

      const labelCell = (rr: number, text: string) => {
        const c = ws.getCell(rr, 2)
        c.value = text
        c.font = { name: FONT, bold: true, color: { argb: RED } }
        c.alignment = { vertical: 'top', indent: 1 }
        c.border = { bottom: { style: 'thin', color: { argb: LINE } } }
      }

      if (o.location) {
        labelCell(row, 'Location')
        const locationCell = ws.getCell(row, 3)
        locationCell.value = o.location
        locationCell.font = { name: FONT }
        locationCell.alignment = { wrapText: true, vertical: 'top' }
        ws.mergeCells(row, 3, row, 14)
        ws.getRow(row).height = Math.min(160, 20 + Math.ceil(o.location.length / 60) * 15)
        row++
      }

      labelCell(row, 'Notes')
      const noteCell = ws.getCell(row, 3)
      noteCell.value = o.note || '—'
      noteCell.font = { name: FONT }
      noteCell.alignment = { wrapText: true, vertical: 'top' }
      ws.mergeCells(row, 3, row, 14)
      const noteLines = (o.note || '—').split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 60)), 0)
      ws.getRow(row).height = Math.min(409, 20 + noteLines * 15)
      row += 2

      // Embed the photos, 3 per image-row.
      let maxRowsThisBlock = 0
      let placed = false
      for (let i = 0; i < o.photos.length; i++) {
        const mp = o.photos[i]
        const embed = await toEmbeddable(mp.image)
        if (!embed) continue
        placed = true
        const col = 2 + (i % 3) * 6 // 0-indexed tl.col below
        const rowBlock = Math.floor(i / 3)
        const dispH = Math.min(DISPLAY_H_CAP, Math.round(DISPLAY_W * (embed.h / embed.w || 0.75)))
        const rowsTall = Math.ceil(dispH / PX_PER_ROW) + 1
        maxRowsThisBlock = Math.max(maxRowsThisBlock, (rowBlock + 1) * (rowsTall + 1))
        const id = wb.addImage({ buffer: embed.buffer, extension: 'jpeg' })
        ws.addImage(id, {
          tl: { col: col - 1, row: row - 1 + rowBlock * (rowsTall + 1) },
          ext: { width: DISPLAY_W, height: dispH },
        })
      }
      if (!placed && o.photos.length) {
        ws.getCell(row, 2).value = '(photos could not be embedded — see the folder)'
        ws.getCell(row, 2).font = { name: FONT, italic: true, color: { argb: 'FF9CA3AF' } }
        maxRowsThisBlock = 1
      }
      row += Math.max(maxRowsThisBlock, 1) + 2
    }
    landscape(ws)
  }

  const buf = await wb.xlsx.writeBuffer()
  return new Blob([buf], { type: MIME })
}

async function toEmbeddable(
  blob: Blob,
): Promise<{ buffer: ArrayBuffer; w: number; h: number } | null> {
  try {
    const { blob: small, width, height } = await downscaleBlob(blob, EMBED_MAX_EDGE)
    if (!width || !height) return null
    return { buffer: await small.arrayBuffer(), w: width, h: height }
  } catch {
    return null
  }
}
