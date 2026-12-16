import { jsPDF } from 'jspdf';
import logoUrl from '@/assets/logo.webp';
import autoTable from 'jspdf-autotable';
import { BODY_TYPES, PHOTO_VIEWS } from '@/lib/constants';
import type { Car, CarPrivate } from '@/lib/types';
import { PAPER_FIELDS, SECTIONS, STATUS_LABEL, TYRES, itemOf, maskReg, reportNumber, type CarReport } from '@/lib/report';

const NAVY: [number, number, number] = [30, 45, 92];
const SILVER: [number, number, number] = [201, 206, 214];
const MUTED: [number, number, number] = [96, 106, 122];
const OK: [number, number, number] = [22, 128, 72];
const BAD: [number, number, number] = [200, 50, 50];

async function toDataUrl(url: string, bg = '#fff'): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    // Re-encode as JPEG (smaller PDF, and works for PNG/WebP sources too).
    const scale = Math.min(1, 1200 / bmp.width);
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/jpeg', 0.82), w: c.width, h: c.height };
  } catch { return null; }
}

const VIEW_LABEL: Record<string, string> = Object.fromEntries(PHOTO_VIEWS.map((v) => [v.value, v.label]));

function fmtDate(v?: string) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Builds the car report PDF and starts the download. */
export async function downloadCarReportPdf(car: Car, priv: (CarPrivate & { report?: CarReport }) | null) {
  const r: CarReport = priv?.report ?? {};
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 14;
  const no = reportNumber(car.id);
  const date = new Date(car.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const logo = await toDataUrl(logoUrl, 'rgb(30,45,92)');
  const title = `${car.make} ${car.model}`.toUpperCase();

  const header = () => {
    doc.setFillColor(...NAVY); doc.rect(0, 0, W, 24, 'F');
    if (logo) doc.addImage(logo.data, 'JPEG', M, 4, 16, 16);
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold');
    doc.setFontSize(8); doc.text('THE DIVINE', M + 20, 10.5);
    doc.setFontSize(13); doc.text('9 CARS', M + 20, 17);
    doc.setFontSize(14); doc.text('CAR REPORT', W - M, 11, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...SILVER);
    doc.text(`${no}  ·  ${date}`, W - M, 17.5, { align: 'right' });
  };
  const sectionTitle = (t: string, y: number) => {
    doc.setFillColor(...SILVER); doc.rect(M, y, W - 2 * M, 7, 'F');
    doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.text(t, M + 3, y + 5);
    return y + 9;
  };
  const tableBase = {
    margin: { left: M, right: M, top: 30, bottom: 18 },
    styles: { fontSize: 9, cellPadding: 2, lineColor: [225, 228, 234] as [number, number, number], lineWidth: 0.2, textColor: [30, 30, 30] as [number, number, number] },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255] as [number, number, number], fontStyle: 'bold' as const },
    alternateRowStyles: { fillColor: [247, 248, 250] as [number, number, number] },
    willDrawPage: () => header(),
  };
  const endY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  // ---------- Page 1: summary ----------
  header();
  let y = 34;
  doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.text(title, M, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(...MUTED);
  doc.text(`${car.variant ? `${car.variant.toUpperCase()} - ` : ''}${car.year}`, M, y + 6.5);
  doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  doc.text(`Rs. ${car.price.toLocaleString('en-IN')}`, W - M, y, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED); doc.text('Asking price', W - M, y + 5.5, { align: 'right' });

  const cover = car.car_images?.[0];
  y += 12;
  if (cover) {
    const img = await toDataUrl(cover.url);
    if (img) {
      const bw = W - 2 * M, bh = 70, ratio = Math.min(bw / img.w, bh / img.h);
      const iw = img.w * ratio, ih = img.h * ratio;
      doc.setFillColor(240, 242, 246); doc.rect(M, y, bw, bh, 'F');
      doc.addImage(img.data, 'JPEG', M + (bw - iw) / 2, y + (bh - ih) / 2, iw, ih);
      y += bh + 5;
    }
  }

  const key: [string, string][] = [
    ['Year of manufacturing', String(car.year)], ['No. of owner(s)', car.is_new ? 'New' : String(car.ownership)],
    ['KM driven', car.km.toLocaleString('en-IN')], ['Fuel type', car.fuel], ['Transmission', car.transmission],
    ['Body type', BODY_TYPES.find((b) => b.slug === car.body_type)?.name ?? car.body_type],
    ['Reg. city', car.registration_city], ['Registration year', car.registration_year ? String(car.registration_year) : String(car.year)],
    ['Registration number', maskReg(priv?.registration_number)], ['Car location', car.city],
  ];
  for (const f of PAPER_FIELDS) {
    const v = r[f.key] as string | undefined;
    key.push([f.label, f.type === 'date' ? fmtDate(v) : v || '—']);
  }
  key.push(['No. of airbags', r.airbags || '—'], ['No. of power windows', r.power_windows || '—']);
  const rows: string[][] = [];
  for (let i = 0; i < key.length; i += 2) rows.push([key[i][0], key[i][1], key[i + 1]?.[0] ?? '', key[i + 1]?.[1] ?? '']);
  y = sectionTitle('Car Details', y);
  autoTable(doc, {
    ...tableBase, startY: y, body: rows, theme: 'grid',
    columnStyles: { 0: { textColor: MUTED, cellWidth: 44 }, 1: { fontStyle: 'bold' }, 2: { textColor: MUTED, cellWidth: 44 }, 3: { fontStyle: 'bold' } },
  });

  // ---------- Checklist ----------
  y = endY() + 6;
  const issues: string[] = [];
  const statusCell = (s: keyof typeof STATUS_LABEL) => STATUS_LABEL[s];
  for (const sec of SECTIONS) {
    const body = sec.items.map((it) => { const v = itemOf(r, sec.title, it); if (v.s === 'issue') issues.push(`${sec.title}: ${it}${v.note ? ` - ${v.note}` : ''}`); return [it, statusCell(v.s), v.note || '-']; });
    if (sec.title === 'Exterior') for (const t of TYRES) body.push([t.label, r.tyres?.[t.key] ? 'Tread' : '-', r.tyres?.[t.key] || '-']);
    if (y > H - 50) { doc.addPage(); header(); y = 30; }
    y = sectionTitle(sec.title, y);
    autoTable(doc, {
      ...tableBase, startY: y, theme: 'grid', head: [['Part', 'Status', 'Work done / current condition']], body,
      columnStyles: { 0: { cellWidth: 60 }, 1: { cellWidth: 24, fontStyle: 'bold' } },
      didParseCell: (c) => {
        if (c.section === 'body' && c.column.index === 1) {
          if (c.cell.raw === 'OK') c.cell.styles.textColor = OK;
          else if (c.cell.raw === 'Issue') c.cell.styles.textColor = BAD;
          else c.cell.styles.textColor = MUTED;
        }
      },
    });
    y = endY() + 6;
  }

  // ---------- Comments ----------
  if (y > H - 50) { doc.addPage(); header(); y = 30; }
  y = sectionTitle('Comments', y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(30, 30, 30);
  const lines = [
    ...(r.running_condition && r.running_condition !== 'Running' ? [`Car condition: ${r.running_condition}`] : []),
    ...issues,
    ...(r.comments ? r.comments.split('\n') : []),
  ];
  const text = doc.splitTextToSize((lines.length ? lines : ['No issues declared by the seller.']).map((l) => `- ${l}`).join('\n'), W - 2 * M - 4);
  for (const line of text) {
    if (y > H - 22) { doc.addPage(); header(); y = 32; }
    doc.text(line, M + 2, y + 3); y += 5;
  }

  // ---------- Photos ----------
  const photos = car.car_images ?? [];
  if (photos.length) {
    doc.addPage(); header(); y = 30;
    y = sectionTitle('Photos', y);
    const colW = (W - 2 * M - 6) / 2, boxH = 62;
    let col = 0;
    for (const p of photos) {
      const img = await toDataUrl(p.url);
      if (!img) continue;
      if (y + boxH + 8 > H - 18) { doc.addPage(); header(); y = 30; col = 0; }
      const x = M + col * (colW + 6);
      doc.setFillColor(240, 242, 246); doc.rect(x, y, colW, boxH, 'F');
      const ratio = Math.min(colW / img.w, boxH / img.h), iw = img.w * ratio, ih = img.h * ratio;
      doc.addImage(img.data, 'JPEG', x + (colW - iw) / 2, y + (boxH - ih) / 2, iw, ih);
      doc.setFontSize(9); doc.setTextColor(...MUTED); doc.text(VIEW_LABEL[p.view ?? 'other'] ?? 'Photo', x + colW / 2, y + boxH + 4.5, { align: 'center' });
      if (col === 1) { col = 0; y += boxH + 9; } else col = 1;
    }
  }

  // ---------- Footer on every page ----------
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...SILVER); doc.line(M, H - 14, W - M, H - 14);
    doc.setFontSize(7.5); doc.setTextColor(...MUTED);
    doc.text('Details declared by the seller on divine9cars.com. Please inspect the car and its papers before buying.', M, H - 9.5);
    doc.text('THE DIVINE 9 CARS · www.divine9cars.com', M, H - 5.5);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 5.5, { align: 'right' });
  }

  doc.save(`car_report_${no}_${car.make}_${car.model}.pdf`.replace(/\s+/g, '_'));
}
