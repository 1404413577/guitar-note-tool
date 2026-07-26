// src/utils/import.js
import JSZip from 'jszip';

/**
 * 简易的前置内容（Frontmatter）解析器
 * 用于解析导出时生成的 YAML 格式元数据
 */
const parseMarkdown = (rawContent) => {
  // 匹配开头由 --- 包裹的 Frontmatter 区域
  const regex = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/;
  const match = rawContent.match(regex);
  
  let meta = {
    title: '导入的笔记',
    category: 'practice',
    tags: [],
  };
  let content = rawContent;

  if (match) {
    const metaBlock = match[1];
    content = match[2].trim();

    // 提取标题
    const titleMatch = metaBlock.match(/title:\s*(.*)/);
    if (titleMatch) meta.title = titleMatch[1].trim();

    // 提取分类
    const catMatch = metaBlock.match(/category:\s*(.*)/);
    if (catMatch) {
      meta.category = catMatch[1].includes('乐理') ? 'theory' : 'practice';
    }

    // 提取标签
    const tagsMatch = metaBlock.match(/tags:\s*\[(.*?)\]/);
    if (tagsMatch && tagsMatch[1]) {
      meta.tags = tagsMatch[1].split(',').map(t => t.trim()).filter(t => t);
    }
  } else {
    // 如果没有 Frontmatter，尝试将第一行的 H1 标题作为笔记标题
    const lines = rawContent.split('\n');
    if (lines.length > 0 && lines[0].startsWith('# ')) {
      meta.title = lines[0].replace('# ', '').trim();
    }
  }

  return { ...meta, content };
};

/**
 * 处理上传的文件，返回解析后的笔记数据数组
 */
export const processImportFile = async (file) => {
  const notesData = [];

  if (file.name.endsWith('.zip')) {
    const zip = new JSZip();
    const contents = await zip.loadAsync(file);
    
    // 遍历 ZIP 包内的所有文件
    for (const [filename, zipEntry] of Object.entries(contents.files)) {
      if (!zipEntry.dir && filename.endsWith('.md')) {
        const rawContent = await zipEntry.async('text');
        notesData.push(parseMarkdown(rawContent));
      }
    }
  } else if (file.name.endsWith('.md')) {
    // 处理单篇 MD 文件
    const text = await file.text();
    notesData.push(parseMarkdown(text));
  } else {
    throw new Error('不支持的文件格式，请上传 .md 或 .zip 文件');
  }

  return notesData;
};