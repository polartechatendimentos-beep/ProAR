import { jsPDF } from "jspdf";
import { reportCompanyProfile, type ReportCompanyProfile } from "./report-company-profile.ts";

export const reportColors = {
  navy: [17, 40, 70], blue: [25, 108, 160], cyan: [38, 176, 218],
  border: [217, 226, 238], pale: [246, 249, 252], muted: [77, 99, 125],
} as const;

function fit(pdf: InstanceType<typeof jsPDF>, value: string, width: number, maxLines: number): string[] {
  const lines = pdf.splitTextToSize(value, width) as string[];
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let tail = kept[maxLines - 1];
  while (tail && pdf.getTextWidth(tail + "…") > width) tail = tail.slice(0, -1);
  kept[maxLines - 1] = tail.trimEnd() + "…";
  return kept;
}

export function drawCompanyReportHeader(pdf: InstanceType<typeof jsPDF>, company: ReportCompanyProfile | undefined, kind: string, title: string, badgeDetail = "") {
  const { name, initials, logo, address, registrations, contacts } = reportCompanyProfile(company);
  const width = pdf.internal.pageSize.getWidth(), m = 10, badgeWidth = 48, badgeX = width - m - badgeWidth;
  const textX = m + 40, textWidth = badgeX - textX - 4;
  let hasLogo = false;
  if (logo.length <= 8_000_000 && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(logo)) {
    try {
      const img = pdf.getImageProperties(logo);
      const scale = Math.min(34 / img.width, 24 / img.height);
      pdf.addImage(logo, img.fileType, m + (34 - img.width * scale) / 2, 8 + (24 - img.height * scale) / 2, img.width * scale, img.height * scale, "report-tenant-logo", "FAST");
      hasLogo = true;
    } catch { /* No usable logo: use tenant initials, not a different company's logo. */ }
  }
  if (!hasLogo) {
    pdf.setFillColor(...reportColors.pale); pdf.roundedRect(m + 5, 9, 24, 22, 2, 2, "F");
    pdf.setTextColor(...reportColors.blue); pdf.setFont("helvetica", "bold"); pdf.setFontSize(16);
    pdf.text(initials, m + 17, 23, { align: "center" });
  }
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(10); pdf.setTextColor(...reportColors.navy);
  const nameLines = fit(pdf, name.toLocaleUpperCase("pt-BR"), textWidth, 3);
  pdf.text(nameLines, textX, 11);
  let y = 11 + nameLines.length * 4.2;
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(...reportColors.muted);
  for (const info of [registrations, address && `Endereço: ${address}`, contacts && `Contato: ${contacts}`].filter(Boolean)) {
    const lines = fit(pdf, info, textWidth, 3);
    pdf.text(lines, textX, y); y += lines.length * 3.3 + 1.1;
  }
  pdf.setDrawColor(...reportColors.border); pdf.setLineWidth(.25);
  pdf.line(textX - 4, 7, textX - 4, Math.max(32, y - 2));
  pdf.setFillColor(...reportColors.cyan); pdf.roundedRect(badgeX, 7.8, badgeWidth, 26, 3, 3, "F");
  pdf.setFillColor(...reportColors.navy); pdf.roundedRect(badgeX, 7, badgeWidth, 26, 3, 3, "F");
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(7); pdf.setTextColor(130, 218, 250);
  pdf.text(fit(pdf, kind.toLocaleUpperCase("pt-BR"), badgeWidth - 5, 1), badgeX + badgeWidth / 2, 13, {align:"center"});
  pdf.setFontSize(10); pdf.setTextColor(255, 255, 255);
  const titleLines = fit(pdf, title, badgeWidth - 6, 2);
  pdf.text(titleLines, badgeX + badgeWidth / 2, 19, {align:"center"});
  if (badgeDetail) {
    pdf.setFontSize(7); pdf.setTextColor(170, 222, 246);
    pdf.text(fit(pdf, badgeDetail, badgeWidth - 6, 1), badgeX + badgeWidth / 2, 29.5, {align:"center"});
  }
  const ruleY = Math.max(40, y + 2);
  pdf.setDrawColor(...reportColors.border); pdf.line(0, ruleY, width, ruleY);
  pdf.setTextColor(...reportColors.navy);
  return ruleY + 8;
}

export function finishCompanyReportPdf(pdf: InstanceType<typeof jsPDF>, footer = "ProAR | Relatório gerencial") {
  const pages = pdf.getNumberOfPages(), width = pdf.internal.pageSize.getWidth(), height = pdf.internal.pageSize.getHeight();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFillColor(...reportColors.pale); pdf.rect(0, height - 12, width, 12, "F");
    pdf.setDrawColor(...reportColors.border); pdf.line(0, height - 12, width, height - 12);
    pdf.setFillColor(...reportColors.navy); pdf.rect(0, height - 1.1, width, 1.1, "F");
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(7); pdf.setTextColor(...reportColors.muted);
    pdf.text(fit(pdf, footer, width - 60, 1), 10, height - 5);
    pdf.text(`Página ${page} de ${pages}`, width - 10, height - 5, {align:"right"});
  }
  pdf.setPage(1);
}

