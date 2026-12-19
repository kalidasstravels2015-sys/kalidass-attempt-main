import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const kbDir = path.join(root, 'docs', 'whatsapp-meta-ai-kb');

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderMarkdownLikeToHtml(title, text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  let inTable = false;
  let tableHeaderDone = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) {
        tableHeaderDone = true;
        continue;
      }
      if (!inTable) {
        inTable = true;
        tableHeaderDone = false;
        out.push('<table><thead><tr>' + cells.map((c) => `<th>${escapeHtml(c)}</th>`).join('') + '</tr></thead><tbody>');
      } else {
        out.push('<tr>' + cells.map((c) => `<td>${escapeHtml(c)}</td>`).join('') + '</tr>');
      }
      continue;
    } else if (inTable) {
      out.push('</tbody></table>');
      inTable = false;
      tableHeaderDone = false;
    }

    if (i === 0 && trimmed) {
      out.push(`<h1>${escapeHtml(trimmed)}</h1>`);
    } else if (/^\d+\.\s+/.test(trimmed) && !trimmed.includes(':')) {
      out.push(`<h2>${escapeHtml(trimmed)}</h2>`);
    } else if (trimmed === '') {
      out.push('<div class="spacer"></div>');
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
      out.push(`<div class="bullet">${escapeHtml(trimmed)}</div>`);
    } else {
      out.push(`<p>${escapeHtml(trimmed)}</p>`);
    }
  }
  if (inTable) out.push('</tbody></table>');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 14mm 14mm 14mm 14mm; }
  body {
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 10.5pt;
    line-height: 1.42;
    color: #111827;
    margin: 0;
  }
  h1 {
    font-size: 15pt;
    color: #0B57D0;
    border-bottom: 2px solid #0B57D0;
    padding-bottom: 6px;
    margin: 0 0 10px 0;
  }
  h2 {
    font-size: 11.5pt;
    color: #1E3A8A;
    margin: 12px 0 5px 0;
  }
  p { margin: 3px 0; }
  .bullet { margin: 2px 0 2px 10px; }
  .spacer { height: 5px; }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0 10px 0;
    font-size: 8.8pt;
  }
  th, td {
    border: 1px solid #CBD5E1;
    padding: 4px 6px;
    text-align: left;
  }
  th {
    background: #EFF6FF;
    color: #1E3A8A;
    font-weight: 600;
  }
  tr:nth-child(even) td { background: #F8FAFC; }
</style>
</head>
<body>
${out.join('\n')}
</body>
</html>`;
}

async function main() {
  const txtFiles = fs.readdirSync(kbDir).filter((f) => f.endsWith('.txt')).sort();
  if (!txtFiles.length) {
    console.error('No .txt files found in', kbDir);
    process.exit(1);
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const file of txtFiles) {
      const txtPath = path.join(kbDir, file);
      const pdfPath = txtPath.replace(/\.txt$/, '.pdf');
      const content = fs.readFileSync(txtPath, 'utf8');
      const html = renderMarkdownLikeToHtml(file, content);
      await page.setContent(html, { waitUntil: 'load' });
      await page.pdf({
        path: pdfPath,
        format: 'A4',
        printBackground: true,
        margin: { top: '12mm', right: '12mm', bottom: '12mm', left: '12mm' }
      });
      console.log(`✓ Generated ${path.relative(root, pdfPath)}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
