<!-- src/components/editor/markdown-editor.vue -->
<template>
  <div class="editor-container" v-if="currentNote">
    <div class="editor-header">
      <div class="title-row">
        <el-input
          v-model="localForm.title"
          class="title-input"
          placeholder="请输入笔记标题"
          aria-label="笔记标题"
          @input="scheduleSave"
        />
        <button
          v-if="noteStore.saveStatus === 'error'"
          class="save-status is-error"
          type="button"
          @click="retrySave"
        >
          保存失败，点击重试
        </button>
        <span v-else class="save-status" role="status" aria-live="polite">{{ saveStatusText }}</span>
      </div>
      <div class="meta-row">
        <el-select 
          v-model="localForm.category" 
          placeholder="分类" 
          @change="saveImmediately"
          class="category-select"
        >
          <el-option label="练习笔记" value="practice" />
          <el-option label="乐理知识" value="theory" />
        </el-select>
        
        <el-select
          v-model="localForm.tags"
          multiple
          filterable
          allow-create
          default-first-option
          placeholder="输入标签并按回车创建"
          style="flex: 1"
          @change="saveImmediately"
        >
          <el-option label="音阶" value="音阶" />
          <el-option label="和弦" value="和弦" />
          <el-option label="技巧" value="技巧" />
        </el-select>

        <div style="flex: 1"></div>

        <el-dropdown @command="handleExportSingle" placement="bottom-end">
          <el-button type="info" plain :icon="Download" :loading="isExporting">导出笔记</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="md">导出为 Markdown (.md)</el-dropdown-item>
              <el-dropdown-item command="pdf">导出为 PDF (高清图文)</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>

    <MdEditor 
      :theme="uiStore.isDarkMode ? 'dark' : 'light'" 
      :toolbars="toolbars" 
      @onChange="scheduleSave"
      @onUploadImg="handleUploadImage"
      class="md-editor-wrapper" 
      ref="editorRef" 
      v-model="localForm.content"
    >
      <template #defToolbars>
        <NormalToolbar @onClick="handleInsertFretboard" title="插入指板图">
          <template #trigger>
            <div class="custom-toolbar-btn">
              <el-icon><Menu /></el-icon>
              <span>插入指板</span>
            </div>
          </template>
        </NormalToolbar>
        <NormalToolbar @onClick="handleInsertAlphaTab" title="插入 AlphaTex 曲谱">
          <template #trigger>
            <div class="custom-toolbar-btn">
              <el-icon><Tickets /></el-icon>
              <span>插入曲谱</span>
            </div>
          </template>
        </NormalToolbar>
      </template>
    </MdEditor>
  </div>

  <div class="empty-state" v-else>
    <el-empty description="请选择一篇笔记，或创建新的练习记录" :image-size="120">
      <el-button type="primary" :loading="isCreating" @click="createFirstNote">新建笔记</el-button>
    </el-empty>
  </div>

  <!-- 指板标记专属配置弹窗 -->
  <el-dialog v-model="fretDialog.visible" title="指板标记配置" width="min(400px, calc(100vw - 32px))">
    <div class="fret-form">
      <div class="fret-form-item">
        <div class="fret-label">标记内容 (字母/数字)</div>
        <el-input v-model="fretDialog.text" placeholder="例如: 1, A, b3 (留空则清除)" clearable @keyup.enter="confirmFretMarker" />
      </div>
      <div class="fret-form-item">
        <div class="fret-label">外框形状</div>
        <el-radio-group v-model="fretDialog.shape">
          <el-radio-button value="circle">圆形</el-radio-button>
          <el-radio-button value="square">方框</el-radio-button>
        </el-radio-group>
      </div>
      <div class="fret-form-item">
        <div class="fret-label">标记颜色</div>
        <el-radio-group v-model="fretDialog.color">
          <el-radio-button value="default">主色</el-radio-button>
          <el-radio-button value="R">红</el-radio-button>
          <el-radio-button value="B">蓝</el-radio-button>
          <el-radio-button value="G">绿</el-radio-button>
          <el-radio-button value="Y">黄</el-radio-button>
          <el-radio-button value="P">紫</el-radio-button>
        </el-radio-group>
      </div>
    </div>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="fretDialog.visible = false">取消</el-button>
        <el-button type="danger" @click="clearFretMarker" v-if="fretDialog.originalText">清除标记</el-button>
        <el-button type="primary" @click="confirmFretMarker">确认保存</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, watch, computed, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { useNoteStore } from '@/stores/noteStore';
