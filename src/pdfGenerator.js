const fs = require('fs');
const path = require('path');

/**
 * Escapes special characters for PDF literal strings.
 */
function escapePdfText(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

/**
 * Wraps a long line into lines of maxChars length.
 */
function wrapText(text, maxChars = 82) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

/**
 * Generates a valid single-page PDF file on disk with formatted academic study content.
 */
function generateAcademicPdf(filePath, {
  title,
  department,
  semester,
  subjectCode,
  subjectName,
  materialType,
  unit,
  author = 'BIST Bhopal - CSE Department',
  sections = []
}) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });

  const commands = [];

  // Header banner rectangle
  commands.push('0.11 0.24 0.48 rg');
  commands.push('40 730 515 72 re f');

  // Header text
  commands.push('1 1 1 rg');
  commands.push('BT /F2 16 Tf 55 776 Td (' + escapePdfText('COLLEGE MATERIAL STUDY HUB') + ') Tj ET');
  commands.push('BT /F1 10 Tf 55 756 Td (' + escapePdfText('Bansal Institute of Science & Technology, Bhopal | Session July-Dec 2026') + ') Tj ET');
  commands.push('BT /F1 10 Tf 55 740 Td (' + escapePdfText(`${department} | Semester ${semester} | ${subjectCode} - ${subjectName}`) + ') Tj ET');

  // Material Title & Metadata box
  commands.push('0.94 0.96 0.99 rg');
  commands.push('40 658 515 60 re f');
  commands.push('0.11 0.24 0.48 RG 1 w');
  commands.push('40 658 515 60 re S');

  commands.push('0.10 0.14 0.22 rg');
  commands.push('BT /F2 14 Tf 52 694 Td (' + escapePdfText(title) + ') Tj ET');
  commands.push('0.30 0.36 0.45 rg');
  commands.push('BT /F1 10 Tf 52 674 Td (' + escapePdfText(`Category: ${materialType}   |   Unit/Module: ${unit || 'All Units'}   |   Curated by: ${author}`) + ') Tj ET');

  // Body content
  let y = 632;
  const minY = 65;

  for (const section of sections) {
    if (y < minY + 30) break;

    // Section heading
    commands.push('0.11 0.24 0.48 rg');
    commands.push(`BT /F2 12 Tf 45 ${y} Td (` + escapePdfText(section.heading) + ') Tj ET');
    y -= 18;

    // Underline
    commands.push('0.82 0.86 0.92 RG 0.8 w');
    commands.push(`45 ${y + 12} m 550 ${y + 12} l S`);

    commands.push('0.15 0.18 0.24 rg');
    for (const item of section.items || []) {
      const wrapped = wrapText(item, 86);
      for (let i = 0; i < wrapped.length; i++) {
        if (y < minY) break;
        const prefix = i === 0 ? '• ' : '  ';
        commands.push(`BT /F1 10.5 Tf 50 ${y} Td (` + escapePdfText(prefix + wrapped[i]) + ') Tj ET');
        y -= 15;
      }
      y -= 3;
    }
    y -= 10;
  }

  // Footer
  commands.push('0.85 0.88 0.93 RG 0.8 w');
  commands.push('40 48 m 555 48 l S');
  commands.push('0.40 0.45 0.52 rg');
  commands.push('BT /F1 9 Tf 45 34 Td (' + escapePdfText('Generated for College Material Study Hub (Manas Pandey, Kanishq Meena, Palak Singh, Madhuri Pawar)') + ') Tj ET');
  commands.push('BT /F1 9 Tf 505 34 Td (Page 1 of 1) Tj ET');

  const streamContent = commands.join('\n') + '\n';
  const streamLength = Buffer.byteLength(streamContent, 'utf8');

  const objects = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  objects.push('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');
  objects.push(`6 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}endstream\nendobj\n`);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  fs.writeFileSync(filePath, pdf, 'utf8');
  return fs.statSync(filePath).size;
}

module.exports = { generateAcademicPdf };
