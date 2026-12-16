import { jsPDF } from 'jspdf';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import mammoth from 'mammoth';
import type { ResumeContent, ResumeSectionKey } from '../types/resume';

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '').replace('#', '');
  if (clean.length !== 6) return [99, 91, 255];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [isNaN(r) ? 99 : r, isNaN(g) ? 91 : g, isNaN(b) ? 255 : b];
}

function pdfSafeText(text: string | undefined | null): string {
  return String(text || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, ' ');
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function exportResumeToPdf(content: ResumeContent, fileName = 'resume') {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const styleConfig = content.styleConfig || {
    accentColor: '#635BFF',
    fontFamily: 'sans',
    density: 'balanced',
    layout: 'single-column',
  };
  const personalInfo = content.personalInfo || {
    fullName: 'Your Name',
    headline: '',
    email: '',
    phone: '',
    location: '',
    website: '',
    linkedinUrl: '',
  };

  const [ar, ag, ab] = hexToRgb(styleConfig.accentColor || '#635BFF');
  const fontChoice =
    styleConfig.fontFamily === 'serif'
      ? 'times'
      : styleConfig.fontFamily === 'mono'
        ? 'courier'
        : 'helvetica';

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 44) {
      doc.addPage();
      y = 48;
    }
  };

  // Header
  doc.setFont(fontChoice, 'bold');
  doc.setFontSize(20);
  doc.setTextColor(17, 24, 39);
  const nameLines = doc.splitTextToSize(pdfSafeText(personalInfo.fullName || 'Your Name'), maxWidth);
  for (const line of nameLines) {
    doc.text(line, margin, y);
    y += 22;
  }

  if (personalInfo.headline) {
    doc.setFont(fontChoice, 'normal');
    doc.setFontSize(11);
    doc.setTextColor(ar, ag, ab);
    const hlLines = doc.splitTextToSize(pdfSafeText(personalInfo.headline), maxWidth);
    for (const line of hlLines) {
      doc.text(line, margin, y);
      y += 14;
    }
    y += 2;
  }

  const contacts = [
    personalInfo.email,
    personalInfo.phone,
    personalInfo.location,
    personalInfo.website,
    personalInfo.linkedinUrl,
  ]
    .filter(Boolean)
    .map((c) => pdfSafeText(c));

  if (contacts.length > 0) {
    doc.setFont(fontChoice, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(75, 85, 99);
    const contactLine = contacts.join('  |  ');
    const splitContacts = doc.splitTextToSize(contactLine, maxWidth);
    doc.text(splitContacts, margin, y);
    y += splitContacts.length * 12 + 6;
  }

  doc.setDrawColor(ar, ag, ab);
  doc.setLineWidth(1.2);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  const drawSectionTitle = (title: string) => {
    ensureSpace(28);
    doc.setFont(fontChoice, 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(ar, ag, ab);
    doc.text(pdfSafeText(title).toUpperCase(), margin, y);
    y += 4;
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.7);
    doc.line(margin, y, pageWidth - margin, y);
    y += 13;
  };

  const drawWrappedText = (
    text: string,
    fontSize = 9.5,
    bold = false,
    indent = 0,
    color: [number, number, number] = [31, 41, 55]
  ) => {
    const clean = pdfSafeText(text);
    if (!clean.trim()) return;
    doc.setFont(fontChoice, bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(clean, maxWidth - indent);
    for (const line of lines) {
      ensureSpace(14);
      doc.text(line, margin + indent, y);
      y += 12.5;
    }
  };

  const hidden = new Set(content.hiddenSections || []);
  const order: ResumeSectionKey[] = content.sectionOrder?.length
    ? content.sectionOrder
    : ['summary', 'experience', 'projects', 'skills', 'education', 'certifications', 'achievements'];

  for (const section of order) {
    if (hidden.has(section)) continue;

    if (section === 'summary' && content.summary?.trim()) {
      drawSectionTitle('Professional Summary');
      drawWrappedText(content.summary.trim(), 9.5);
      y += 8;
    }

    if (section === 'experience' && (content.experience || []).length > 0) {
      drawSectionTitle('Experience');
      for (const exp of content.experience) {
        ensureSpace(34);
        const dates = [exp.startDate, exp.endDate].filter(Boolean).join(' – ');
        const titleLeft = pdfSafeText(`${exp.role || 'Role'}${exp.company ? ` — ${exp.company}` : ''}`);
        doc.setFont(fontChoice, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(17, 24, 39);
        const titleWidth = dates ? maxWidth - 120 : maxWidth;
        const wrappedTitle = doc.splitTextToSize(titleLeft, titleWidth);
        if (dates) {
          doc.setFont(fontChoice, 'normal');
          doc.setFontSize(9);
          doc.setTextColor(107, 114, 128);
          doc.text(pdfSafeText(dates), pageWidth - margin, y, { align: 'right' });
        }
        doc.setFont(fontChoice, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(17, 24, 39);
        for (const tLine of wrappedTitle) {
          doc.text(tLine, margin, y);
          y += 13;
        }
        if (exp.location) {
          doc.setFont(fontChoice, 'italic');
          doc.setFontSize(8.8);
          doc.setTextColor(107, 114, 128);
          doc.text(pdfSafeText(exp.location), margin, y);
          y += 12;
        }
        for (const bullet of (exp.bullets || []).filter((b) => b && b.trim())) {
          drawWrappedText(`•  ${bullet}`, 9.3, false, 8);
        }
        y += 6;
      }
    }

    if (section === 'projects' && (content.projects || []).length > 0) {
      drawSectionTitle('Projects');
      for (const proj of content.projects) {
        ensureSpace(28);
        doc.setFont(fontChoice, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(17, 24, 39);
        const titleStr = pdfSafeText(proj.role ? `${proj.name} (${proj.role})` : proj.name);
        if (proj.link) {
          doc.setFont(fontChoice, 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(ar, ag, ab);
          doc.text(pdfSafeText(proj.link), pageWidth - margin, y, { align: 'right' });
        }
        doc.setFont(fontChoice, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(17, 24, 39);
        const projTitleLines = doc.splitTextToSize(titleStr, proj.link ? maxWidth - 150 : maxWidth);
        for (const line of projTitleLines) {
          doc.text(line, margin, y);
          y += 12;
        }
        if (proj.technologies) {
          drawWrappedText(`Stack: ${proj.technologies}`, 8.8, false, 0, [107, 114, 128]);
        }
        for (const bullet of (proj.bullets || []).filter((b) => b && b.trim())) {
          drawWrappedText(`•  ${bullet}`, 9.3, false, 8);
        }
        y += 6;
      }
    }

    if (section === 'education' && (content.education || []).length > 0) {
      drawSectionTitle('Education');
      for (const edu of content.education) {
        ensureSpace(28);
        const dates = [edu.startDate, edu.endDate].filter(Boolean).join(' – ');
        if (dates) {
          doc.setFont(fontChoice, 'normal');
          doc.setFontSize(9);
          doc.setTextColor(107, 114, 128);
          doc.text(pdfSafeText(dates), pageWidth - margin, y, { align: 'right' });
        }
        doc.setFont(fontChoice, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(17, 24, 39);
        const degText = pdfSafeText(`${edu.degree}${edu.field ? ` in ${edu.field}` : ''}`);
        const degLines = doc.splitTextToSize(degText, dates ? maxWidth - 110 : maxWidth);
        for (const line of degLines) {
          doc.text(line, margin, y);
          y += 13;
        }
        const sub = [edu.institution, edu.gpa ? `GPA: ${edu.gpa}` : ''].filter(Boolean).join(' · ');
        if (sub) {
          drawWrappedText(sub, 9, false, 0, [75, 85, 99]);
        }
        if (edu.highlights) {
          drawWrappedText(edu.highlights, 9, false, 0, [75, 85, 99]);
        }
        y += 5;
      }
    }

    if (section === 'skills' && (content.skills || []).length > 0) {
      drawSectionTitle('Skills');
      drawWrappedText(content.skills.join('  •  '), 9.3);
      y += 8;
    }

    if (section === 'certifications' && (content.certifications || []).length > 0) {
      drawSectionTitle('Certifications');
      for (const cert of content.certifications) {
        const line = [cert.name, cert.issuer, cert.date].filter(Boolean).join(' — ');
        drawWrappedText(`•  ${line}`, 9.3, false, 4);
      }
      y += 8;
    }

    if (section === 'achievements' && (content.achievements || []).length > 0) {
      drawSectionTitle('Achievements');
      for (const ach of content.achievements.filter((a) => a && a.trim())) {
        drawWrappedText(`•  ${ach}`, 9.3, false, 4);
      }
      y += 8;
    }
  }

  for (const custom of content.customSections || []) {
    if (!custom.title || (custom.items || []).length === 0) continue;
    drawSectionTitle(custom.title);
    for (const item of custom.items.filter((i) => i && i.trim())) {
      drawWrappedText(`•  ${item}`, 9.3, false, 4);
    }
    y += 8;
  }

  const safeName = (fileName || personalInfo.fullName || 'resume')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'resume';
  doc.save(`${safeName}.pdf`);
}

export async function exportResumeToDocx(content: ResumeContent, fileName = 'resume') {
  const styleConfig = content.styleConfig || {
    accentColor: '#635BFF',
    fontFamily: 'sans',
    density: 'balanced',
    layout: 'single-column',
  };
  const personalInfo = content.personalInfo || {
    fullName: 'Your Name',
    headline: '',
    email: '',
    phone: '',
    location: '',
    website: '',
    linkedinUrl: '',
  };

  const accentHex = (styleConfig.accentColor || '#635BFF').replace('#', '');
  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: personalInfo.fullName || 'Your Name',
          bold: true,
          size: 36,
          color: '111827',
        }),
      ],
      spacing: { after: 60 },
    })
  );

  if (personalInfo.headline) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: personalInfo.headline,
            size: 22,
            color: accentHex,
          }),
        ],
        spacing: { after: 80 },
      })
    );
  }

  const contacts = [
    personalInfo.email,
    personalInfo.phone,
    personalInfo.location,
    personalInfo.website,
    personalInfo.linkedinUrl,
  ].filter(Boolean);

  if (contacts.length > 0) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: contacts.join('  |  '),
            size: 18,
            color: '4B5563',
          }),
        ],
        border: {
          bottom: { color: accentHex, space: 6, style: BorderStyle.SINGLE, size: 12 },
        },
        spacing: { after: 180 },
      })
    );
  }

  const addSectionHeading = (title: string) => {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [
          new TextRun({
            text: title.toUpperCase(),
            bold: true,
            size: 21,
            color: accentHex,
          }),
        ],
        border: {
          bottom: { color: 'E5E7EB', space: 3, style: BorderStyle.SINGLE, size: 6 },
        },
        spacing: { before: 180, after: 100 },
      })
    );
  };

  const hidden = new Set(content.hiddenSections || []);
  const order: ResumeSectionKey[] = content.sectionOrder?.length
    ? content.sectionOrder
    : ['summary', 'experience', 'projects', 'skills', 'education', 'certifications', 'achievements'];

  for (const section of order) {
    if (hidden.has(section)) continue;

    if (section === 'summary' && content.summary?.trim()) {
      addSectionHeading('Professional Summary');
      children.push(
        new Paragraph({
          children: [new TextRun({ text: content.summary.trim(), size: 20, color: '1F2937' })],
          spacing: { after: 120 },
        })
      );
    }

    if (section === 'experience' && (content.experience || []).length > 0) {
      addSectionHeading('Experience');
      for (const exp of content.experience) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `${exp.role || 'Role'}${exp.company ? ` — ${exp.company}` : ''}`,
                bold: true,
                size: 21,
                color: '111827',
              }),
              new TextRun({
                text: `   ${[exp.startDate, exp.endDate].filter(Boolean).join(' – ')}`,
                size: 18,
                color: '6B7280',
              }),
            ],
            spacing: { before: 80, after: 40 },
          })
        );
        if (exp.location) {
          children.push(
            new Paragraph({
              children: [new TextRun({ text: exp.location, italics: true, size: 18, color: '6B7280' })],
              spacing: { after: 40 },
            })
          );
        }
        for (const bullet of (exp.bullets || []).filter((b) => b && b.trim())) {
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              children: [new TextRun({ text: bullet, size: 19, color: '1F2937' })],
              spacing: { after: 40 },
            })
          );
        }
      }
    }

    if (section === 'projects' && (content.projects || []).length > 0) {
      addSectionHeading('Projects');
      for (const proj of content.projects) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: proj.name, bold: true, size: 21, color: '111827' }),
              ...(proj.technologies
                ? [new TextRun({ text: `  (${proj.technologies})`, size: 18, color: '6B7280' })]
                : []),
            ],
            spacing: { before: 80, after: 40 },
          })
        );
        for (const bullet of (proj.bullets || []).filter((b) => b && b.trim())) {
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              children: [new TextRun({ text: bullet, size: 19, color: '1F2937' })],
              spacing: { after: 40 },
            })
          );
        }
      }
    }

    if (section === 'education' && (content.education || []).length > 0) {
      addSectionHeading('Education');
      for (const edu of content.education) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `${edu.degree}${edu.field ? ` in ${edu.field}` : ''}`,
                bold: true,
                size: 21,
                color: '111827',
              }),
              new TextRun({
                text: `   ${[edu.startDate, edu.endDate].filter(Boolean).join(' – ')}`,
                size: 18,
                color: '6B7280',
              }),
            ],
            spacing: { before: 80, after: 30 },
          })
        );
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: [edu.institution, edu.gpa ? `GPA: ${edu.gpa}` : '', edu.highlights]
                  .filter(Boolean)
                  .join(' · '),
                size: 19,
                color: '4B5563',
              }),
            ],
            spacing: { after: 60 },
          })
        );
      }
    }

    if (section === 'skills' && (content.skills || []).length > 0) {
      addSectionHeading('Skills');
      children.push(
        new Paragraph({
          children: [new TextRun({ text: content.skills.join('  •  '), size: 19, color: '1F2937' })],
          spacing: { after: 100 },
        })
      );
    }

    if (section === 'certifications' && (content.certifications || []).length > 0) {
      addSectionHeading('Certifications');
      for (const cert of content.certifications) {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            children: [
              new TextRun({
                text: [cert.name, cert.issuer, cert.date].filter(Boolean).join(' — '),
                size: 19,
                color: '1F2937',
              }),
            ],
            spacing: { after: 40 },
          })
        );
      }
    }

    if (section === 'achievements' && (content.achievements || []).length > 0) {
      addSectionHeading('Achievements');
      for (const ach of content.achievements.filter((a) => a && a.trim())) {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            children: [new TextRun({ text: ach, size: 19, color: '1F2937' })],
            spacing: { after: 40 },
          })
        );
      }
    }
  }

  for (const custom of content.customSections || []) {
    if (!custom.title || (custom.items || []).length === 0) continue;
    addSectionHeading(custom.title);
    for (const item of custom.items.filter((i) => i && i.trim())) {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          children: [new TextRun({ text: item, size: 19, color: '1F2937' })],
          spacing: { after: 40 },
        })
      );
    }
  }

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 720, bottom: 720, left: 720 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  const safeName = (fileName || personalInfo.fullName || 'resume')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'resume';
  triggerBlobDownload(blob, `${safeName}.docx`);
}

