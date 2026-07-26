<!-- src/components/notes/note-card.vue -->
<template>
  <div 
    class="note-card" 
    :class="{ 'is-active': isActive }"
    @click="selectNote"
  >
    <div class="card-header">
      <span class="note-title">{{ note.title || '无标题笔记' }}</span>
      <el-button 
        type="danger" 
        :icon="Delete" 
        circle 
        text
        size="small"
        class="delete-btn"
        :loading="isDeleting"
        :aria-label="`删除笔记：${note.title || '无标题笔记'}`"
        @click.stop="handleDelete"
      />
    </div>
    <div class="card-footer">
      <el-tag 
        :type="note.category === 'practice' ? 'warning' : 'success'" 
        size="small"
        effect="light"
      >
        {{ note.category === 'practice' ? '练习笔记' : '乐理知识' }}
      </el-tag>
      <span class="update-time">{{ formattedTime }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useNoteStore } from '@/stores/noteStore';
import { useUiStore } from '@/stores/uiStore';
import { ElMessageBox, ElMessage } from 'element-plus';
import { Delete } from '@element-plus/icons-vue';

const props = defineProps({
  note: {
    type: Object,
    required: true
  }
});

const noteStore = useNoteStore();
const uiStore = useUiStore();
const isDeleting = ref(false);

const isActive = computed(() => noteStore.currentNoteId === props.note.id);

// 格式化时间为 MM-DD HH:mm
const formattedTime = computed(() => {
  const date = new Date(props.note.updatedAt);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${m}-${d} ${hh}:${mm}`;
});

const selectNote = () => {
  noteStore.setCurrentNote(props.note.id);
  uiStore.closeSidebar();
};

const handleDelete = async () => {
  try {
    await ElMessageBox.confirm(
    `确定要删除笔记 "${props.note.title}" 吗？此操作不可恢复。`,
    '删除确认',
    {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    }
    );
    isDeleting.value = true;
    await noteStore.deleteNote(props.note.id);
    ElMessage({ type: 'success', message: '删除成功' });
  } catch (error) {
    if (error !== 'cancel' && error !== 'close') {
      ElMessage.error(error.message || '删除失败，请重试');
    }
  } finally {
    isDeleting.value = false;
  }
};
</script>

<style scoped>
.note-card {
  padding: 12px 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  cursor: pointer;
  transition: all 0.3s ease;
  background-color: var(--el-bg-color);
}

.note-card:hover {
  background-color: var(--el-fill-color-light);
}

.note-card.is-active {
  background-color: var(--el-color-warning-light-9); /* 暖色调选中背景 */
  border-left: 4px solid var(--el-color-warning);
  padding-left: 12px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.note-title {
  font-weight: 600;
  font-size: 14px;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}

.delete-btn {
  opacity: 0;
  transition: opacity 0.2s;
  min-width: 36px;
  min-height: 36px;
}

.note-card:hover .delete-btn,
.note-card:focus-within .delete-btn,
.note-card.is-active .delete-btn {
  opacity: 1;
}

.card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

@media (hover: none) {
  .delete-btn {
    opacity: 1;
  }
}

.update-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
