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
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [99, 91, 255];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [isNaN(r) ? 99 : r, isNaN(g) ? 91 : g, isNaN(b) ? 255 : b];
}

export function exportResumeToPdf(content: ResumeContent, fileName = 'resume') {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const [ar, ag, ab] = hexToRgb(content.styleConfig.accentColor || '#635BFF');
  const fontChoice =
    content.styleConfig.fontFamily === 'serif'
      ? 'times'
      : content.styleConfig.fontFamily === 'mono'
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
  doc.text(content.personalInfo.fullName || 'Your Name', margin, y);
  y += 18;

  if (content.personalInfo.headline) {
    doc.setFont(fontChoice, 'normal');
    doc.setFontSize(11);
    doc.setTextColor(ar, ag, ab);
    doc.text(content.personalInfo.headline, margin, y);
    y += 15;
  }

  const contacts = [
    content.personalInfo.email,
    content.personalInfo.phone,
    content.personalInfo.location,
    content.personalInfo.website,
    content.personalInfo.linkedinUrl,
  ].filter(Boolean);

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
    doc.text(title.toUpperCase(), margin, y);
    y += 4;
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.7);
    doc.line(margin, y, pageWidth - margin, y);
    y += 13;
  };

  const drawWrappedText = (text: string, fontSize = 9.5, bold = false, indent = 0, color: [number, number, number] = [31, 41, 55]) => {
    doc.setFont(fontChoice, bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, maxWidth - indent);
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

    if (section === 'experience' && content.experience.length > 0) {
      drawSectionTitle('Experience');
      for (const exp of content.experience) {
        ensureSpace(34);
        doc.setFont(fontChoice, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(17, 24, 39);
        doc.text(`${exp.role} — ${exp.company}`, margin, y);
        const dates = [exp.startDate, exp.endDate].filter(Boolean).join(' – ');
        if (dates) {
          doc.setFont(fontChoice, 'normal');
          doc.setFontSize(9);
          doc.setTextColor(107, 114, 128);
          doc.text(dates, pageWidth - margin, y, { align: 'right' });
        }
        y += 13;
        if (exp.location) {
          doc.setFont(fontChoice, 'italic');
          doc.setFontSize(8.8);
          doc.setTextColor(107, 114, 128);
          doc.text(exp.location, margin, y);
          y += 12;
        }
        for (const bullet of exp.bullets.filter((b) => b.trim())) {
          drawWrappedText(`•  ${bullet}`, 9.3, false, 8);
        }
        y += 6;
      }
    }

    if (section === 'projects' && content.projects.length > 0) {
      drawSectionTitle('Projects');
      for (const proj of content.projects) {
        ensureSpace(28);
        doc.setFont(fontChoice, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(17, 24, 39);
        const titleStr = proj.role ? `${proj.name} (${proj.role})` : proj.name;
        doc.text(titleStr, margin, y);
        if (proj.link) {
          doc.setFont(fontChoice, 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(ar, ag, ab);
          doc.text(proj.link, pageWidth - margin, y, { align: 'right' });
        }
        y += 12;
        if (proj.technologies) {
          drawWrappedText(`Stack: ${proj.technologies}`, 8.8, false, 0, [107, 114, 128]);
        }
        for (const bullet of proj.bullets.filter((b) => b.trim())) {
          drawWrappedText(`•  ${bullet}`, 9.3, false, 8);
        }
        y += 6;
      }
    }

    if (section === 'education' && content.education.length > 0) {
      drawSectionTitle('Education');
      for (const edu of content.education) {
        ensureSpace(28);
        doc.setFont(fontChoice, 'bold');
        doc.setFontSize(10);
        doc.setTextColor(17, 24, 39);
        doc.text(`${edu.degree}${edu.field ? ` in ${edu.field}` : ''}`, margin, y);
        const dates = [edu.startDate, edu.endDate].filter(Boolean).join(' – ');
        if (dates) {
          doc.setFont(fontChoice, 'normal');
          doc.setFontSize(9);
          doc.setTextColor(107, 114, 128);
          doc.text(dates, pageWidth - margin, y, { align: 'right' });
        }
        y += 13;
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

    if (section === 'skills' && content.skills.length > 0) {
      drawSectionTitle('Skills');
      drawWrappedText(content.skills.join('  •  '), 9.3);
      y += 8;
    }

    if (section === 'certifications' && content.certifications.length > 0) {
      drawSectionTitle('Certifications');
      for (const cert of content.certifications) {
        const line = [cert.name, cert.issuer, cert.date].filter(Boolean).join(' — ');
        drawWrappedText(`•  ${line}`, 9.3, false, 4);
      }
      y += 8;
    }

    if (section === 'achievements' && content.achievements.length > 0) {
      drawSectionTitle('Achievements');
      for (const ach of content.achievements.filter((a) => a.trim())) {
        drawWrappedText(`•  ${ach}`, 9.3, false, 4);
      }
      y += 8;
    }
  }

  for (const custom of content.customSections || []) {
    if (!custom.title || custom.items.length === 0) continue;
    drawSectionTitle(custom.title);
    for (const item of custom.items.filter((i) => i.trim())) {
      drawWrappedText(`•  ${item}`, 9.3, false, 4);
    }
    y += 8;
  }

  const safeName = (fileName || content.personalInfo.fullName || 'resume')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  doc.save(`${safeName}.pdf`);
}

export async function exportResumeToDocx(content: ResumeContent, fileName = 'resume') {
  const accentHex = (content.styleConfig.accentColor || '#635BFF').replace('#', '');
  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: content.personalInfo.fullName || 'Your Name',
          bold: true,
          size: 36,
          color: '111827',
        }),
      ],
      spacing: { after: 60 },
    })
  );

  if (content.personalInfo.headline) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: content.personalInfo.headline,
            size: 22,
            color: accentHex,
          }),
        ],
        spacing: { after: 80 },
      })
    );
  }

  const contacts = [
    content.personalInfo.email,
    content.personalInfo.phone,
    content.personalInfo.location,
    content.personalInfo.website,
    content.personalInfo.linkedinUrl,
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

    if (section === 'experience' && content.experience.length > 0) {
      addSectionHeading('Experience');
      for (const exp of content.experience) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${exp.role} — ${exp.company}`, bold: true, size: 21, color: '111827' }),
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
        for (const bullet of exp.bullets.filter((b) => b.trim())) {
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

    if (section === 'projects' && content.projects.length > 0) {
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
        for (const bullet of proj.bullets.filter((b) => b.trim())) {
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

    if (section === 'education' && content.education.length > 0) {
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

    if (section === 'skills' && content.skills.length > 0) {
      addSectionHeading('Skills');
      children.push(
        new Paragraph({
          children: [new TextRun({ text: content.skills.join('  •  '), size: 19, color: '1F2937' })],
          spacing: { after: 100 },
        })
      );
    }

    if (section === 'certifications' && content.certifications.length > 0) {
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

    if (section === 'achievements' && content.achievements.length > 0) {
      addSectionHeading('Achievements');
      for (const ach of content.achievements.filter((a) => a.trim())) {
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
    if (!custom.title || custom.items.length === 0) continue;
    addSectionHeading(custom.title);
    for (const item of custom.items.filter((i) => i.trim())) {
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
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (fileName || content.personalInfo.fullName || 'resume')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  a.href = url;
  a.download = `${safeName}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportCoverLetterToPdf(title: string, content: string) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const margin = 56;
  const maxWidth = doc.internal.pageSize.getWidth() - margin * 2;
  let y = 64;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(17, 24, 39);
  doc.text(title || 'Cover Letter', margin, y);
  y += 24;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(31, 41, 55);
  const lines = doc.splitTextToSize(content, maxWidth);
  for (const line of lines) {
    if (y > doc.internal.pageSize.getHeight() - 56) {
      doc.addPage();
      y = 56;
    }
    doc.text(line, margin, y);
    y += 16;
  }
  const safe = (title || 'cover-letter').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`${safe}.pdf`);
}

export async function exportCoverLetterToDocx(title: string, content: string) {
  const paragraphs = content.split(/\n\n+/).map(
    (block) =>
      new Paragraph({
        alignment: AlignmentType.LEFT,
        children: [new TextRun({ text: block.trim(), size: 22, color: '1F2937' })],
        spacing: { after: 180 },
      })
  );

  const wordDoc = new Document({
    sections: [{ children: paragraphs }],
  });

  const blob = await Packer.toBlob(wordDoc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safe = (title || 'cover-letter').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  a.href = url;
  a.download = `${safe}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function extractUploadInput(
  file: File
): Promise<{ rawText: string; fileBase64: string; mimeType: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'docx' || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    return { rawText: result.value, fileBase64: '', mimeType: '' };
  }

  if (ext === 'txt' || ext === 'md' || file.type.startsWith('text/')) {
    const rawText = await file.text();
    return { rawText, fileBase64: '', mimeType: '' };
  }

  // PDF or scanned image -> encode as base64 for Gemini multimodal document/OCR understanding
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

  const mimeType =
    file.type || (ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : 'image/jpeg');

  return { rawText: '', fileBase64: base64, mimeType };
}
