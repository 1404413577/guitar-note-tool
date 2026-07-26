const MAX_ARCHIVE_SIZE = 25 * 1024 * 1024;
const MAX_MARKDOWN_SIZE = 5 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_SIZE = 50 * 1024 * 1024;
const MAX_FILE_COUNT = 500;

const unquote = (value) => {
  const trimmed = value.trim();
  if (!trimmed) return '';

  if ((trimmed.startsWith('"') && trimmed.endsWith('"'))
    || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    try {
      return trimmed.startsWith('"') ? JSON.parse(trimmed) : trimmed.slice(1, -1);
    } catch {
      return trimmed.slice(1, -1);
    }
  }

  return trimmed;
};

const parseTags = (value) => {
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
  } catch {
    // Fall through to the legacy comma-separated format.
  }

  const bracketContent = value.match(/^\[(.*)\]$/)?.[1] ?? value;
  return bracketContent.split(',').map(tag => unquote(tag)).filter(Boolean);
};

export const parseMarkdown = (rawContent) => {
  const normalizedContent = String(rawContent || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = normalizedContent.match(/^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/);
  const meta = { title: '导入的笔记', category: 'practice', tags: [] };
  let content = normalizedContent;

  if (match) {
    content = match[2].trim();
    const metaLines = match[1].split('\n');

    for (const line of metaLines) {
      const separator = line.indexOf(':');
      if (separator === -1) continue;
      const key = line.slice(0, separator).trim().toLowerCase();
      const value = line.slice(separator + 1).trim();

      if (key === 'title') meta.title = unquote(value) || meta.title;
      if (key === 'category') meta.category = value.includes('乐理') || value === 'theory' ? 'theory' : 'practice';
      if (key === 'tags') meta.tags = parseTags(value);
    }
  } else {
    const firstLine = normalizedContent.split('\n')[0] || '';
    if (firstLine.startsWith('# ')) meta.title = firstLine.slice(2).trim() || meta.title;
  }

  return { ...meta, content };
};

const assertFileSize = (file) => {
  const limit = file.name.toLowerCase().endsWith('.zip') ? MAX_ARCHIVE_SIZE : MAX_MARKDOWN_SIZE;
  if (file.size > limit) {
    throw new Error(`文件过大，单个${file.name.toLowerCase().endsWith('.zip') ? '压缩包' : ' Markdown 文件'}不能超过 ${limit / 1024 / 1024} MB`);
  }
};

export const processImportFile = async (file) => {
  if (!file?.name) throw new Error('请选择要导入的文件');
  assertFileSize(file);

  const fileName = file.name.toLowerCase();
  if (fileName.endsWith('.md')) {
    return [parseMarkdown(await file.text())];
  }

  if (!fileName.endsWith('.zip')) {
    throw new Error('不支持的文件格式，请上传 .md 或 .zip 文件');
  }

  const { default: JSZip } = await import('jszip');
  const contents = await JSZip.loadAsync(file);
  const markdownEntries = Object.entries(contents.files).filter(([name, entry]) => (
    !entry.dir && name.toLowerCase().endsWith('.md') && !name.split(/[\\/]/).includes('..')
  ));

  if (markdownEntries.length > MAX_FILE_COUNT) {
    throw new Error(`压缩包内 Markdown 文件不能超过 ${MAX_FILE_COUNT} 个`);
  }

  const notesData = [];
  let totalSize = 0;
  for (const [, zipEntry] of markdownEntries) {
    const rawContent = await zipEntry.async('text');
    totalSize += new Blob([rawContent]).size;
    if (totalSize > MAX_TOTAL_UNCOMPRESSED_SIZE) {
      throw new Error('压缩包解压后的 Markdown 内容超过 50 MB');
    }
    notesData.push(parseMarkdown(rawContent));
  }

  return notesData;
};