export function exportCoverLetterToPdf(title: string, content: string) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const margin = 56;
  const maxWidth = doc.internal.pageSize.getWidth() - margin * 2;
  let y = 64;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(17, 24, 39);
  const titleLines = doc.splitTextToSize(pdfSafeText(title || 'Cover Letter'), maxWidth);
  for (const line of titleLines) {
    doc.text(line, margin, y);
    y += 18;
  }
  y += 10;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(31, 41, 55);
  const lines = doc.splitTextToSize(pdfSafeText(content), maxWidth);
  for (const line of lines) {
    if (y > doc.internal.pageSize.getHeight() - 56) {
      doc.addPage();
      y = 56;
    }
    doc.text(line, margin, y);
    y += 16;
  }
  const safe = (title || 'cover-letter')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'cover-letter';
  doc.save(`${safe}.pdf`);
}

export async function exportCoverLetterToDocx(title: string, content: string) {
  const paragraphs = content
    .split(/\n\n+/)
    .filter((b) => b.trim())
    .map(
      (block) =>
        new Paragraph({
          alignment: AlignmentType.LEFT,
          children: [new TextRun({ text: block.trim(), size: 22, color: '1F2937' })],
          spacing: { after: 180 },
        })
    );

  const wordDoc = new Document({
    sections: [{ children: paragraphs.length > 0 ? paragraphs : [new Paragraph({ children: [new TextRun(content)] })] }],
  });

  const blob = await Packer.toBlob(wordDoc);
  const safe = (title || 'cover-letter')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'cover-letter';
  triggerBlobDownload(blob, `${safe}.docx`);
}

