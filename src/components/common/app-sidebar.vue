<template>
  <aside
    class="app-sidebar"
    :class="{ 'is-mobile-open': uiStore.isSidebarOpen }"
    :style="{ '--sidebar-width': `${uiStore.sidebarWidth}px` }"
    aria-label="笔记导航"
  >
    <div class="sidebar-header">
      <div class="brand-row">
        <div>
          <div class="app-name">吉他学习笔记</div>
          <div class="app-subtitle">本地练习资料库</div>
        </div>
        <el-button
          class="mobile-close"
          text
          circle
          :icon="Close"
          aria-label="关闭笔记列表"
          @click="uiStore.closeSidebar"
        />
      </div>

      <div class="header-actions">
        <el-button
          type="primary"
          :icon="Plus"
          class="new-btn"
          :loading="busyAction === 'create'"
          :disabled="isBusy"
          @click="handleCreateNote"
        >
          新建
        </el-button>

        <el-tooltip content="导入笔记 (.md 或 .zip)" placement="top" :show-after="500">
          <el-button
            :icon="Upload"
            class="action-btn"
            :loading="busyAction === 'import'"
            :disabled="isBusy"
            aria-label="导入笔记"
            @click="triggerImport"
          />
        </el-tooltip>

        <el-dropdown :disabled="isBusy" placement="bottom-end" @command="handleExportAll">
          <el-button
            :icon="Download"
            class="action-btn"
            :loading="busyAction?.startsWith('export')"
            :disabled="isBusy"
            aria-label="导出全部笔记"
          />
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="md">全部导出为 Markdown (ZIP)</el-dropdown-item>
              <el-dropdown-item command="pdf">全部导出为 PDF</el-dropdown-item>
              <el-dropdown-item command="backup" divided>完整备份（可恢复）</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>

        <input
          ref="fileInputRef"
          class="visually-hidden"
          type="file"
          accept=".md,.zip"
          @change="onFileSelected"
        />
      </div>

      <el-input
        v-model="searchQuery"
        :prefix-icon="Search"
        placeholder="搜索标题、标签或正文"
        aria-label="搜索笔记"
        clearable
        @input="onSearchInput"
      />

      <el-radio-group
        v-model="filterCategory"
        size="small"
        class="filter-group"
        aria-label="笔记分类筛选"
        @change="onFilterChange"
      >
        <el-radio-button label="all">全部</el-radio-button>
        <el-radio-button label="practice">练习</el-radio-button>
        <el-radio-button label="theory">乐理</el-radio-button>
      </el-radio-group>
    </div>

    <div v-if="noteStore.isLoading" class="sidebar-loading" aria-label="正在加载笔记">
      <el-skeleton animated :rows="6" />
    </div>
    <div v-else-if="noteStore.loadError" class="sidebar-error" role="alert">
      <el-icon><Warning /></el-icon>
      <span>{{ noteStore.loadError }}</span>
      <el-button size="small" :icon="Refresh" @click="noteStore.initNotes">重试</el-button>
    </div>
    <NoteList v-else />

    <footer class="sidebar-footer">
      <el-dropdown placement="top-start" @command="uiStore.setTheme">
        <el-button text class="theme-button" :aria-label="`主题：${uiStore.themeLabel}`">
          <el-icon><component :is="themeIcon" /></el-icon>
          <span>{{ uiStore.themeLabel }}</span>
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="system" :disabled="uiStore.themePreference === 'system'">跟随系统</el-dropdown-item>
            <el-dropdown-item command="light" :disabled="uiStore.themePreference === 'light'">浅色</el-dropdown-item>
            <el-dropdown-item command="dark" :disabled="uiStore.themePreference === 'dark'">深色</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-tooltip :content="storageTooltip" placement="top" :show-after="500">
        <span
          class="local-label"
          :class="{ 'is-warning': noteStore.storageHealth?.usageRatio >= 0.8 }"
          role="status"
          aria-live="polite"
        >
          {{ noteStore.storageStatusText }}
        </span>
      </el-tooltip>
    </footer>

    <div
      class="resize-handle"
      role="separator"
      aria-label="调整侧栏宽度"
      aria-orientation="vertical"
      @pointerdown="startDrag"
    />

    <div v-if="isRenderingAll" class="offscreen-render-container" aria-hidden="true">
      <div ref="allNotesPdfRef">
        <AllNotesPdf :notes="noteStore.notes" @ready="handleAllNotesReady" />
      </div>
    </div>
  </aside>
</template>