import { useUiStore } from '@/stores/uiStore';
import { Menu, Download, Tickets } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { MdEditor, NormalToolbar, config } from 'md-editor-v3';
import 'md-editor-v3/lib/style.css';

import { exportSingleMarkdown, exportToPdf } from '@/utils/export';
import { playGuitarNote } from '@/utils/audio';
import { analyzeFretboard, resolveStringBaseMidi } from '@/utils/musicTheory';
import '@/components/preview/alphatab-element.js';

const escapeMarkup = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[character]);

// ==========================================
// 高级前端 SVG 指板生成器 (含智能乐理分析面板)
// ==========================================
class FretboardElement extends HTMLElement {
  static get observedAttributes() { return ['data-board']; }
  connectedCallback() { this.renderSVG(); }
  attributeChangedCallback(name, oldValue, newValue) {
    if (name === 'data-board' && oldValue !== newValue) this.renderSVG();
  }

  static parseMarker(val) {
    if (!val) return null;
    val = val.trim();
    const colorMap = { R: '#F56C6C', B: '#409EFF', G: '#67C23A', Y: '#E6A23C', P: '#9266F9' };
    const regex = /^([RBGYP])?([\[\(])(.*?)([\]\)])$/;
    const match = val.match(regex);
    
    if (match) {
      return {
        text: match[3],
        color: match[1] ? colorMap[match[1]] : 'var(--el-color-primary)',
        shape: match[2] === '[' ? 'square' : 'circle'
      };
    }
    return { text: val, color: 'var(--el-color-primary)', shape: 'circle' };
  }

