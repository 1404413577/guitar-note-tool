import { defineStore } from 'pinia';
import { storage } from '@/api/storage.js';

const CURRENT_NOTE_KEY = 'guitar_learning_current_note_id';

const generateId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).substring(2);
};

const normalizeNote = (note = {}) => {
  const now = new Date().toISOString();
  return {
    id: typeof note.id === 'string' && note.id ? note.id : generateId(),
    title: typeof note.title === 'string' && note.title.trim() ? note.title : '无标题笔记',
    category: note.category === 'theory' ? 'theory' : 'practice',
    tags: Array.isArray(note.tags) ? note.tags.filter(tag => typeof tag === 'string') : [],
    content: typeof note.content === 'string' ? note.content : '',
    createdAt: note.createdAt || now,
    updatedAt: note.updatedAt || now,
    revision: Number.isInteger(note.revision) ? note.revision : 0
  };
};

const getStoredCurrentNoteId = () => {
  try {
    return localStorage.getItem(CURRENT_NOTE_KEY);
  } catch {
    return null;
  }
};

export const useNoteStore = defineStore('noteStore', {
  state: () => ({
    notes: [],
    currentNoteId: null,
    searchQuery: '',
    filterCategory: 'all',
    isLoading: false,
    loadError: '',
    saveStatus: 'idle',
    saveError: '',
    pendingWrites: 0,
    lastSavedAt: null
  }),

  getters: {
    filteredNotes: (state) => {
      if (!Array.isArray(state.notes)) return [];

      let result = [...state.notes];

      if (state.filterCategory !== 'all') {
        result = result.filter(note => note.category === state.filterCategory);
      }

      const keyword = state.searchQuery.trim().toLocaleLowerCase();
      if (keyword) {
        result = result.filter(note => {
          const title = String(note.title || '').toLocaleLowerCase();
          const content = String(note.content || '').toLocaleLowerCase();
          const tags = Array.isArray(note.tags) ? note.tags : [];
          return title.includes(keyword)
            || content.includes(keyword)
            || tags.some(tag => String(tag).toLocaleLowerCase().includes(keyword));
        });
      }

      return result.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    },

    currentNote: (state) => {
      if (!Array.isArray(state.notes)) return null;
      return state.notes.find(note => note.id === state.currentNoteId) || null;
    }
  },

  actions: {
    async initNotes() {
      this.isLoading = true;
      this.loadError = '';

      try {
        this.notes = (await storage.getNotes()).map(normalizeNote);
        const storedId = getStoredCurrentNoteId();
        this.currentNoteId = this.notes.some(note => note.id === storedId)
          ? storedId
          : (this.filteredNotes[0]?.id || null);
      } catch (error) {
        this.notes = [];
        this.loadError = error.message || '笔记加载失败';
      } finally {
        this.isLoading = false;
      }
    },

    async persistNotes() {
      this.pendingWrites += 1;
      this.saveStatus = 'saving';
      this.saveError = '';

      try {
        await storage.saveNotes(this.notes);
        this.lastSavedAt = new Date().toISOString();
        this.saveStatus = 'saved';
      } catch (error) {
        this.saveStatus = 'error';
        this.saveError = error.message || '保存失败，请重试';
        throw error;
      } finally {
        this.pendingWrites = Math.max(0, this.pendingWrites - 1);
        if (this.pendingWrites > 0 && this.saveStatus !== 'error') {
          this.saveStatus = 'saving';
        }
      }
    },

    async createNote(initialData = {}) {
      const newNote = normalizeNote(initialData);
      this.notes.unshift(newNote);
      this.setCurrentNote(newNote.id);
      await this.persistNotes();
      return newNote;
    },

    async createNotesBatch(notesData = []) {
      const importedNotes = notesData.map(normalizeNote);
      if (importedNotes.length === 0) return [];

      const previousCurrentId = this.currentNoteId;
      const importedIds = new Set(importedNotes.map(note => note.id));
      this.notes.unshift(...importedNotes);
      this.setCurrentNote(importedNotes[0].id);
      try {
        await this.persistNotes();
        return importedNotes;
      } catch (error) {
        this.notes = this.notes.filter(note => !importedIds.has(note.id));
        this.setCurrentNote(previousCurrentId);
        throw error;
      }
    },

    async updateNote(id, payload) {
      const index = this.notes.findIndex(note => note.id === id);
      if (index === -1) return;

      const current = this.notes[index];
      const updatedNote = normalizeNote({
        ...current,
        ...payload,
        id: current.id,
        createdAt: current.createdAt,
        updatedAt: new Date().toISOString(),
        revision: current.revision + 1
      });

      this.notes.splice(index, 1, updatedNote);
      await this.persistNotes();
    },

    async deleteNote(id) {
      const index = this.notes.findIndex(note => note.id === id);
      if (index === -1) return;

      const [deletedNote] = this.notes.splice(index, 1);
      const previousCurrentId = this.currentNoteId;
      if (previousCurrentId === id) {
        this.setCurrentNote(this.filteredNotes[0]?.id || null);
      }

      try {
        await this.persistNotes();
      } catch (error) {
        this.notes.splice(index, 0, deletedNote);
        this.setCurrentNote(previousCurrentId);
        throw error;
      }
    },

    setCurrentNote(id) {
      this.currentNoteId = id;
      try {
        if (id) localStorage.setItem(CURRENT_NOTE_KEY, id);
        else localStorage.removeItem(CURRENT_NOTE_KEY);
      } catch {
        // The app remains usable when browser privacy settings block localStorage.
      }
    },

    setFilterCategory(category) {
      this.filterCategory = category;
    },

    setSearchQuery(query) {
      this.searchQuery = query;
    },

    async retrySave() {
      await this.persistNotes();
    },

    async flushPendingWrites() {
      await storage.flush();
    }
  }
});
