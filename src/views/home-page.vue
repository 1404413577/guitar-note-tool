<!-- src/views/home-page.vue -->
<template>
  <div class="app-layout">
    <AppSidebar />
    <main class="main-content">
      <MarkdownEditor />
    </main>
  </div>
</template>

<script setup>
import { onMounted } from 'vue';
import { useNoteStore } from '@/stores/noteStore';
import AppSidebar from '@/components/common/app-sidebar.vue';
import MarkdownEditor from '@/components/editor/markdown-editor.vue';

const noteStore = useNoteStore();


// src/views/home-page.vue 中的 onMounted
onMounted(async () => {
  await noteStore.initNotes();
});
</script>

<style scoped>
.app-layout {
  display: flex;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
}

.main-content {
  flex: 1;
  min-width: 0; /* 确保右侧区域在缩小窗口时能正确收缩 */
}
</style>