  renderSVG() {
    const rawData = decodeURIComponent(this.getAttribute('data-board') || '');
    const lines = rawData.trim().split('\n').map(l => l.trim()).filter(l => l);
    if (lines.length === 0) return;

    const parsedLines = lines.map(line => {
      const firstPipe = line.indexOf('|');
      if (firstPipe === -1) return { name: '', frets: [] };
      const name = line.substring(0, firstPipe).trim();
      let fretsStr = line.substring(firstPipe + 1).trim();
      if (fretsStr.endsWith('|')) fretsStr = fretsStr.slice(0, -1);
      return { name, frets: fretsStr.split('|').map(f => f.replace(/-/g, '').trim()) };
    }).map((line, index, allLines) => ({
      ...line,
      baseMidi: resolveStringBaseMidi(line.name, index, allLines.length)
    }));

    const numStrings = parsedLines.length;
    const numFrets = Math.max(...parsedLines.map(l => l.frets.length));
    const stringSpacing = 24, fretSpacing = 50, paddingX = 40, paddingY = 35; 
    const width = numFrets * fretSpacing + paddingX * 2;
    const height = (numStrings - 1) * stringSpacing + paddingY * 2;

    let svg = `<svg width="${width}" height="${height}" viewBox="-${paddingX} -${paddingY} ${width} ${height}" xmlns="http://www.w3.org/2000/svg">`;
    
    for (let i = 0; i < numStrings; i++) {
      const y = i * stringSpacing;
      svg += `<text x="-15" y="${y + 5}" font-family="monospace" font-size="14" font-weight="bold" fill="var(--el-text-color-regular)" text-anchor="end">${escapeMarkup(parsedLines[i].name)}</text>`;
      svg += `<line x1="0" y1="${y}" x2="${numFrets * fretSpacing}" y2="${y}" stroke="var(--el-border-color-darker)" stroke-width="${i > (numStrings / 2 - 1) ? 2 : 1}" />`;
    }
    for (let j = 0; j <= numFrets; j++) {
      const x = j * fretSpacing;
      svg += `<line x1="${x}" y1="0" x2="${x}" y2="${(numStrings - 1) * stringSpacing}" stroke="var(--el-border-color-darker)" stroke-width="${j === 0 ? 4 : 2}" />`;
    }
    for (let j = 0; j < numFrets; j++) {
      if ([3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(j + 1)) {
        svg += `<text x="${j * fretSpacing + fretSpacing / 2}" y="${(numStrings - 1) * stringSpacing + 26}" font-family="sans-serif" font-size="12" font-weight="bold" fill="var(--el-text-color-secondary)" text-anchor="middle">${j + 1}</text>`;
      }
    }
    
    for (let i = 0; i < numStrings; i++) {
      for (let j = 0; j < parsedLines[i].frets.length; j++) {
        const markerVal = parsedLines[i].frets[j];
        if (markerVal) {
          const x = j * fretSpacing + fretSpacing / 2;
          const y = i * stringSpacing;
          const parsed = FretboardElement.parseMarker(markerVal);
          
          if (parsed.shape === 'square') {
            svg += `<rect x="${x - 11}" y="${y - 11}" width="22" height="22" rx="4" fill="${parsed.color}" />`;
          } else {
            svg += `<circle cx="${x}" cy="${y}" r="11" fill="${parsed.color}" />`;
          }
          svg += `<text x="${x}" y="${y + 4}" font-family="sans-serif" font-size="12" font-weight="bold" fill="#ffffff" text-anchor="middle">${escapeMarkup(parsed.text)}</text>`;
        }
      }
    }
    
    svg += `<g class="interaction-layer">`;
    for (let i = 0; i < numStrings; i++) {
      for (let j = 0; j < numFrets; j++) {
        const ariaLabel = `${parsedLines[i].name || `第 ${i + 1} 弦`}，第 ${j + 1} 品`;
        svg += `<rect class="fret-zone" x="${j * fretSpacing}" y="${i * stringSpacing - stringSpacing / 2}" width="${fretSpacing}" height="${stringSpacing}" data-string="${i}" data-fret="${j}" tabindex="0" role="button" aria-label="${escapeMarkup(ariaLabel)}" />`;
      }
    }
    svg += `</g></svg>`;

    // 调用乐理算法实时分析当前指板上的和弦与音阶
    const analysis = analyzeFretboard(parsedLines);
    let analysisHtml = '';
    if (analysis.notes.length > 0) {
      analysisHtml = `
        <div class="fret-analysis-panel">
          <div class="analysis-row"><strong>包含音名:</strong> ${escapeMarkup(analysis.notes.join(', '))}</div>
          ${analysis.chords.length > 0 ? `<div class="analysis-row chord"><strong>识别和弦:</strong> ${escapeMarkup(analysis.chords.join(' / '))}</div>` : ''}
          ${analysis.scales.length > 0 ? `<div class="analysis-row scale"><strong>匹配音阶:</strong> ${escapeMarkup(analysis.scales.join(' / '))}</div>` : ''}
        </div>
      `;
    }
    
    this.innerHTML = `<div class="fretboard-card">${svg}${analysisHtml}</div>`;

    const activateFret = target => {
      const rect = target.closest?.('.fret-zone');
      if (!rect) return;
      const sIdx = Number(rect.getAttribute('data-string'));
      const fIdx = Number(rect.getAttribute('data-fret'));
      const stringData = parsedLines[sIdx];
      playGuitarNote(stringData.baseMidi, fIdx + 1);
      this.dispatchEvent(new CustomEvent('fret-click', {
        bubbles: true,
        composed: true,
        detail: { sIdx, fIdx, currentVal: stringData.frets[fIdx] || '', rawData, parsedLines }
      }));
    };

    const interactionLayer = this.querySelector('.interaction-layer');
    interactionLayer?.addEventListener('click', event => activateFret(event.target));
    interactionLayer?.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      activateFret(event.target);
    });
  }
}
if (typeof window !== 'undefined' && !customElements.get('svg-fretboard')) customElements.define('svg-fretboard', FretboardElement);

