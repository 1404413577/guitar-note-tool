const sanitizeFileName = (name, fallback = '无标题笔记') => {
  const safeName = String(name || fallback)
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/[. ]+$/g, '')
    .slice(0, 100);
  return safeName || fallback;
};

const generateFrontmatter = (note) => `---
title: ${JSON.stringify(note.title || '无标题笔记')}
category: ${note.category === 'practice' ? 'practice' : 'theory'}
tags: ${JSON.stringify(Array.isArray(note.tags) ? note.tags : [])}
date: ${note.updatedAt || new Date().toISOString()}
---

`;

const saveBlob = async (blob, fileName) => {
  const { saveAs } = await import('file-saver');
  saveAs(blob, fileName);
};

export const exportSingleMarkdown = async (note) => {
  const content = generateFrontmatter(note) + (note.content || '');
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  await saveBlob(blob, `${sanitizeFileName(note.title)}.md`);
};

export const exportAllMarkdown = async (notes) => {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  notes.forEach((note, index) => {
    const content = generateFrontmatter(note) + (note.content || '');
    zip.file(`${sanitizeFileName(note.title)}_${index + 1}.md`, content);
  });

  const content = await zip.generateAsync({ type: 'blob' });
  await saveBlob(content, '吉他学习笔记_全集.zip');
};

export const exportFullBackup = async notes => {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const exportedAt = new Date().toISOString();
  const manifest = {
    format: 'guitar-learning-notes-backup',
    version: 1,
    storageSchemaVersion: 2,
    exportedAt,
    noteCount: notes.length,
    notes
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('README.txt', [
    '吉他学习笔记完整备份',
    `导出时间: ${exportedAt}`,
    `笔记数量: ${notes.length}`,
    '',
    '请在“吉他学习笔记”的导入入口中选择此文件进行恢复。'
  ].join('\n'));

  const content = await zip.generateAsync({ type: 'blob' });
  await saveBlob(content, `吉他学习笔记_完整备份_${exportedAt.slice(0, 10)}.guitar-notes.zip`);
};

export const exportToPdf = async (element, filename) => {
  if (!element) throw new Error('未找到目标渲染区域');

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf')
  ]);

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    windowWidth: element.scrollWidth,
    windowHeight: element.scrollHeight
  });

  const imgData = canvas.toDataURL('image/jpeg', 0.95);
  const pdf = new jsPDF('p', 'mm', 'a4');
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
  let heightLeft = pdfHeight;
  let position = 0;

  pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, pdfHeight);
  heightLeft -= pageHeight;

  while (heightLeft > 0) {
    position = heightLeft - pdfHeight;
    pdf.addPage();
    pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, pdfHeight);
    heightLeft -= pageHeight;
  }

  pdf.save(`${sanitizeFileName(filename)}.pdf`);
};
