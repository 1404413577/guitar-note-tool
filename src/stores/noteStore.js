import { defineStore } from 'pinia';
import { storage } from '@/api/storage.js';

const CURRENT_NOTE_KEY = 'guitar_learning_current_note_id';
const persistedNotes = new Map();
const dirtyNoteIds = new Set();
const channelSourceId = Math.random().toString(36).slice(2);
let initializationPromise = null;
let persistenceRequested = false;
let notesChannel = null;

const generateId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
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

const cloneNote = note => JSON.parse(JSON.stringify(note));

const createContentPatch = (before = '', after = '') => {
  if (before === after) return null;

  let prefixLength = 0;
  const maxPrefix = Math.min(before.length, after.length);
  while (prefixLength < maxPrefix && before[prefixLength] === after[prefixLength]) prefixLength += 1;

  let suffixLength = 0;
  const maxSuffix = Math.min(before.length - prefixLength, after.length - prefixLength);
  while (
    suffixLength < maxSuffix
    && before[before.length - suffixLength - 1] === after[after.length - suffixLength - 1]
  ) suffixLength += 1;

  return {
    prefixLength,
    suffixLength,
    inserted: after.slice(prefixLength, after.length - suffixLength)
  };
};

const applyContentPatch = (content, patch) => {
  if (!patch) return content;
  const { prefixLength, suffixLength, inserted } = patch;
  if (
    !Number.isInteger(prefixLength)
    || !Number.isInteger(suffixLength)
    || prefixLength < 0
    || suffixLength < 0
    || prefixLength + suffixLength > content.length
    || typeof inserted !== 'string'
  ) throw new Error('恢复草稿结构无效');

  return content.slice(0, prefixLength) + inserted + content.slice(content.length - suffixLength);
};

const createRecoveryDraft = (baseNote, currentNote) => ({
  id: currentNote.id,
  isNew: baseNote.revision < 0,
  baseRevision: baseNote.revision,
  revision: currentNote.revision,
  title: currentNote.title,
  category: currentNote.category,
  tags: [...currentNote.tags],
  createdAt: currentNote.createdAt,
  updatedAt: currentNote.updatedAt,
  contentPatch: createContentPatch(baseNote.content, currentNote.content)
});

const restoreDraft = (baseNote, draft) => {
  if (!draft || draft.id !== baseNote.id || draft.baseRevision !== baseNote.revision) return null;
  if (!Number.isInteger(draft.revision) || draft.revision <= baseNote.revision) return null;

  return normalizeNote({
    ...baseNote,
    title: draft.title,
    category: draft.category,
    tags: draft.tags,
    content: applyContentPatch(baseNote.content, draft.contentPatch),
    updatedAt: draft.updatedAt,
    revision: draft.revision
  });
};

const getStoredCurrentNoteId = () => {
  try {
    return localStorage.getItem(CURRENT_NOTE_KEY);
  } catch {
    return null;
  }
};

const requestPersistenceOnce = async store => {
  if (persistenceRequested) return;
  persistenceRequested = true;
  await storage.requestPersistentStorage();
  store.storageHealth = await storage.getStorageHealth().catch(() => store.storageHealth);
};

const broadcastChange = payload => {
  notesChannel?.postMessage({ ...payload, sourceId: channelSourceId });
};