let mdConfigured = false;
if (!mdConfigured) {
  config({
    markdownItConfig(mdit) {
      const defaultRender = mdit.renderer.rules.fence || function (tokens, idx, options, env, self) { return self.renderToken(tokens, idx, options); };
      const defaultImageRender = mdit.renderer.rules.image || function (tokens, idx, options, env, self) { return self.renderToken(tokens, idx, options); };
      mdit.renderer.rules.image = function (tokens, idx, options, env, self) {
        tokens[idx].attrSet('loading', 'lazy');
        tokens[idx].attrSet('decoding', 'async');
        return defaultImageRender(tokens, idx, options, env, self);
      };
      mdit.renderer.rules.fence = function (tokens, idx, options, env, self) {
        if (tokens[idx].info && tokens[idx].info.trim().toLowerCase() === 'fretboard') {
          return `<svg-fretboard data-board="${encodeURIComponent(tokens[idx].content)}"></svg-fretboard>`;
        }
        if (tokens[idx].info && tokens[idx].info.trim().toLowerCase() === 'alphatex') {
          return `<alpha-tab-score data-tex="${encodeURIComponent(tokens[idx].content)}"></alpha-tab-score>`;
        }
        return defaultRender(tokens, idx, options, env, self);
      };
    }
  });
  mdConfigured = true;
}

const noteStore = useNoteStore();
const uiStore = useUiStore();
const currentNote = computed(() => noteStore.currentNote);
const localForm = ref({ title: '', category: 'practice', tags: [], content: '' });
const editorRef = ref(null);
const isExporting = ref(false);
const isCreating = ref(false);

const saveStatusText = computed(() => ({
  idle: '',
  saving: '正在保存...',
  saved: '已保存',
  error: '保存失败'
})[noteStore.saveStatus] || '');

const toolbars = [
  'bold', 'underline', 'italic', '-', 'title', 'strikeThrough', 'quote', 'unorderedList', 'orderedList', 'task',
  '-', 'codeRow', 'code', 'link', 'image', 'table', 0, 1, '-', 'revoke', 'next', '=', 'pageFullscreen', 'fullscreen', 'preview', 'catalog'
];

const getSaveTask = () => currentNote.value ? {
  noteId: currentNote.value.id,
  payload: {
    title: localForm.value.title,
    category: localForm.value.category,
    tags: [...localForm.value.tags],
    content: localForm.value.content
  }
} : null;

let timeoutId = null;
let pendingSaveTask = null;

const persistPendingSave = async () => {
  if (timeoutId) clearTimeout(timeoutId);
  timeoutId = null;
  const task = pendingSaveTask;
  pendingSaveTask = null;
  if (!task) return;
  await noteStore.persistNote(task.noteId);
};

const scheduleSave = () => {
  const task = getSaveTask();
  if (!task) return;
  noteStore.stageNoteUpdate(task.noteId, task.payload);
  pendingSaveTask = { noteId: task.noteId };
  if (timeoutId) clearTimeout(timeoutId);
  timeoutId = setTimeout(() => {
    persistPendingSave().catch(() => undefined);
  }, 500);
};

const saveImmediately = async () => {
  const task = getSaveTask();
  if (!task) return;
  noteStore.stageNoteUpdate(task.noteId, task.payload);
  pendingSaveTask = { noteId: task.noteId };
  try {
    await persistPendingSave();
  } catch {
    // The persistent save status exposes the retry action without interrupting editing.
  }
};

const retrySave = async () => {
  try {
    await noteStore.retrySave();
  } catch {
    // Keep the error state visible for another retry.
  }
};

watch(
  () => [noteStore.currentNoteId, noteStore.remoteUpdateToken],
  ([newId]) => {
    if (newId && currentNote.value) {
      localForm.value = {
        title: currentNote.value.title,
        category: currentNote.value.category,
        tags: [...currentNote.value.tags],
        content: currentNote.value.content || ''
      };
    }
  },
  { immediate: true }
);

const readOriginalImage = file => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('只能插入图片文件'));
    if (file.size > 10 * 1024 * 1024) return reject(new Error('单张图片不能超过 10 MB'));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
};

const handleUploadImage = async (files, callback) => {
  try {
    ElMessage({ message: '正在读取原图...', type: 'info', duration: 1500 });
    const originalImages = await Promise.all(files.map(file => readOriginalImage(file)));
    callback(originalImages);
    await nextTick();
    await saveImmediately();
    ElMessage.success('原图已插入并保存');
  } catch (error) {
    ElMessage.error(error.message || '图片处理失败');
  }
};

const insertTemplate = template => {
  if (editorRef.value) {
    editorRef.value.insert(() => ({ targetValue: template, select: false, deviationStart: template.length, deviationEnd: template.length }));
  } else {
    localForm.value.content += template;
  }
  scheduleSave();
};

