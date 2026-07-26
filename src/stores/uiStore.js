// src/stores/uiStore.js
import { defineStore } from 'pinia';

export const useUiStore = defineStore('uiStore', {
  state: () => ({
    sidebarWidth: 280, // 默认宽度 280px
    isDarkMode: false
  }),
  actions: {
    setSidebarWidth(width) {
      // 限制拖拽宽度范围 220px - 400px
      if (width < 220) this.sidebarWidth = 220;
      else if (width > 400) this.sidebarWidth = 400;
      else this.sidebarWidth = width;
    },
    toggleTheme() {
      this.isDarkMode = !this.isDarkMode;
      // 后续会在 App.vue 中处理实际的 DOM class 切换
    }
  }
});