<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { Close, Download, Monitor, Moon, Plus, Refresh, Search, Sunny, Upload, Warning } from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { useNoteStore } from '@/stores/noteStore';
import { useUiStore } from '@/stores/uiStore';
import { exportAllMarkdown, exportFullBackup, exportToPdf } from '@/utils/export';
import { processImportFile } from '@/utils/import';
import NoteList from '../notes/note-list.vue';

const AllNotesPdf = defineAsyncComponent(() => import('@/components/export/all-notes-pdf.vue'));
const noteStore = useNoteStore();
const uiStore = useUiStore();
const searchQuery = computed({
  get: () => noteStore.searchQuery,
  set: value => noteStore.setSearchQuery(value)
});
const filterCategory = computed({
  get: () => noteStore.filterCategory,
  set: value => noteStore.setFilterCategory(value)
});
const allNotesPdfRef = ref(null);
const isRenderingAll = ref(false);
const fileInputRef = ref(null);
const busyAction = ref('');
const isDragging = ref(false);
let pdfReadyResolver = null;
let pdfReadyRejecter = null;
let pdfReadyTimeout = null;

const isBusy = computed(() => Boolean(busyAction.value));
const themeIcon = computed(() => ({
  system: Monitor,
  light: Sunny,
  dark: Moon
})[uiStore.themePreference]);

const formatBytes = value => {
  if (!Number.isFinite(value)) return '未知';
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
};

const storageTooltip = computed(() => {
  const health = noteStore.storageHealth;
  if (!health?.supported) return '笔记只保存在当前浏览器，请定期导出备份';
  const usage = `${formatBytes(health.usage)} / ${formatBytes(health.quota)}`;
  return health.persisted
    ? `浏览器已授予持久存储，当前使用 ${usage}`
    : `当前使用 ${usage}；浏览器仍可能在空间紧张时清理数据，请定期备份`;
});

watch(() => noteStore.recoveredDraftCount, count => {
  if (count > 0) ElMessage.success(`已恢复 ${count} 篇未完成保存的笔记`);
});

watch(() => noteStore.crossTabNotice, notice => {
  if (notice) ElMessage.info(notice);
});

const handleCreateNote = async () => {
  busyAction.value = 'create';
  try {
    await noteStore.createNote();
    uiStore.closeSidebar();
  } catch (error) {
    ElMessage.error(error.message || '新建笔记失败');
  } finally {
    busyAction.value = '';
  }
};

const onSearchInput = value => noteStore.setSearchQuery(value);
const onFilterChange = value => noteStore.setFilterCategory(value);

const onDrag = event => {
  if (isDragging.value) uiStore.setSidebarWidth(event.clientX);
};

const stopDrag = () => {
  isDragging.value = false;
  document.removeEventListener('pointermove', onDrag);
  document.removeEventListener('pointerup', stopDrag);
  document.body.style.userSelect = '';
};

const startDrag = event => {
  if (window.matchMedia('(max-width: 767px)').matches) return;
  event.preventDefault();
  isDragging.value = true;
  document.addEventListener('pointermove', onDrag);
  document.addEventListener('pointerup', stopDrag);
  document.body.style.userSelect = 'none';
};

const triggerImport = () => fileInputRef.value?.click();

const onFileSelected = async event => {
  const file = event.target.files?.[0];
  if (!file) return;

  busyAction.value = 'import';
  try {
    const importedNotes = await processImportFile(file);
    if (importedNotes.length === 0) {
      ElMessage.warning('未在文件中找到有效的 Markdown 笔记');
      return;
    }
    if (importedNotes.backupMetadata) {
      await ElMessageBox.confirm(
        `完整备份包含 ${importedNotes.length} 篇笔记，恢复后将替换当前全部笔记。`,
        '恢复完整备份',
        { confirmButtonText: '确认恢复', cancelButtonText: '取消', type: 'warning' }
      );
      await noteStore.replaceAllNotes(importedNotes);
      ElMessage.success(`已从完整备份恢复 ${importedNotes.length} 篇笔记`);
    } else {
      await noteStore.createNotesBatch(importedNotes);
      ElMessage.success(`成功导入 ${importedNotes.length} 篇笔记`);
    }
    uiStore.closeSidebar();
  } catch (error) {
    if (error === 'cancel' || error === 'close') return;
    ElMessage.error(error.message || '导入失败，请检查文件格式');
  } finally {
    busyAction.value = '';
    event.target.value = '';
  }
};

const handleAllNotesReady = () => {
  if (pdfReadyTimeout) clearTimeout(pdfReadyTimeout);
  pdfReadyTimeout = null;
  pdfReadyResolver?.();
  pdfReadyResolver = null;
  pdfReadyRejecter = null;
};