type ReportLine = { label: string; value: string };
export function buildCompanySummaryPdf({ company, title, context, metrics, rows, rowTitle = "Registros por módulo", columns = ["Módulo", "Quantidade"], generatedAt = new Date() }: {
  company: ReportCompanyProfile; title: string; context: ReportLine[]; metrics?: ReportLine[]; rows: string[][]; rowTitle?: string; columns?: string[]; generatedAt?: Date;
}) {
  const pdf = new jsPDF({ unit:"mm", format:"a4", compress:true }), m = 10, width = pdf.internal.pageSize.getWidth() - 2 * m, bottom = 278;
  const header = () => drawCompanyReportHeader(pdf, company, "Relatório gerencial", title);
  let y = header();
  const newPage = () => { pdf.addPage(); y = header(); };
  const stamp = generatedAt.toLocaleString("pt-BR", {timeZone:"America/Sao_Paulo"});
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(13); pdf.setTextColor(...reportColors.navy);
  const heading = fit(pdf, title, width, 2);
  pdf.text(heading, m, y); y += heading.length * 5 + 2;
  const contextLines = context.flatMap(({label,value}) => {
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(8.5);
    return fit(pdf, `${label}: ${value}`, width / 2 - 9, 2);
  });
  const leftCount = Math.ceil(contextLines.length / 2);
  const filterHeight = 13 + Math.max(leftCount, 1) * 4.2;
  pdf.setFillColor(...reportColors.pale); pdf.setDrawColor(...reportColors.border);
  pdf.roundedRect(m, y, width, filterHeight, 2, 2, "FD");
  pdf.setFont("helvetica","bold"); pdf.setFontSize(8); pdf.setTextColor(...reportColors.blue); pdf.text("PERÍODO E FILTROS APLICADOS", m + 4, y + 6);
  pdf.setFont("helvetica","normal"); pdf.setFontSize(8.5); pdf.setTextColor(...reportColors.navy);
  for (const [i, line] of contextLines.entries()) pdf.text(line, i < leftCount ? m + 4 : m + width / 2 + 4, y + 11 + (i % leftCount) * 4.2);
  pdf.setFontSize(7.5); pdf.setTextColor(...reportColors.muted); pdf.text(`Emitido em ${stamp} (Brasília)`, m + 4, y + filterHeight - 3);
  y += filterHeight + 6;
  if (metrics?.length) {
    const gap = 3, boxWidth = (width - gap * (metrics.length - 1)) / metrics.length;
    for (const [i, metric] of metrics.entries()) {
      const x = m + i * (boxWidth + gap);
      pdf.setFillColor(...reportColors.pale); pdf.setDrawColor(...reportColors.border); pdf.roundedRect(x, y, boxWidth, 20, 2, 2, "FD");
      pdf.setTextColor(...reportColors.blue); pdf.setFont("helvetica","bold"); pdf.setFontSize(7);
      pdf.text(fit(pdf, metric.label.toLocaleUpperCase("pt-BR"), boxWidth - 7, 1), x + 3.5, y + 6);
      pdf.setTextColor(...reportColors.navy); pdf.setFontSize(10);
      pdf.text(fit(pdf, metric.value, boxWidth - 7, 2), x + 3.5, y + 13);
    }
    y += 26;
  }

  const ratios = columns.length === 2 ? [.72,.28] : columns.length === 3 ? [.25,.47,.28] : [.2,.42,.2,.18];
  const widths = columns.map((_, i) => width * (ratios[i] ?? 0));
  const position = (i: number) => m + widths.slice(0, i).reduce((sum, w) => sum + w, 0);
  const tableHeader = () => {
    pdf.setFillColor(...reportColors.cyan); pdf.rect(m, y - 4, 1.4, 5, "F");
    pdf.setFont("helvetica","bold"); pdf.setFontSize(10); pdf.setTextColor(...reportColors.navy); pdf.text(rowTitle, m + 4, y);
    y += 4; pdf.setFillColor(...reportColors.navy); pdf.roundedRect(m, y, width, 8, 1.5, 1.5, "F");
    pdf.setFontSize(8); pdf.setTextColor(255,255,255);
    columns.forEach((label, i) => pdf.text(label, position(i) + 3, y + 5));
    y += 8;
  };
  tableHeader();
  for (const [index, row] of rows.entries()) {
    pdf.setFont("helvetica","normal"); pdf.setFontSize(8.5);
    const cells = columns.map((_, i) => fit(pdf, String(row[i] ?? "").replace(/[\u0000-\u001f]/g," "), widths[i] - 6, 5));
    const rowHeight = Math.max(8, ...cells.map(lines => lines.length * 4 + 3));
    if (y + rowHeight > bottom) { newPage(); tableHeader(); }
    if (index % 2 === 0) { pdf.setFillColor(...reportColors.pale); pdf.rect(m, y, width, rowHeight, "F"); }
    pdf.setFont("helvetica","normal"); pdf.setFontSize(8.5); pdf.setTextColor(...reportColors.navy);
    cells.forEach((lines, i) => pdf.text(lines, position(i) + 3, y + 5));
    pdf.setDrawColor(...reportColors.border); pdf.line(m, y + rowHeight, m + width, y + rowHeight);
    y += rowHeight;
  }
  if (!rows.length) {
    pdf.setFont("helvetica","normal"); pdf.setFontSize(8.5); pdf.setTextColor(...reportColors.muted);
    pdf.text("Nenhum registro no período e filtros selecionados.", m + 3, y + 6);
  }
  finishCompanyReportPdf(pdf, "ProAR | Relatório gerencial — não substitui documento fiscal.");
  pdf.setProperties({title, author:reportCompanyProfile(company).name, creator:"ProAR"});
  return pdf;
}
