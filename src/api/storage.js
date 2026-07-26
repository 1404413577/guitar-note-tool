// src/api/storage.js
import localforage from 'localforage';

const noteStoreDB = localforage.createInstance({
  name: 'guitar_learning_tool',
  storeName: 'notes_collection'
});

const STORAGE_KEY = 'guitar_learning_notes_data';

export const storage = {
  async getNotes() {
    try {
      let data = await noteStoreDB.getItem(STORAGE_KEY);
      if (!data) {
        const oldData = localStorage.getItem(STORAGE_KEY);
        if (oldData) {
          data = JSON.parse(oldData);
          await noteStoreDB.setItem(STORAGE_KEY, data);
        }
      }
      return data || [];
    } catch (error) {
      console.error('从 IndexedDB 读取笔记失败:', error);
      return [];
    }
  },

  async saveNotes(notes) {
    try {
      // 核心修复：通过 JSON 序列化与反序列化，剥离 Vue 响应式 Proxy 包装，转为纯净对象
      const rawNotes = JSON.parse(JSON.stringify(notes));
      await noteStoreDB.setItem(STORAGE_KEY, rawNotes);
    } catch (error) {
      console.error('保存笔记到 IndexedDB 失败:', error);
    }
  }
};