const handleInsertFretboard = () => insertTemplate(`\n\`\`\`fretboard\ne |---|---|---|---|---|---|---|---|---|---|---|---|\nB |---|---|---|---|---|---|---|---|---|---|---|---|\nG |---|---|---|---|---|---|---|---|---|---|---|---|\nD |---|---|---|---|---|---|---|---|---|---|---|---|\nA |---|---|---|---|---|---|---|---|---|---|---|---|\nE |---|---|---|---|---|---|---|---|---|---|---|---|\n\`\`\`\n`);

const handleInsertAlphaTab = () => insertTemplate(`\n\`\`\`alphatex\n\\title "练习片段"\n\\tempo 80\n.\n:4 0.6 2.5 2.4 | 0.6 3.5 2.4\n\`\`\`\n`);

const fretDialog = ref({
  visible: false, sIdx: 0, fIdx: 0, text: '', color: 'default', shape: 'circle', originalText: '', rawData: '', parsedLines: []
});

const onFretClick = (e) => {
  const detail = e.detail;
  if (!detail) return;
  const sIdx = detail.sIdx, fIdx = detail.fIdx, currentVal = detail.currentVal, rawData = detail.rawData, parsedLines = detail.parsedLines;
  
  let text = currentVal, color = 'default', shape = 'circle';
  const match = currentVal.match(/^([RBGYP])?([\[\(])(.*?)([\]\)])$/);
  if (match) {
    if (match[1]) color = match[1];
    if (match[2] === '[') shape = 'square';
    text = match[3];
  }

  fretDialog.value = { visible: true, sIdx, fIdx, text, color, shape, originalText: currentVal, rawData, parsedLines };
};

const confirmFretMarker = () => {
  let { sIdx, fIdx, text, color, shape, rawData, parsedLines } = fretDialog.value;
  text = text.trim().slice(0, 12);
  let newValue = '';
  
  if (text) {
    if (color === 'default' && shape === 'circle') {
      newValue = text;
    } else {
      let prefix = color === 'default' ? '' : color;
      let open = shape === 'square' ? '[' : '(';
      let close = shape === 'square' ? ']' : ')';
      newValue = `${prefix}${open}${text}${close}`;
    }
  }

  parsedLines[sIdx].frets[fIdx] = newValue;
  const maxNameLen = Math.max(...parsedLines.map(p => p.name.length), 1);
  const newText = parsedLines.map(p => {
    const namePart = p.name.padStart(maxNameLen, ' ');
    const fretsPart = p.frets.map(f => f ? `-${f}-` : '---').join('|');
    return `${namePart} |${fretsPart}|`;
  }).join('\n') + '\n';

  localForm.value.content = localForm.value.content.replace(rawData.trim(), newText.trim());
  fretDialog.value.visible = false;
  scheduleSave();
};

const clearFretMarker = () => {
  fretDialog.value.text = '';
  confirmFretMarker();
};

const handleExportSingle = async (command) => {
  if (!currentNote.value || isExporting.value) return;
  isExporting.value = true;
  try {
    if (command === 'md') {
      await exportSingleMarkdown(currentNote.value);
      ElMessage.success('Markdown 导出成功');
    } else if (command === 'pdf') {
      const previewEl = document.querySelector('.md-editor-preview-wrapper');
      if (previewEl) {
        await exportToPdf(previewEl, currentNote.value.title || '无标题笔记');
        ElMessage.success('单篇 PDF 导出成功');
      } else {
        ElMessage.warning('未找到预览区域，请确保编辑器处于预览模式');
      }
    }
  } catch (error) {
    ElMessage.error(error.message || '导出失败，请重试');
  } finally {
    isExporting.value = false;
  }
};

const createFirstNote = async () => {
  isCreating.value = true;
  try {
    await noteStore.createNote();
  } catch (error) {
    ElMessage.error(error.message || '新建笔记失败');
  } finally {
    isCreating.value = false;
  }
};

const handlePageHide = () => {
  persistPendingSave()
    .catch(() => undefined)
    .finally(() => noteStore.flushPendingWrites().catch(() => undefined));
};

