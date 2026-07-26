<!-- src/components/common/app-sidebar.vue -->
<template>
  <aside class="app-sidebar" :style="{ width: uiStore.sidebarWidth + 'px' }">
    <div class="sidebar-header">
      <div class="header-actions">
        <el-button 
          type="warning" 
          icon="Plus" 
          class="new-btn" 
          @click="handleCreateNote"
        >
          新建
        </el-button>
        
        <!-- 导入按钮 -->
        <el-tooltip content="导入笔记 (.md 或 .zip)" placement="top" :show-after="500">
          <el-button icon="Upload" class="action-btn" @click="triggerImport" />
        </el-tooltip>

        <!-- 导出下拉菜单 -->
        <el-dropdown @command="handleExportAll" placement="bottom-end">
          <el-button icon="Download" class="action-btn" />
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="md">全部导出为 Markdown (ZIP)</el-dropdown-item>
              <el-dropdown-item command="pdf">全部导出为 PDF (合并)</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        
        <!-- 隐藏的原生文件上传器 -->
        <input 
          type="file" 
          ref="fileInputRef" 
          style="display: none" 
          accept=".md,.zip"
          @change="onFileSelected" 
        />
      </div>
      
      <el-input
        v-model="searchQuery"
        placeholder="搜索笔记..."
        prefix-icon="Search"
        clearable
        class="search-input"
        @input="onSearchInput"
      />

      <el-radio-group v-model="filterCategory" size="small" class="filter-group" @change="onFilterChange">
        <el-radio-button label="all">全部</el-radio-button>
        <el-radio-button label="practice">练习</el-radio-button>
        <el-radio-button label="theory">乐理</el-radio-button>
      </el-radio-group>
    </div>

    <NoteList />

    <div class="resize-handle" @mousedown="startDrag"></div>

    <div class="offscreen-render-container" v-if="isRenderingAll">
      <div ref="allNotesPdfRef" class="all-notes-paper">
        <div v-for="(note, index) in noteStore.notes" :key="note.id">
          <h1 class="export-note-title">{{ note.title || '无标题笔记' }}</h1>
          <div class="export-note-meta">分类: {{ note.category === 'practice' ? '练习' : '乐理' }} | 时间: {{ new Date(note.updatedAt).toLocaleString() }}</div>
          <MdPreview :modelValue="note.content" theme="light" />
          <div v-if="index < noteStore.notes.length - 1" class="page-break"></div>
        </div>
      </div>
    </div>
  </aside>
</template>

<script setup>
import { ref } from 'vue';
import { useNoteStore } from '@/stores/noteStore';
import { useUiStore } from '@/stores/uiStore';
import { Plus, Search, Download, Upload } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import NoteList from '../notes/note-list.vue';
import { MdPreview } from 'md-editor-v3';
import { exportAllMarkdown, exportToPdf } from '@/utils/export';
// 引入刚刚写的导入工具
import { processImportFile } from '@/utils/import';

const noteStore = useNoteStore();
const uiStore = useUiStore();

const searchQuery = ref('');
const filterCategory = ref('all');
const allNotesPdfRef = ref(null);
const isRenderingAll = ref(false);
const fileInputRef = ref(null);

const handleCreateNote = () => noteStore.createNote();
const onSearchInput = (value) => noteStore.setSearchQuery(value);
const onFilterChange = (value) => noteStore.setFilterCategory(value);

const isDragging = ref(false);
const startDrag = () => {
  isDragging.value = true;
  document.addEventListener('mousemove', onDrag);
  document.addEventListener('mouseup', stopDrag);
  document.body.style.userSelect = 'none'; 
};
const onDrag = (e) => {
  if (!isDragging.value) return;
  uiStore.setSidebarWidth(e.clientX);
};
const stopDrag = () => {
  isDragging.value = false;
  document.removeEventListener('mousemove', onDrag);
  document.removeEventListener('mouseup', stopDrag);
  document.body.style.userSelect = '';
};

// 触发隐藏的 input
const triggerImport = () => {
  if (fileInputRef.value) {
    fileInputRef.value.click();
  }
};

// 处理文件选择逻辑
const onFileSelected = async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  try {
    ElMessage.info('正在解析并导入笔记...');
    const importedNotes = await processImportFile(file);
    
    if (importedNotes.length === 0) {
      ElMessage.warning('未在文件中找到有效的 Markdown 笔记');
      return;
    }

    // 倒序批量创建，确保导入后的列表顺序与原来一致
    importedNotes.reverse().forEach(noteData => {
      noteStore.createNote(noteData);
    });

    ElMessage.success(`成功导入 ${importedNotes.length} 篇笔记！`);
  } catch (error) {
    ElMessage.error(error.message || '导入失败，请检查文件格式');
  } finally {
    // 清空 input 状态，否则连续导入同一个文件不会触发 change 事件
    event.target.value = '';
  }
};

const handleExportAll = async (command) => {
  if (noteStore.notes.length === 0) return ElMessage.warning('当前没有任何笔记可以导出');
  if (command === 'md') {
    exportAllMarkdown(noteStore.notes);
    ElMessage.success('ZIP 压缩包生成完毕，开始下载');
  } else if (command === 'pdf') {
    ElMessage.info('正在后台渲染全部笔记，请耐心等待...');
    isRenderingAll.value = true;
    setTimeout(async () => {
      try {
        if (allNotesPdfRef.value) {
          await exportToPdf(allNotesPdfRef.value, '吉他学习笔记_全集');
          ElMessage.success('全集 PDF 导出成功！');
        }
      } catch (error) {
        ElMessage.error('全集 PDF 导出失败');
      } finally {
        isRenderingAll.value = false;
      }
    }, 1500); 
  }
};
</script>

<style scoped>
.app-sidebar { display: flex; flex-direction: column; height: 100vh; background-color: var(--el-bg-color); border-right: 1px solid var(--el-border-color); position: relative; flex-shrink: 0; }
.sidebar-header { padding: 16px; border-bottom: 1px solid var(--el-border-color-light); display: flex; flex-direction: column; gap: 12px; }
.header-actions { display: flex; gap: 8px; }
.new-btn { flex: 1; }
/* 统一了小方块按钮的尺寸 */
.action-btn { width: 40px; padding: 8px; }
.filter-group { display: flex; justify-content: center; width: 100%; }
.filter-group :deep(.el-radio-button__inner) { width: 100%; }
.resize-handle { position: absolute; top: 0; right: -3px; width: 6px; height: 100%; cursor: col-resize; z-index: 10; background-color: transparent; }
.resize-handle:hover, .resize-handle:active { background-color: var(--el-color-warning); opacity: 0.5; }

.offscreen-render-container { position: fixed; left: -9999px; top: 0; width: 800px; height: 100vh; overflow: auto; z-index: -999; background: #f0f2f5; }
.all-notes-paper { background: #ffffff; padding: 40px; color: #333; }
.export-note-title { text-align: center; font-size: 28px; margin-bottom: 10px; color: #000; }
.export-note-meta { text-align: center; font-size: 14px; color: #666; margin-bottom: 30px; padding-bottom: 20px; border-bottom: 2px dashed #eee; }
.page-break { page-break-after: always; height: 60px; }
</style>