const waitForPreviewRender = async () => {
  await nextTick();
  await new Promise((resolve, reject) => {
    pdfReadyResolver = resolve;
    pdfReadyRejecter = reject;
    pdfReadyTimeout = setTimeout(() => {
      pdfReadyResolver = null;
      pdfReadyRejecter = null;
      reject(new Error('预览渲染超时，请减少单次导出的图片或曲谱数量'));
    }, 15000);
  });
};

const handleExportAll = async command => {
  if (noteStore.notes.length === 0) {
    ElMessage.warning('当前没有笔记可以导出');
    return;
  }

  busyAction.value = `export-${command}`;
  try {
    if (command === 'md') {
      await exportAllMarkdown(noteStore.notes);
      ElMessage.success('Markdown 压缩包已生成');
      return;
    }

    if (command === 'backup') {
      await exportFullBackup(noteStore.notes);
      ElMessage.success('完整备份已生成');
      return;
    }

    isRenderingAll.value = true;
    await waitForPreviewRender();
    await exportToPdf(allNotesPdfRef.value, '吉他学习笔记_全集');
    ElMessage.success('全集 PDF 导出成功');
  } catch (error) {
    ElMessage.error(error.message || '导出失败，请重试');
  } finally {
    if (pdfReadyTimeout) clearTimeout(pdfReadyTimeout);
    pdfReadyTimeout = null;
    pdfReadyResolver = null;
    pdfReadyRejecter = null;
    isRenderingAll.value = false;
    busyAction.value = '';
  }
};

onBeforeUnmount(() => {
  stopDrag();
  if (pdfReadyTimeout) clearTimeout(pdfReadyTimeout);
  pdfReadyRejecter?.(new Error('导出已取消'));
  pdfReadyResolver = null;
  pdfReadyRejecter = null;
});
</script>

<style scoped>
.app-sidebar {
  position: relative;
  z-index: 40;
  display: flex;
  flex: 0 0 var(--sidebar-width);
  flex-direction: column;
  width: var(--sidebar-width);
  height: 100dvh;
  border-right: 1px solid var(--app-border);
  background: var(--app-surface);
}

.sidebar-header {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-bottom: 1px solid var(--app-border);
}

.brand-row,
.header-actions,
.sidebar-footer {
  display: flex;
  align-items: center;
}

.brand-row {
  justify-content: space-between;
}

.app-name {
  color: var(--app-text);
  font-size: 16px;
  font-weight: 700;
}

.app-subtitle,
.local-label {
  color: var(--app-text-muted);
  font-size: 12px;
}

.local-label.is-warning {
  color: var(--el-color-danger);
  font-weight: 600;
}

.header-actions {
  gap: 8px;
}

.new-btn {
  min-width: 0;
  flex: 1;
}

.action-btn,
.mobile-close {
  width: 44px;
  min-width: 44px;
  height: 44px;
  padding: 0;
}

.mobile-close {
  display: none;
}

.filter-group {
  display: flex;
  width: 100%;
}

.filter-group :deep(.el-radio-button) {
  flex: 1;
}

.filter-group :deep(.el-radio-button__inner) {
  width: 100%;
}

.sidebar-loading,
.sidebar-error {
  padding: 20px 16px;
}

.sidebar-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  color: var(--el-color-danger);
  text-align: center;
}

.sidebar-footer {
  justify-content: space-between;
  min-height: 52px;
  padding: 8px 12px;
  border-top: 1px solid var(--app-border);
}

.theme-button {
  min-height: 36px;
}

.resize-handle {
  position: absolute;
  top: 0;
  right: -6px;
  z-index: 10;
  width: 12px;
  height: 100%;
  cursor: col-resize;
}

.resize-handle:hover,
.resize-handle:active {
  background: color-mix(in srgb, var(--el-color-primary) 28%, transparent);
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.offscreen-render-container {
  position: fixed;
  top: 0;
  left: -10000px;
  z-index: -1;
  width: 800px;
  background: #ffffff;
}

@media (max-width: 767px) {
  .app-sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    width: min(88vw, 360px);
    max-width: 360px;
    transform: translateX(-102%);
    transition: transform 200ms ease-out;
    box-shadow: 8px 0 24px rgb(0 0 0 / 18%);
  }

  .app-sidebar.is-mobile-open {
    transform: translateX(0);
  }

  .mobile-close {
    display: inline-flex;
  }

  .resize-handle {
    display: none;
  }
}
</style>