onMounted(() => {
  window.addEventListener('fret-click', onFretClick);
  window.addEventListener('pagehide', handlePageHide);
});

onBeforeUnmount(() => {
  window.removeEventListener('fret-click', onFretClick);
  window.removeEventListener('pagehide', handlePageHide);
  persistPendingSave().catch(() => undefined);
});
</script>

<style scoped>
.editor-container {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  background: var(--app-surface-subtle);
}

.editor-header {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 24px;
  border-bottom: 1px solid var(--app-border);
  background: var(--app-surface);
}

.title-row,
.meta-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.title-input {
  min-width: 0;
  flex: 1;
}

.title-input :deep(.el-input__wrapper) {
  padding: 0;
  background: transparent;
  box-shadow: none;
}

.title-input :deep(.el-input__inner) {
  color: var(--el-text-color-primary);
  font-size: 24px;
  font-weight: 600;
}

.save-status {
  flex: 0 0 auto;
  border: 0;
  background: transparent;
  color: var(--app-text-muted);
  font-size: 12px;
}

button.save-status.is-error {
  min-height: 36px;
  color: var(--el-color-danger);
  cursor: pointer;
  text-decoration: underline;
}

.category-select {
  width: 140px;
}

.md-editor-wrapper {
  flex: 1;
  height: 0;
}

:deep(.md-editor-preview img) {
  display: block;
  max-width: 100%;
  height: auto;
  object-fit: contain;
}

.custom-toolbar-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--el-color-primary);
  font-weight: 600;
  cursor: pointer;
}

.empty-state {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100dvh;
  padding: 72px 20px 20px;
  background: var(--app-surface-subtle);
}

.fret-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.fret-form-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.fret-label {
  color: var(--el-text-color-primary);
  font-size: 14px;
  font-weight: 600;
}

:deep(.md-editor-code:has(svg-fretboard)),
:deep(.md-editor-code:has(alpha-tab-score)) {
  background: transparent !important;
  box-shadow: none !important;
}

:deep(.md-editor-code:has(svg-fretboard) .md-editor-code-head),
:deep(.md-editor-code:has(alpha-tab-score) .md-editor-code-head) {
  display: none !important;
}

:deep(.md-editor-code:has(svg-fretboard) pre),
:deep(.md-editor-code:has(alpha-tab-score) pre) {
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
}

@media (max-width: 767px) {
  .editor-header {
    padding: 12px 12px 12px 64px;
  }

  .title-row,
  .meta-row {
    flex-wrap: wrap;
  }

  .title-input {
    flex-basis: calc(100% - 80px);
  }

  .title-input :deep(.el-input__inner) {
    font-size: 20px;
  }

  .category-select {
    width: 120px;
  }

  .meta-row > :deep(.el-select:nth-child(2)) {
    min-width: 160px;
    flex: 1;
  }
}
</style>

<style>
.fretboard-card {
  position: relative;
  display: inline-block;
  margin: 16px 0;
  padding: 16px;
  overflow-x: auto;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  background: var(--app-surface);
  box-shadow: var(--app-shadow-sm);
}

.fret-zone {
  fill: transparent;
  cursor: pointer;
  transition: fill 180ms ease-out, opacity 180ms ease-out;
}

.fret-zone:hover,
.fret-zone:focus {
  fill: var(--el-color-primary);
  opacity: 0.18;
  outline: none;
}

/* 智能乐理分析面板样式 */
.fret-analysis-panel {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed var(--el-border-color-light);
  font-size: 13px;
  color: var(--el-text-color-regular);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.analysis-row.chord {
  color: var(--el-color-warning);
  font-weight: 600;
}
.analysis-row.scale {
  color: var(--el-color-success);
  font-weight: 600;
}

.alpha-tab-score {
  display: block;
  min-height: 140px;
  margin: 16px 0;
  overflow-x: auto;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  background: #ffffff;
  color: #242424;
}

.alpha-tab-renderer {
  min-width: 560px;
  padding: 12px;
}

.alpha-tab-status {
  display: grid;
  min-height: 140px;
  padding: 24px;
  place-items: center;
  color: #5f6368;
  text-align: center;
}

.alpha-tab-status.is-error {
  color: #b42318;
}
</style>
