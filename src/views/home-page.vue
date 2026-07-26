<template>
  <div class="app-layout">
    <button
      class="mobile-sidebar-toggle"
      type="button"
      aria-label="打开笔记列表"
      :aria-expanded="uiStore.isSidebarOpen"
      @click="uiStore.openSidebar"
    >
      <el-icon><Menu /></el-icon>
    </button>

    <button
      v-if="uiStore.isSidebarOpen"
      class="sidebar-scrim"
      type="button"
      aria-label="关闭笔记列表"
      @click="uiStore.closeSidebar"
    />

    <AppSidebar />
    <main id="main-content" class="main-content" tabindex="-1">
      <Suspense>
        <MarkdownEditor />
        <template #fallback>
          <div class="editor-loading" aria-label="正在加载编辑器">
            <el-skeleton animated :rows="8" />
          </div>
        </template>
      </Suspense>
    </main>
  </div>
</template>

<script setup>
import { defineAsyncComponent, onMounted } from 'vue';
import { Menu } from '@element-plus/icons-vue';
import { useNoteStore } from '@/stores/noteStore';
import { useUiStore } from '@/stores/uiStore';
import AppSidebar from '@/components/common/app-sidebar.vue';

const MarkdownEditor = defineAsyncComponent(() => import('@/components/editor/markdown-editor.vue'));
const noteStore = useNoteStore();
const uiStore = useUiStore();

onMounted(() => noteStore.initNotes());
</script>

<style scoped>
.app-layout {
  position: relative;
  display: flex;
  width: 100%;
  height: 100dvh;
  overflow: hidden;
  background: var(--app-bg);
}

.main-content {
  flex: 1;
  min-width: 0;
  height: 100%;
}

.editor-loading {
  height: 100%;
  padding: 84px 32px 32px;
  background: var(--app-surface-subtle);
}

.mobile-sidebar-toggle,
.sidebar-scrim {
  display: none;
}

@media (max-width: 767px) {
  .mobile-sidebar-toggle {
    position: fixed;
    top: max(12px, env(safe-area-inset-top));
    left: 12px;
    z-index: 45;
    display: grid;
    width: 44px;
    height: 44px;
    place-items: center;
    border: 1px solid var(--app-border);
    border-radius: 6px;
    background: var(--app-surface);
    color: var(--app-text);
    cursor: pointer;
    box-shadow: var(--app-shadow-sm);
  }

  .sidebar-scrim {
    position: fixed;
    inset: 0;
    z-index: 39;
    display: block;
    border: 0;
    background: rgb(0 0 0 / 48%);
  }

  .editor-loading {
    padding: 76px 16px 16px;
  }
}
</style>
