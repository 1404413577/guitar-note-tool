import localforage from 'localforage';

const noteStoreDB = localforage.createInstance({
  name: 'guitar_learning_tool',
  storeName: 'notes_collection'
});

const STORAGE_KEY = 'guitar_learning_notes_data';
let writeQueue = Promise.resolve();

const cloneNotes = (notes) => JSON.parse(JSON.stringify(notes));

const enqueueWrite = (operation) => {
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

      if (data != null && !Array.isArray(data)) {
        throw new Error('笔记数据结构无效');
      }

      return data || [];
    } catch (error) {
      throw toStorageError('从 IndexedDB 读取笔记失败', error);
    }
  },

  saveNotes(notes) {
    const snapshot = cloneNotes(Array.isArray(notes) ? notes : []);

    return enqueueWrite(async () => {
      try {
        await noteStoreDB.setItem(STORAGE_KEY, snapshot);
      } catch (error) {
        throw toStorageError('保存笔记到 IndexedDB 失败', error);
      }
    });
  },

  async flush() {
    await writeQueue;
  },

  async getStorageHealth() {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
      return { supported: false, usage: null, quota: null, persisted: null };
    }

    const [{ usage = 0, quota = 0 }, persisted] = await Promise.all([
      navigator.storage.estimate(),
      navigator.storage.persisted?.() ?? Promise.resolve(false)
    ]);

    return { supported: true, usage, quota, persisted };
  }
};
