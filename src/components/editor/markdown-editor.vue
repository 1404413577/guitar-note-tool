<!-- src/components/editor/markdown-editor.vue -->
<template>
  <div class="editor-container" v-if="currentNote">
    <div class="editor-header">
      <el-input
        v-model="localForm.title"
        class="title-input"
        placeholder="请输入笔记标题"
        @input="debouncedSave"
      />
      <div class="meta-row">
        <el-select 
          v-model="localForm.category" 
          placeholder="分类" 
          @change="saveNow" 
          style="width: 140px"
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
          @change="saveNow"
        >
          <el-option label="音阶" value="音阶" />
          <el-option label="和弦" value="和弦" />
          <el-option label="技巧" value="技巧" />
        </el-select>

        <div style="flex: 1"></div>

        <el-dropdown @command="handleExportSingle" placement="bottom-end">
          <el-button type="info" plain icon="Download">导出笔记</el-button>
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
      @onChange="debouncedSave"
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
      </template>
    </MdEditor>
  </div>

  <div class="empty-state" v-else>
    <el-empty 
      description="请在左侧选择笔记，或点击“新建笔记”开始记录" 
      :image-size="120"
    />
  </div>

  <!-- 指板标记专属配置弹窗 -->
  <el-dialog v-model="fretDialog.visible" title="指板标记配置" width="400px">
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
import { ref, watch, computed, onMounted, onBeforeUnmount } from 'vue';
import { useNoteStore } from '@/stores/noteStore';
import { useUiStore } from '@/stores/uiStore';
import { Menu, Download } from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { MdEditor, NormalToolbar, config } from 'md-editor-v3';
import 'md-editor-v3/lib/style.css';

import { exportSingleMarkdown, exportToPdf } from '@/utils/export';
import { playGuitarNote } from '@/utils/audio';
import { analyzeFretboard } from '@/utils/musicTheory';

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
    });

    const numStrings = parsedLines.length;
    const numFrets = Math.max(...parsedLines.map(l => l.frets.length));
    const stringSpacing = 24, fretSpacing = 50, paddingX = 40, paddingY = 35; 
    const width = numFrets * fretSpacing + paddingX * 2;
    const height = (numStrings - 1) * stringSpacing + paddingY * 2;

    let svg = `<svg width="${width}" height="${height}" viewBox="-${paddingX} -${paddingY} ${width} ${height}" xmlns="http://www.w3.org/2000/svg">`;
    
    for (let i = 0; i < numStrings; i++) {
      const y = i * stringSpacing;
      svg += `<text x="-15" y="${y + 5}" font-family="monospace" font-size="14" font-weight="bold" fill="var(--el-text-color-regular)" text-anchor="end">${parsedLines[i].name}</text>`;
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
          svg += `<text x="${x}" y="${y + 4}" font-family="sans-serif" font-size="12" font-weight="bold" fill="#ffffff" text-anchor="middle">${parsed.text}</text>`;
        }
      }
    }
    
    svg += `<g class="interaction-layer">`;
    for (let i = 0; i < numStrings; i++) {
      for (let j = 0; j < numFrets; j++) {
        svg += `<rect class="fret-zone" x="${j * fretSpacing}" y="${i * stringSpacing - stringSpacing / 2}" width="${fretSpacing}" height="${stringSpacing}" data-string="${i}" data-fret="${j}" />`;
      }
    }
    svg += `</g></svg>`;

    // 调用乐理算法实时分析当前指板上的和弦与音阶
    const analysis = analyzeFretboard(parsedLines);
    let analysisHtml = '';
    if (analysis.notes.length > 0) {
      analysisHtml = `
        <div class="fret-analysis-panel">
          <div class="analysis-row"><strong>包含音名:</strong> ${analysis.notes.join(', ')}</div>
          ${analysis.chords.length > 0 ? `<div class="analysis-row chord"><strong>识别和弦:</strong> ${analysis.chords.join(' / ')}</div>` : ''}
          ${analysis.scales.length > 0 ? `<div class="analysis-row scale"><strong>匹配音阶:</strong> ${analysis.scales.join(' / ')}</div>` : ''}
        </div>
      `;
    }
    
    this.innerHTML = `<div class="fretboard-card">${svg}${analysisHtml}</div>`;

    this.querySelectorAll('.fret-zone').forEach(rect => {
      rect.addEventListener('click', () => {
        const sIdx = parseInt(rect.getAttribute('data-string'));
        const fIdx = parseInt(rect.getAttribute('data-fret'));
        
        playGuitarNote(sIdx, fIdx);

        this.dispatchEvent(new CustomEvent('fret-click', { 
          bubbles: true, composed: true, detail: { sIdx, fIdx, currentVal: parsedLines[sIdx].frets[fIdx] || '', rawData, parsedLines } 
        }));
      });
    });
  }
}
if (typeof window !== 'undefined' && !customElements.get('svg-fretboard')) customElements.define('svg-fretboard', FretboardElement);

