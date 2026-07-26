import localforage from 'localforage';

const LEGACY_DATABASE_NAME = 'guitar_learning_tool';
const LEGACY_STORE_NAME = 'notes_collection';
const LEGACY_STORAGE_KEY = 'guitar_learning_notes_data';
const DATABASE_NAME = 'guitar_learning_tool_v2';
const STORE_NAME = 'notes';
const SCHEMA_VERSION = 2;
const NOTE_KEY_PREFIX = 'note:';
const META_KEY = '__meta__';
const RECOVERY_DRAFT_PREFIX = 'guitar_learning_recovery_draft:';

const legacyDB = localforage.createInstance({
  name: LEGACY_DATABASE_NAME,
  storeName: LEGACY_STORE_NAME
});

const notesDB = localforage.createInstance({
  name: DATABASE_NAME,
  storeName: STORE_NAME
});

let databaseReadyPromise = null;
let writeQueue = Promise.resolve();

const cloneValue = value => JSON.parse(JSON.stringify(value));
const noteKey = id => `${NOTE_KEY_PREFIX}${id}`;

const enqueueWrite = operation => {
  const nextWrite = writeQueue.catch(() => undefined).then(operation);
  writeQueue = nextWrite;
  return nextWrite;
};

const toStorageError = (message, error) => {
  console.error(message, error);
  const storageError = new Error(message);
  storageError.cause = error;
  return storageError;
};

const assertNote = note => {
  if (!note || typeof note !== 'object' || typeof note.id !== 'string' || !note.id) {
    throw new Error('笔记数据缺少有效 ID');
  }
};

const readLegacyNotes = async () => {
  let legacyNotes = null;

  try {
    const indexedDBValue = await legacyDB.getItem(LEGACY_STORAGE_KEY);
    if (Array.isArray(indexedDBValue)) legacyNotes = indexedDBValue;
  } catch (error) {
    console.warn('读取旧版 IndexedDB 数据失败，将继续检查 localStorage', error);
  }

  if (legacyNotes) return legacyNotes;

  try {
    const localValue = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (localValue) {
      const parsed = JSON.parse(localValue);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (error) {
    console.warn('读取旧版 localStorage 数据失败', error);
  }

  return [];
};

const initializeDatabase = async () => {
  try {
    await notesDB.setDriver(localforage.INDEXEDDB);
    await notesDB.ready();

    const existingMeta = await notesDB.getItem(META_KEY);
    if (existingMeta?.schemaVersion === SCHEMA_VERSION) return existingMeta;

    const legacyNotes = await readLegacyNotes();
    let migratedCount = 0;
    for (const note of legacyNotes) {
      if (!note?.id) continue;
      await notesDB.setItem(noteKey(note.id), cloneValue(note));
      migratedCount += 1;
    }

    const meta = {
      schemaVersion: SCHEMA_VERSION,
      migratedAt: new Date().toISOString(),
      migratedCount,
      legacySourceRetained: true
    };
    await notesDB.setItem(META_KEY, meta);
    return meta;
  } catch (error) {
    throw toStorageError('初始化 IndexedDB 失败，请检查浏览器是否允许本地存储', error);
  }
};

const ensureDatabase = () => {
  if (!databaseReadyPromise) {
    databaseReadyPromise = initializeDatabase().catch(error => {
      databaseReadyPromise = null;
      throw error;
    });
  }
  return databaseReadyPromise;
};

const readDraftKeys = () => {
  try {
    return Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
      .filter(key => key?.startsWith(RECOVERY_DRAFT_PREFIX));
  } catch {
    return [];
  }
};

export const storage = {
  async getNotes() {
    await ensureDatabase();

    try {
      const keys = (await notesDB.keys()).filter(key => String(key).startsWith(NOTE_KEY_PREFIX));
      const values = await Promise.all(keys.map(key => notesDB.getItem(key)));
      return values.filter(note => note && typeof note === 'object');
    } catch (error) {
      throw toStorageError('从 IndexedDB 读取笔记失败', error);
    }
  },

  async getNote(id) {
    await ensureDatabase();
    try {
      return await notesDB.getItem(noteKey(id));
    } catch (error) {
      throw toStorageError('从 IndexedDB 读取笔记失败', error);
    }
  },

  saveNote(note) {
    assertNote(note);
    const snapshot = cloneValue(note);

    return enqueueWrite(async () => {
      await ensureDatabase();
      try {
        await notesDB.setItem(noteKey(snapshot.id), snapshot);
      } catch (error) {
        throw toStorageError('保存笔记到 IndexedDB 失败', error);
      }
    });
  },

  saveNotes(notes) {
    const snapshots = (Array.isArray(notes) ? notes : []).map(note => {
      assertNote(note);
      return cloneValue(note);
    });

    return enqueueWrite(async () => {
      await ensureDatabase();
      try {
        const existingKeys = (await notesDB.keys()).filter(key => String(key).startsWith(NOTE_KEY_PREFIX));
        const nextKeys = new Set(snapshots.map(note => noteKey(note.id)));

        for (const note of snapshots) await notesDB.setItem(noteKey(note.id), note);
        for (const key of existingKeys) {
          if (!nextKeys.has(key)) await notesDB.removeItem(key);
        }
      } catch (error) {
        throw toStorageError('批量保存笔记到 IndexedDB 失败', error);
      }
    });
  },

  deleteNote(id) {
    return enqueueWrite(async () => {
      await ensureDatabase();
      try {
        await notesDB.removeItem(noteKey(id));
      } catch (error) {
        throw toStorageError('从 IndexedDB 删除笔记失败', error);
      }
    });
  },

  writeRecoveryDraft(id, draft) {
    try {
      localStorage.setItem(`${RECOVERY_DRAFT_PREFIX}${id}`, JSON.stringify(draft));
      return true;
    } catch {
      return false;
    }
  },

  getRecoveryDrafts() {
    const drafts = [];
    for (const key of readDraftKeys()) {
      try {
        const value = JSON.parse(localStorage.getItem(key));
        if (value && typeof value === 'object') drafts.push(value);
      } catch {
        try { localStorage.removeItem(key); } catch { /* Ignore blocked storage. */ }
      }
    }
    return drafts;
  },

  removeRecoveryDraft(id) {
    try {
      localStorage.removeItem(`${RECOVERY_DRAFT_PREFIX}${id}`);
    } catch {
      // IndexedDB remains the primary persistence layer when localStorage is blocked.
    }
  },

  async flush() {
    await writeQueue;
  },

  async requestPersistentStorage() {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  },

  async getStorageHealth() {
    await ensureDatabase();
    const meta = await notesDB.getItem(META_KEY);
    const noteCount = (await notesDB.keys()).filter(key => String(key).startsWith(NOTE_KEY_PREFIX)).length;

    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
      return {
        supported: false,
        usage: null,
        quota: null,
        persisted: null,
        noteCount,
        schemaVersion: meta?.schemaVersion || SCHEMA_VERSION
      };
    }

    const [{ usage = 0, quota = 0 }, persisted] = await Promise.all([
      navigator.storage.estimate(),
      navigator.storage.persisted?.() ?? Promise.resolve(false)
    ]);

    return {
      supported: true,
      usage,
      quota,
      usageRatio: quota > 0 ? usage / quota : 0,
      persisted,
      noteCount,
      schemaVersion: meta?.schemaVersion || SCHEMA_VERSION
    };
  }
};
