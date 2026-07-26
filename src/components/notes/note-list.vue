<!-- src/components/notes/note-list.vue -->
<template>
  <div class="note-list">
    <template v-if="filteredNotes.length > 0">
      <NoteCard 
        v-for="note in filteredNotes" 
        :key="note.id" 
        :note="note" 
      />
    </template>
    
    <el-empty v-else description="没有找到笔记" :image-size="80">
      <el-button v-if="!noteStore.searchQuery" type="primary" @click="createNote">
        新建笔记
      </el-button>
      <el-button v-else @click="clearSearch">清除搜索</el-button>
    </el-empty>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { ElMessage } from 'element-plus';
import { useNoteStore } from '@/stores/noteStore';
import NoteCard from './note-card.vue';

const noteStore = useNoteStore();
const filteredNotes = computed(() => noteStore.filteredNotes);

const createNote = async () => {
  try {
    await noteStore.createNote();
  } catch (error) {
    ElMessage.error(error.message || '新建笔记失败');
  }
};
const clearSearch = () => noteStore.setSearchQuery('');
</script>

<style scoped>
.note-list {
  flex: 1;
  overflow-y: auto;
}
/* 自定义滚动条样式 */
.note-list::-webkit-scrollbar {
  width: 6px;
}
.note-list::-webkit-scrollbar-thumb {
  background: var(--el-border-color-darker);
  border-radius: 3px;
}
</style>