export const useNoteStore = defineStore('noteStore', {
  state: () => ({
    notes: [],
    currentNoteId: null,
    searchQuery: '',
    filterCategory: 'all',
    isLoading: false,
    isInitialized: false,
    hasLocalChanges: false,
    loadError: '',
    saveStatus: 'idle',
    saveError: '',
    pendingWrites: 0,
    lastSavedAt: null,
    recoveredDraftCount: 0,
    storageHealth: null,
    crossTabNotice: '',
    remoteUpdateToken: 0
  }),

  getters: {
    filteredNotes: state => {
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

    currentNote: state => {
      if (!Array.isArray(state.notes)) return null;
      return state.notes.find(note => note.id === state.currentNoteId) || null;
    },

    storageStatusText: state => {
      if (!state.storageHealth?.supported) return '保存在此浏览器';
      if (state.storageHealth.persisted) return '本地持久存储';
      if (state.storageHealth.usageRatio >= 0.8) return '存储空间不足';
      return '本地存储，建议备份';
    }
  },

  actions: {
    async initNotes() {
      if (this.isInitialized) return this.notes;
      if (initializationPromise) return initializationPromise;

      this.isLoading = true;
      this.loadError = '';
      initializationPromise = (async () => {
        try {
          const loadedNotes = (await storage.getNotes()).map(normalizeNote);
          loadedNotes.forEach(note => persistedNotes.set(note.id, cloneNote(note)));

          const drafts = storage.getRecoveryDrafts();
          const recoveredIds = [];
          const recoveredNotes = loadedNotes.map(note => {
            const draft = drafts.find(item => item.id === note.id);
            if (!draft) return note;
            try {
              const recovered = restoreDraft(note, draft);
              if (!recovered) {
                storage.removeRecoveryDraft(note.id);
                return note;
              }
              recoveredIds.push(note.id);
              dirtyNoteIds.add(note.id);
              return recovered;
            } catch {
              storage.removeRecoveryDraft(note.id);
              return note;
            }
          });

          const loadedIds = new Set(loadedNotes.map(note => note.id));
          for (const draft of drafts) {
            if (!draft.isNew || loadedIds.has(draft.id)) continue;
            try {
              const emptyBase = normalizeNote({
                id: draft.id,
                title: draft.title,
                category: draft.category,
                tags: draft.tags,
                content: '',
                createdAt: draft.createdAt,
                updatedAt: draft.createdAt,
                revision: -1
              });
              const recovered = restoreDraft(emptyBase, draft);
              if (!recovered) continue;
              recoveredNotes.unshift(recovered);
              recoveredIds.push(recovered.id);
              dirtyNoteIds.add(recovered.id);
            } catch {
              storage.removeRecoveryDraft(draft.id);
            }
          }

          if (this.hasLocalChanges) {
            const localIds = new Set(this.notes.map(note => note.id));
            this.notes = [...this.notes, ...recoveredNotes.filter(note => !localIds.has(note.id))];
          } else {
            this.notes = recoveredNotes;
          }

          this.recoveredDraftCount = recoveredIds.length;
          const storedId = getStoredCurrentNoteId();
          this.currentNoteId = this.notes.some(note => note.id === storedId)
            ? storedId
            : (this.filteredNotes[0]?.id || null);
          this.isInitialized = true;
          this.storageHealth = await storage.getStorageHealth().catch(() => null);
          this.setupCrossTabSync();

          for (const id of recoveredIds) this.persistNote(id).catch(() => undefined);
          return this.notes;
        } catch (error) {
          if (!this.hasLocalChanges) this.notes = [];
          this.loadError = error.message || '笔记加载失败';
          return this.notes;
        } finally {
          this.isLoading = false;
          initializationPromise = null;
        }
      })();

      return initializationPromise;
    },

    setupCrossTabSync() {
      if (notesChannel || typeof BroadcastChannel === 'undefined') return;
      notesChannel = new BroadcastChannel('guitar_learning_notes_v2');
      notesChannel.addEventListener('message', async event => {
        const message = event.data;
        if (!message || message.sourceId === channelSourceId) return;

        if (message.type === 'notes-replaced') {
          if (storage.getRecoveryDrafts().length > 0) {
            this.crossTabNotice = '其他标签页恢复了完整备份，本页未保存内容已保留';
            return;
          }
          const remoteNotes = (await storage.getNotes().catch(() => [])).map(normalizeNote);
          this.notes = remoteNotes;
          persistedNotes.clear();
          remoteNotes.forEach(note => persistedNotes.set(note.id, cloneNote(note)));
          this.setCurrentNote(remoteNotes.some(note => note.id === this.currentNoteId)
            ? this.currentNoteId
            : (remoteNotes[0]?.id || null));
          this.remoteUpdateToken += 1;
          this.crossTabNotice = '已载入其他标签页恢复的完整备份';
          return;
        }

        if (message.type === 'note-deleted') {
          const index = this.notes.findIndex(note => note.id === message.id);
          if (index !== -1 && !storage.getRecoveryDrafts().some(draft => draft.id === message.id)) {
            this.notes.splice(index, 1);
            persistedNotes.delete(message.id);
            if (this.currentNoteId === message.id) this.setCurrentNote(this.filteredNotes[0]?.id || null);
          }
          return;
        }

        if (message.type !== 'note-saved') return;
        const localNote = this.notes.find(note => note.id === message.id);
        const localBase = persistedNotes.get(message.id);
        if (localNote && localBase && localNote.revision > localBase.revision) {
          this.crossTabNotice = '其他标签页更新了当前笔记，本页未保存内容已保留';
          return;
        }

        const remoteNote = await storage.getNote(message.id).catch(() => null);
        if (!remoteNote) return;
        const normalized = normalizeNote(remoteNote);
        const index = this.notes.findIndex(note => note.id === normalized.id);
        if (index === -1) this.notes.unshift(normalized);
        else this.notes.splice(index, 1, normalized);
        persistedNotes.set(normalized.id, cloneNote(normalized));
        this.remoteUpdateToken += 1;
        this.crossTabNotice = '已载入其他标签页保存的更改';
      });
    },

    stageNoteUpdate(id, payload) {
      const index = this.notes.findIndex(note => note.id === id);
      if (index === -1) return false;

      const current = this.notes[index];
      const nextTitle = typeof payload.title === 'string' && payload.title.trim() ? payload.title : '无标题笔记';
      const nextCategory = payload.category === 'theory' ? 'theory' : 'practice';
      const nextTags = Array.isArray(payload.tags) ? payload.tags.filter(tag => typeof tag === 'string') : [];
      const nextContent = typeof payload.content === 'string' ? payload.content : '';
      const tagsUnchanged = current.tags.length === nextTags.length
        && current.tags.every((tag, tagIndex) => tag === nextTags[tagIndex]);
      if (
        current.title === nextTitle
        && current.category === nextCategory
        && tagsUnchanged
        && current.content === nextContent
      ) return true;

      const updatedNote = normalizeNote({
        ...current,
        ...payload,
        id: current.id,
        createdAt: current.createdAt,
        updatedAt: new Date().toISOString(),
        revision: current.revision + 1
      });
      this.notes.splice(index, 1, updatedNote);
      dirtyNoteIds.add(id);
      this.hasLocalChanges = true;
      this.saveStatus = 'saving';
      this.saveError = '';

      const baseNote = persistedNotes.get(id) || { ...updatedNote, content: '', revision: -1 };
      return storage.writeRecoveryDraft(id, createRecoveryDraft(baseNote, updatedNote));
    },

    async persistNote(id) {
      const note = this.notes.find(item => item.id === id);
      if (!note) return;
      const snapshot = cloneNote(note);
      this.pendingWrites += 1;
      this.saveStatus = 'saving';
      this.saveError = '';

      try {
        await storage.saveNote(snapshot);
        persistedNotes.set(id, snapshot);
        this.lastSavedAt = new Date().toISOString();
        const latest = this.notes.find(item => item.id === id);
        if (latest?.revision === snapshot.revision) {
          storage.removeRecoveryDraft(id);
          dirtyNoteIds.delete(id);
          this.saveStatus = dirtyNoteIds.size === 0 ? 'saved' : 'saving';
        } else if (latest) {
          storage.writeRecoveryDraft(id, createRecoveryDraft(snapshot, latest));
        }
        broadcastChange({ type: 'note-saved', id, revision: snapshot.revision });
        requestPersistenceOnce(this).catch(() => undefined);
      } catch (error) {
        this.saveStatus = 'error';
        this.saveError = error.message || '保存失败，请重试';
        throw error;
      } finally {
        this.pendingWrites = Math.max(0, this.pendingWrites - 1);
        if (this.pendingWrites > 0 && this.saveStatus !== 'error') this.saveStatus = 'saving';
      }
    },

    async persistNotes() {
      this.pendingWrites += 1;
      this.saveStatus = 'saving';
      this.saveError = '';
      const snapshots = this.notes.map(cloneNote);

      try {
        await storage.saveNotes(snapshots);
        snapshots.forEach(note => {
          persistedNotes.set(note.id, note);
          const latest = this.notes.find(item => item.id === note.id);
          if (latest?.revision === note.revision) {
            storage.removeRecoveryDraft(note.id);
            dirtyNoteIds.delete(note.id);
          }
        });
        this.lastSavedAt = new Date().toISOString();
        this.saveStatus = dirtyNoteIds.size === 0 ? 'saved' : 'saving';
        requestPersistenceOnce(this).catch(() => undefined);
      } catch (error) {
        this.saveStatus = 'error';
        this.saveError = error.message || '保存失败，请重试';
        throw error;
      } finally {
        this.pendingWrites = Math.max(0, this.pendingWrites - 1);
      }
    },

    async createNote(initialData = {}) {
      const newNote = normalizeNote(initialData);
      this.notes.unshift(newNote);
      dirtyNoteIds.add(newNote.id);
      this.hasLocalChanges = true;
      this.setCurrentNote(newNote.id);
      storage.writeRecoveryDraft(newNote.id, createRecoveryDraft({ ...newNote, content: '', revision: -1 }, newNote));
      try {
        await this.persistNote(newNote.id);
        return newNote;
      } catch (error) {
        throw error;
      }
    },

    async createNotesBatch(notesData = []) {
      const importedNotes = notesData.map(normalizeNote);
      if (importedNotes.length === 0) return [];

      const previousCurrentId = this.currentNoteId;
      const importedIds = new Set(importedNotes.map(note => note.id));
      this.notes.unshift(...importedNotes);
      importedNotes.forEach(note => dirtyNoteIds.add(note.id));
      this.hasLocalChanges = true;
      this.setCurrentNote(importedNotes[0].id);
      try {
        await this.persistNotes();
        importedNotes.forEach(note => broadcastChange({ type: 'note-saved', id: note.id, revision: note.revision }));
        return importedNotes;
      } catch (error) {
        this.notes = this.notes.filter(note => !importedIds.has(note.id));
        importedIds.forEach(id => dirtyNoteIds.delete(id));
        this.setCurrentNote(previousCurrentId);
        throw error;
      }
    },

    async replaceAllNotes(notesData = []) {
      const replacementNotes = notesData.map(normalizeNote);
      const previousNotes = this.notes.map(cloneNote);
      const previousCurrentId = this.currentNoteId;
      this.notes = replacementNotes;
      dirtyNoteIds.clear();
      replacementNotes.forEach(note => dirtyNoteIds.add(note.id));
      this.hasLocalChanges = true;
      this.setCurrentNote(replacementNotes[0]?.id || null);

      try {
        await this.persistNotes();
        persistedNotes.clear();
        replacementNotes.forEach(note => persistedNotes.set(note.id, cloneNote(note)));
        const replacementIds = new Set(replacementNotes.map(note => note.id));
        previousNotes.forEach(note => {
          if (!replacementIds.has(note.id)) storage.removeRecoveryDraft(note.id);
        });
        broadcastChange({ type: 'notes-replaced' });
        return replacementNotes;
      } catch (error) {
        this.notes = previousNotes;
        dirtyNoteIds.clear();
        this.setCurrentNote(previousCurrentId);
        await storage.saveNotes(previousNotes).catch(() => undefined);
        throw error;
      }
    },

    async updateNote(id, payload) {
      if (!this.stageNoteUpdate(id, payload)) return;
      await this.persistNote(id);
    },

    async deleteNote(id) {
      const index = this.notes.findIndex(note => note.id === id);
      if (index === -1) return;

      const [deletedNote] = this.notes.splice(index, 1);
      const previousCurrentId = this.currentNoteId;
      this.hasLocalChanges = true;
      if (previousCurrentId === id) this.setCurrentNote(this.filteredNotes[0]?.id || null);

      try {
        await storage.deleteNote(id);
        persistedNotes.delete(id);
        dirtyNoteIds.delete(id);
        storage.removeRecoveryDraft(id);
        broadcastChange({ type: 'note-deleted', id });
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
      if (this.currentNoteId) await this.persistNote(this.currentNoteId);
      else await this.persistNotes();
    },

    async flushPendingWrites() {
      await storage.flush();
    }
  }
});
