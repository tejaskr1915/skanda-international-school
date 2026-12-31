import { Alert, Platform } from 'react-native';

export interface StructuredReportOptions {
  branchName?: string;
  branchCode?: string;
  title: string;
  subtitle?: string;
  meta?: Array<{ label: string; value: string }>;
  summaryCards?: Array<{ label: string; value: string | number }>;
  columns: string[];
  rows: Array<Array<string | number>>;
  footerNote?: string;
  landscape?: boolean;
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatIstNow(): string {
  try {
    return (
      new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }) + ' IST'
    );
  } catch {
    return new Date().toLocaleString();
  }
}

export function printStructuredReport(opts: StructuredReportOptions): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    Alert.alert('Print', `${opts.title} (${opts.rows.length} rows) is ready for printing on Web.`);
    return;
  }

  const branchLine = opts.branchName
    ? `${opts.branchName}${opts.branchCode ? ` (${opts.branchCode})` : ''}`
    : 'All Campuses';

  const metaHtml = (opts.meta || [])
    .map(
      (m) =>
        `<span class="meta-pill"><strong>${escapeHtml(m.label)}:</strong> ${escapeHtml(m.value)}</span>`
    )
    .join('');

  const summaryHtml =
    opts.summaryCards && opts.summaryCards.length > 0
      ? `<div class="summary-grid">${opts.summaryCards
          .map(
            (c) =>
              `<div class="summary-card"><div class="summary-val">${escapeHtml(c.value)}</div><div class="summary-lbl">${escapeHtml(c.label)}</div></div>`
          )
          .join('')}</div>`
      : '';

  const theadHtml = `<tr>${opts.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>`;
  const tbodyHtml =
    opts.rows.length === 0
      ? `<tr><td colspan="${Math.max(1, opts.columns.length)}" class="empty-row">No records found for the selected criteria.</td></tr>`
      : opts.rows
          .map(
            (r) => `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
          )
          .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(opts.title)} — Skanda International School</title>
  <style>
    @page {
      size: A4 ${opts.landscape ? 'landscape' : 'portrait'};
      margin: 14mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0F172A;
      margin: 0;
      padding: 0;
      background: #FFFFFF;
    }
    .report-header {
      border-bottom: 2px solid #1D4ED8;
      padding-bottom: 10px;
      margin-bottom: 12px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
    }
    .school-name { font-size: 18px; font-weight: 900; color: #1E3A8A; margin: 0; }
    .branch-sub { font-size: 12px; font-weight: 700; color: #1D4ED8; margin-top: 2px; }
    .report-title { font-size: 15px; font-weight: 800; color: #0F172A; margin: 6px 0 2px; }
    .report-sub { font-size: 11.5px; color: #475569; margin: 0; }
    .print-time { font-size: 10.5px; color: #64748B; text-align: right; white-space: nowrap; }
    .meta-row { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .meta-pill {
      font-size: 11px;
      background: #F8FAFC;
      border: 1px solid #CBD5E1;
      border-radius: 6px;
      padding: 3px 8px;
      color: #334155;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
      gap: 8px;
      margin-bottom: 14px;
    }
    .summary-card {
      border: 1px solid #CBD5E1;
      border-radius: 8px;
      padding: 8px 10px;
      background: #F8FAFC;
    }
    .summary-val { font-size: 16px; font-weight: 900; color: #1D4ED8; }
    .summary-lbl { font-size: 10.5px; font-weight: 700; color: #475569; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th {
      background: #EFF6FF;
      color: #1E3A8A;
      font-weight: 800;
      text-align: left;
      padding: 7px 8px;
      border: 1px solid #BFDBFE;
    }
    td {
      padding: 6px 8px;
      border: 1px solid #E2E8F0;
      color: #0F172A;
      vertical-align: top;
    }
    tbody tr:nth-child(even) td { background: #F8FAFC; }
    .empty-row { text-align: center; color: #64748B; padding: 18px; font-style: italic; }
    .footer-note {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px solid #E2E8F0;
      font-size: 10.5px;
      color: #64748B;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <div class="report-header">
    <div>
      <div class="school-name">Skanda International School</div>
      <div class="branch-sub">${escapeHtml(branchLine)}</div>
      <div class="report-title">${escapeHtml(opts.title)}</div>
      ${opts.subtitle ? `<div class="report-sub">${escapeHtml(opts.subtitle)}</div>` : ''}
    </div>
    <div class="print-time">Printed: ${escapeHtml(formatIstNow())}</div>
  </div>
  ${metaHtml ? `<div class="meta-row">${metaHtml}</div>` : ''}
  ${summaryHtml}
  <table>
    <thead>${theadHtml}</thead>
    <tbody>${tbodyHtml}</tbody>
  </table>
  <div class="footer-note">
    <span>${escapeHtml(opts.footerNote || 'Skanda International School — Official Generated Document')}</span>
    <span>${escapeHtml(branchLine)}</span>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 500);
  };

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  }, 150);
}
