// src/utils/export.js
import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

// 统一生成 Markdown 的 Frontmatter 元数据头部
const generateFrontmatter = (note) => {
  return `---
title: ${note.title || '无标题笔记'}
category: ${note.category === 'practice' ? '练习笔记' : '乐理知识'}
tags: [${note.tags.join(', ')}]
date: ${new Date(note.updatedAt).toLocaleString()}
---

`;
};

/**
 * 导出单篇笔记为 Markdown
 */
export const exportSingleMarkdown = (note) => {
  const content = generateFrontmatter(note) + note.content;
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  saveAs(blob, `${note.title || '无标题笔记'}.md`);
};

/**
 * 导出全部笔记为 ZIP 压缩包 (内含多个 Markdown 文件)
 */
export const exportAllMarkdown = async (notes) => {
  const zip = new JSZip();
  notes.forEach((note, index) => {
    const content = generateFrontmatter(note) + note.content;
    // 防止同名文件覆盖，加上索引
    const fileName = `${note.title || '无标题笔记'}_${index}.md`;
    zip.file(fileName, content);
  });
  
  const content = await zip.generateAsync({ type: 'blob' });
  saveAs(content, '吉他学习笔记_全集.zip');
};

/**
 * 核心：将指定 DOM 元素转换为 PDF 并下载
 * @param {HTMLElement} element 要截取的 DOM 节点
 * @param {String} filename 导出的文件名
 */
export const exportToPdf = async (element, filename) => {
  if (!element) throw new Error('未找到目标渲染区域');
  
  try {
    // 使用 html2canvas 截取 DOM，配置高 DPI 保证清晰度
    const canvas = await html2canvas(element, {
      scale: 2, // 2倍缩放提高清晰度
      useCORS: true, // 允许跨域图片
      backgroundColor: '#ffffff', // 强制白底，避免深色模式下导出黑页
      windowWidth: element.scrollWidth,
      windowHeight: element.scrollHeight
    });
    
    const imgData = canvas.toDataURL('image/jpeg', 1.0);
    const pdf = new jsPDF('p', 'mm', 'a4'); // A4 纸张，纵向
    
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    // 按 A4 纸比例计算图片在 PDF 中的高度
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    
    let heightLeft = pdfHeight;
    let position = 0;

    // 第一页
    pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, pdfHeight);
    heightLeft -= pageHeight;

    // 处理超长内容的自动分页截断
    while (heightLeft > 0) {
      position = heightLeft - pdfHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, pdfHeight);
      heightLeft -= pageHeight;
    }

    pdf.save(`${filename}.pdf`);
  } catch (error) {
    console.error('PDF 转换失败:', error);
    throw error;
  }
};