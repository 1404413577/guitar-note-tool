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

  <el-dialog v-model="fretSettings.visible" title="指板设置" width="min(520px, calc(100vw - 32px))">
    <div class="fret-form">
      <div class="fret-form-item">
        <div class="fret-label">调弦预设</div>
        <el-select v-model="fretSettings.preset" aria-label="调弦预设" @change="applyTuningPreset">
          <el-option v-for="preset in TUNING_PRESETS" :key="preset.id" :label="preset.label" :value="preset.id" />
        </el-select>
      </div>
      <div class="fret-form-item">
        <div class="fret-label">弦音（高音弦到低音弦）</div>
        <el-input
          v-model="fretSettings.tuning"
          aria-label="自定义调弦音高"
          placeholder="E4 B3 G3 D3 A2 E2"
          @input="fretSettings.preset = 'custom'"
        />
      </div>
      <div class="fret-settings-grid">
        <div class="fret-form-item">
          <div class="fret-label">变调夹</div>
          <el-select v-model="fretSettings.capo" aria-label="变调夹品位">
            <el-option v-for="fret in 13" :key="fret - 1" :label="fret === 1 ? '不使用' : `${fret - 1} 品`" :value="fret - 1" />
          </el-select>
        </div>
        <div class="fret-form-item">
          <div class="fret-label">调性偏好</div>
          <el-select v-model="fretSettings.key" aria-label="乐理识别调性">
            <el-option v-for="keyOption in KEY_OPTIONS" :key="keyOption.value" :label="keyOption.label" :value="keyOption.value" />
          </el-select>
        </div>
      </div>
      <div class="fret-form-item">
        <div class="fret-label">首格品位</div>
        <el-radio-group v-model="fretSettings.startFret" aria-label="指板首格品位">
          <el-radio-button :value="0">包含空弦</el-radio-button>
          <el-radio-button :value="1">从 1 品开始</el-radio-button>
        </el-radio-group>
      </div>
      <div class="fret-form-item">
        <div class="fret-label">指板方向</div>
        <el-radio-group v-model="fretSettings.view" aria-label="指板方向">
          <el-radio-button value="right">右手视图</el-radio-button>
          <el-radio-button value="left">左手视图</el-radio-button>
        </el-radio-group>
      </div>
    </div>
    <template #footer>
      <el-button @click="fretSettings.visible = false">取消</el-button>
      <el-button type="primary" @click="confirmFretSettings">应用设置</el-button>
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
import {
  findTuningPreset,
  KEY_OPTIONS,
  parseTuning,
  replaceFretboardBlock,
  serializeFretboard,
  TUNING_PRESETS
} from '@/utils/fretboard';
import '@/components/preview/alphatab-element.js';
import '@/components/preview/fretboard-element.js';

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
          const blockIndex = tokens.slice(0, idx).filter(token => (
            token.type === 'fence' && token.info?.trim().toLowerCase() === 'fretboard'
          )).length;
          return `<svg-fretboard data-block-index="${blockIndex}" data-board="${encodeURIComponent(tokens[idx].content)}"></svg-fretboard>`;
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

const handleInsertFretboard = () => insertTemplate(`\n\`\`\`fretboard\n@tuning E4 B3 G3 D3 A2 E2\n@capo 0\n@start 0\n@view right\n@key auto\ne |---|---|---|---|---|---|---|---|---|---|---|---|---|\nB |---|---|---|---|---|---|---|---|---|---|---|---|---|\nG |---|---|---|---|---|---|---|---|---|---|---|---|---|\nD |---|---|---|---|---|---|---|---|---|---|---|---|---|\nA |---|---|---|---|---|---|---|---|---|---|---|---|---|\nE |---|---|---|---|---|---|---|---|---|---|---|---|---|\n\`\`\`\n`);

const handleInsertAlphaTab = () => insertTemplate(`\n\`\`\`alphatex\n\\title "练习片段"\n\\tempo 80\n.\n:4 0.6 2.5 2.4 | 0.6 3.5 2.4\n\`\`\`\n`);

const fretDialog = ref({
  visible: false, sIdx: 0, fIdx: 0, text: '', color: 'default', shape: 'circle', originalText: '', blockIndex: 0, model: null
});

const fretSettings = ref({
  visible: false,
  preset: 'standard',
  tuning: TUNING_PRESETS[0].tuning,
  capo: 0,
  startFret: 0,
  view: 'right',
  key: 'auto',
  blockIndex: 0,
  model: null
});

const onFretClick = (e) => {
  const detail = e.detail;
  if (!detail) return;
  const { sIdx, fIdx, currentVal, blockIndex, model } = detail;
  
  let text = currentVal, color = 'default', shape = 'circle';
  const match = currentVal.match(/^([RBGYP])?([\[\(])(.*?)([\]\)])$/);
  if (match) {
    if (match[1]) color = match[1];
    if (match[2] === '[') shape = 'square';
    text = match[3];
  }

  fretDialog.value = { visible: true, sIdx, fIdx, text, color, shape, originalText: currentVal, blockIndex, model };
};

const confirmFretMarker = () => {
  let { sIdx, fIdx, text, color, shape, blockIndex, model } = fretDialog.value;
  if (!model?.strings?.[sIdx]) return;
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

  while (model.strings[sIdx].frets.length <= fIdx) model.strings[sIdx].frets.push('');
  model.strings[sIdx].frets[fIdx] = newValue;
  localForm.value.content = replaceFretboardBlock(localForm.value.content, blockIndex, serializeFretboard(model));
  fretDialog.value.visible = false;
  scheduleSave();
};

const clearFretMarker = () => {
  fretDialog.value.text = '';
  confirmFretMarker();
};

