// src/stores/noteStore.js
import { defineStore } from 'pinia';
import { storage } from '@/api/storage.js';

const generateId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).substring(2);
};

export const useNoteStore = defineStore('noteStore', {
  state: () => ({
    notes: [],
    currentNoteId: null,
    searchQuery: '',
    filterCategory: 'all'
  }),

  getters: {
    filteredNotes: (state) => {
      // 安全校验：如果 notes 还没加载完或者为 null/undefined，返回空数组防止报错
      if (!Array.isArray(state.notes)) {
        return [];
      }

      let result = [...state.notes];

      if (state.filterCategory !== 'all') {
        result = result.filter(n => n.category === state.filterCategory);
      }

      if (state.searchQuery.trim()) {
        const keyword = state.searchQuery.toLowerCase();
        result = result.filter(n => 
          n.title.toLowerCase().includes(keyword) ||
          n.tags.some(tag => tag.toLowerCase().includes(keyword)) ||
          n.content.toLowerCase().includes(keyword)
        );
      }

      return result.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    },

    currentNote: (state) => {
      if (!Array.isArray(state.notes)) return null;
      return state.notes.find(n => n.id === state.currentNoteId) || null;
    }
  },

  actions: {
    async initNotes() {
      // 适配异步 IndexedDB 读取
      this.notes = await storage.getNotes();
    },

    async createNote(initialData = {}) {
      const now = new Date().toISOString();
      const newNote = {
        id: generateId(),
        title: initialData.title || '无标题笔记',
        category: initialData.category || 'practice',
        tags: initialData.tags || [],
        content: initialData.content || '',
        createdAt: now,
        updatedAt: now
      };

      if (!Array.isArray(this.notes)) this.notes = [];
      this.notes.unshift(newNote);
      await storage.saveNotes(this.notes);
      this.currentNoteId = newNote.id;
      
      return newNote;
    },

    async updateNote(id, payload) {
      if (!Array.isArray(this.notes)) return;
      const index = this.notes.findIndex(n => n.id === id);
      if (index !== -1) {
        const updatedNote = {
          ...this.notes[index],
          ...payload,
          updatedAt: new Date().toISOString()
        };
        this.notes.splice(index, 1, updatedNote);
        await storage.saveNotes(this.notes);
      }
    },

    async deleteNote(id) {
      if (!Array.isArray(this.notes)) return;
      this.notes = this.notes.filter(n => n.id !== id);
      await storage.saveNotes(this.notes);
      
      if (this.currentNoteId === id) {
        this.currentNoteId = null;
      }
    },

    setCurrentNote(id) {
      this.currentNoteId = id;
    },

    setFilterCategory(category) {
      this.filterCategory = category;
    },
    
    setSearchQuery(query) {
      this.searchQuery = query;
    }
  }
});