const MAX_TEXT_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_BINARY_UPLOAD_BYTES = 3 * 1024 * 1024;

export async function extractUploadInput(
  file: File
): Promise<{ rawText: string; fileBase64: string; mimeType: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'docx' || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    if (file.size > MAX_TEXT_UPLOAD_BYTES) {
      throw new Error('DOCX file is larger than 10 MB. Please upload a smaller document.');
    }
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    if (!result.value.trim()) {
      throw new Error('No readable text found inside this DOCX file.');
    }
    return { rawText: result.value, fileBase64: '', mimeType: '' };
  }

  if (ext === 'txt' || ext === 'md' || file.type.startsWith('text/')) {
    if (file.size > MAX_TEXT_UPLOAD_BYTES) {
      throw new Error('Text file is larger than 10 MB. Please upload a smaller file.');
    }
    const rawText = await file.text();
    if (!rawText.trim()) {
      throw new Error('The uploaded text file is empty.');
    }
    return { rawText, fileBase64: '', mimeType: '' };
  }

  const allowedExt = ['pdf', 'png', 'jpg', 'jpeg', 'webp'];
  if (!allowedExt.includes(ext) && !file.type.startsWith('image/') && file.type !== 'application/pdf') {
    throw new Error('Unsupported file format. Please upload PDF, DOCX, TXT, PNG, or JPG.');
  }

  if (file.size > MAX_BINARY_UPLOAD_BYTES) {
    throw new Error(
      'PDF and image uploads must be under 3 MB for serverless processing (or upload DOCX/TXT up to 10 MB).'
    );
  }

  // PDF or scanned image -> encode as base64 for Gemini multimodal document/OCR understanding
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });

  const mimeType =
    file.type ||
    (ext === 'pdf'
      ? 'application/pdf'
      : ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : 'image/jpeg');

  return { rawText: '', fileBase64: base64, mimeType };
}