const onFretboardSettings = event => {
  const detail = event.detail;
  if (!detail?.model) return;
  const model = detail.model;
  const tuning = model.config.tuning;
  fretSettings.value = {
    visible: true,
    preset: findTuningPreset(tuning),
    tuning,
    capo: model.config.capo,
    startFret: model.config.startFret,
    view: model.config.view,
    key: model.config.key,
    blockIndex: detail.blockIndex,
    model
  };
};

const applyTuningPreset = presetId => {
  const preset = TUNING_PRESETS.find(item => item.id === presetId);
  if (preset?.tuning) fretSettings.value.tuning = preset.tuning;
};

const confirmFretSettings = () => {
  const settings = fretSettings.value;
  const tuningNotes = parseTuning(settings.tuning);
  const stringCount = settings.model?.strings?.length || 0;
  if (tuningNotes.length !== stringCount || tuningNotes.some(note => !note)) {
    ElMessage.error(`请输入 ${stringCount} 个有效音高，例如 E4 B3 G3 D3 A2 E2`);
    return;
  }

  const model = settings.model;
  model.config = {
    ...model.config,
    tuning: tuningNotes.map(note => note.token).join(' '),
    tuningTokens: tuningNotes.map(note => note.token),
    capo: settings.capo,
    startFret: settings.startFret,
    view: settings.view,
    key: settings.key
  };
  model.strings.forEach((stringData, index) => {
    stringData.displayName = tuningNotes[index].name;
    stringData.tuningToken = tuningNotes[index].token;
    stringData.baseMidi = tuningNotes[index].midi;
  });
  localForm.value.content = replaceFretboardBlock(
    localForm.value.content,
    settings.blockIndex,
    serializeFretboard(model)
  );
  fretSettings.value.visible = false;
  scheduleSave();
  ElMessage.success('指板设置已更新');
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
  window.addEventListener('fretboard-settings', onFretboardSettings);
  window.addEventListener('pagehide', handlePageHide);
});

onBeforeUnmount(() => {
  window.removeEventListener('fret-click', onFretClick);
  window.removeEventListener('fretboard-settings', onFretboardSettings);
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

.fret-settings-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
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

  .fret-settings-grid {
    grid-template-columns: 1fr;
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
  display: block;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  margin: 16px 0;
  padding: 16px;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  background: var(--app-surface);
  box-shadow: var(--app-shadow-sm);
}

.fretboard-toolbar,
.fretboard-meta {
  display: flex;
  align-items: center;
}

.fretboard-toolbar {
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}

.fretboard-meta {
  flex-wrap: wrap;
  gap: 6px;
}

.fretboard-meta-item {
  padding: 3px 7px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  color: var(--app-text-muted);
  font-size: 12px;
  line-height: 1.4;
}

.fretboard-settings-button {
  min-width: 88px;
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  background: var(--app-surface);
  color: var(--el-color-primary);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  touch-action: manipulation;
}

.fretboard-settings-button:hover {
  background: var(--el-color-primary-light-9);
}

.fretboard-settings-button:focus-visible {
  outline: 3px solid color-mix(in srgb, var(--app-focus-ring) 45%, transparent);
  outline-offset: 2px;
}

.fretboard-scroll {
  max-width: 100%;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
}

.fretboard-svg {
  display: block;
  min-width: max-content;
}

.fretboard-string,
.fretboard-fret {
  stroke: var(--el-border-color-darker);
}

.fretboard-string-label {
  fill: var(--el-text-color-regular);
  font-family: monospace;
  font-size: 14px;
  font-weight: 700;
}

.fretboard-fret-label {
  fill: var(--el-text-color-secondary);
  font-family: sans-serif;
  font-size: 12px;
  font-weight: 700;
}

.fretboard-marker-label {
  fill: #ffffff;
  font-family: sans-serif;
  font-size: 12px;
  font-weight: 700;
  pointer-events: none;
}

.fretboard-warning,
.fretboard-empty {
  padding: 10px 12px;
  border-left: 3px solid var(--el-color-warning);
  background: var(--el-color-warning-light-9);
  color: var(--el-text-color-primary);
  font-size: 13px;
}

.fret-zone {
  fill: transparent;
  cursor: pointer;
  transition: fill 180ms ease-out, opacity 180ms ease-out;
}

.fret-zone:hover,
.fret-zone:focus-visible {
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
  gap: 8px;
  line-height: 1.5;
}
.analysis-row.chord {
  color: var(--el-color-warning);
}
.analysis-row.scale {
  color: var(--el-color-success);
}

.analysis-row.is-primary strong {
  font-size: 14px;
  font-weight: 700;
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
  gap: 12px;
  place-items: center;
  color: #5f6368;
  text-align: center;
}

.alpha-tab-status.is-error {
  color: #b42318;
}

.alpha-tab-status-message {
  font-weight: 600;
}

.alpha-tab-error-source {
  width: 100%;
  max-height: 220px;
  box-sizing: border-box;
  margin: 0;
  padding: 12px;
  overflow: auto;
  border: 1px solid #d0d5dd;
  border-radius: 4px;
  background: #f8f9fa;
  color: #344054;
  font: 12px/1.6 monospace;
  text-align: left;
  white-space: pre;
}

.alpha-tab-retry {
  min-width: 96px;
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid #b42318;
  border-radius: 6px;
  background: #ffffff;
  color: #b42318;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.alpha-tab-retry:focus-visible {
  outline: 3px solid color-mix(in srgb, #b42318 35%, transparent);
  outline-offset: 2px;
}

@media (max-width: 767px) {
  .fretboard-card {
    padding: 12px;
  }

  .fretboard-toolbar {
    align-items: stretch;
    flex-direction: column;
    gap: 8px;
  }

  .fretboard-settings-button {
    width: 100%;
  }
}
</style>