let mdConfigured = false;
if (!mdConfigured) {
  config({
    markdownItConfig(mdit) {
      const defaultRender = mdit.renderer.rules.fence || function (tokens, idx, options, env, self) { return self.renderToken(tokens, idx, options); };
      mdit.renderer.rules.fence = function (tokens, idx, options, env, self) {
        if (tokens[idx].info && tokens[idx].info.trim().toLowerCase() === 'fretboard') {
          return `<svg-fretboard data-board="${encodeURIComponent(tokens[idx].content)}"></svg-fretboard>`;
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

const toolbars = [
  'bold', 'underline', 'italic', '-', 'title', 'strikeThrough', 'quote', 'unorderedList', 'orderedList', 'task',
  '-', 'codeRow', 'code', 'link', 'image', 'table', 0, '-', 'revoke', 'next', '=', 'pageFullscreen', 'fullscreen', 'preview', 'catalog'
];

const saveNow = () => {
  if (currentNote.value) {
    noteStore.updateNote(currentNote.value.id, {
      title: localForm.value.title,
      category: localForm.value.category,
      tags: [...localForm.value.tags],
      content: localForm.value.content
    });
  }
};

let timeoutId = null;
const debouncedSave = () => {
  if (timeoutId) clearTimeout(timeoutId);
  timeoutId = setTimeout(() => { saveNow(); }, 500);
};

watch(
  () => noteStore.currentNoteId,
  (newId) => {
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

const compressImage = (file, maxWidth = 800) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (e) => {
      const img = new Image();
      img.src = e.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        let width = img.width, height = img.height;
        if (width > maxWidth) { height = Math.round((height * maxWidth) / width); width = maxWidth; }
        canvas.width = width; canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = () => reject(new Error('图片加载失败'));
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
  });
};

const handleUploadImage = async (files, callback) => {
  try {
    ElMessage({ message: '正在压缩并插入图片...', type: 'info', duration: 2000 });
    const base64List = await Promise.all(files.map(file => compressImage(file)));
    const shortPlaceholders = base64List.map((base64, index) => `\n![图片_${index + 1}](${base64})\n`);
    callback(shortPlaceholders);
    debouncedSave();
  } catch (error) {
    ElMessage.error('图片处理失败');
  }
};

const handleInsertFretboard = () => {
  const template = `\n\`\`\`fretboard\ne |---|---|---|---|---|---|---|---|---|---|---|---|\nB |---|---|---|---|---|---|---|---|---|---|---|---|\nG |---|---|---|---|---|---|---|---|---|---|---|---|\nD |---|---|---|---|---|---|---|---|---|---|---|---|\nA |---|---|---|---|---|---|---|---|---|---|---|---|\nE |---|---|---|---|---|---|---|---|---|---|---|---|\n\`\`\`\n`;
  if (editorRef.value) {
    editorRef.value.insert(() => ({ targetValue: template, select: false, deviationStart: template.length, deviationEnd: template.length }));
  } else {
    localForm.value.content += template;
  }
  debouncedSave();
};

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
  text = text.trim();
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
  debouncedSave();
};

const clearFretMarker = () => {
  fretDialog.value.text = 'min';
  confirmFretMarker();
};

const handleExportSingle = async (command) => {
  if (command === 'md') {
    exportSingleMarkdown(currentNote.value);
    ElMessage.success('Markdown 导出成功');
  } else if (command === 'pdf') {
    const previewEl = document.querySelector('.md-editor-preview-wrapper');
    if (previewEl) {
      ElMessage.info('正在截取预览区生成 PDF...');
      try {
        await exportToPdf(previewEl, currentNote.value.title || '无标题笔记');
        ElMessage.success('单篇 PDF 导出成功！');
      } catch (error) {
        ElMessage.error('PDF 导出失败，请重试');
      }
    } else {
      ElMessage.warning('未找到预览区域，请确保编辑器右侧处于预览模式');
    }
  }
};

onMounted(() => window.addEventListener('fret-click', onFretClick));
onBeforeUnmount(() => window.removeEventListener('fret-click', onFretClick));
</script>

<style scoped>
.editor-container { display: flex; flex-direction: column; height: 100vh; background-color: var(--el-bg-color-page); }
.editor-header { padding: 16px 24px; background-color: var(--el-bg-color); border-bottom: 1px solid var(--el-border-color-light); display: flex; flex-direction: column; gap: 12px; }
.title-input :deep(.el-input__wrapper) { box-shadow: none; padding: 0; background: transparent; }
.title-input :deep(.el-input__inner) { font-size: 24px; font-weight: 600; color: var(--el-text-color-primary); }
.meta-row { display: flex; gap: 12px; align-items: center; }
.md-editor-wrapper { flex: 1; height: 0; }
.custom-toolbar-btn { display: flex; align-items: center; gap: 4px; color: var(--el-color-warning); font-weight: 600; cursor: pointer; }
.empty-state { height: 100vh; display: flex; align-items: center; justify-content: center; background-color: var(--el-bg-color-page); }

.fret-form { display: flex; flex-direction: column; gap: 20px; }
.fret-form-item { display: flex; flex-direction: column; gap: 8px; }
.fret-label { font-weight: 600; font-size: 14px; color: var(--el-text-color-primary); }

:deep(.md-editor-code:has(svg-fretboard)) { background-color: transparent !important; box-shadow: none !important; }
:deep(.md-editor-code:has(svg-fretboard) .md-editor-code-head) { display: none !important; }
:deep(.md-editor-code:has(svg-fretboard) pre) { background-color: transparent !important; padding: 0 !important; margin: 0 !important; }
</style>

<style>
.fretboard-card { margin: 16px 0; background: var(--el-bg-color); border: 1px solid var(--el-border-color-light); border-radius: 8px; padding: 16px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03); overflow-x: auto; display: inline-block; position: relative; }
.fret-zone { fill: transparent; cursor: pointer; transition: all 0.2s ease; }
.fret-zone:hover { fill: var(--el-color-primary); opacity: 0.15; }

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
</style>