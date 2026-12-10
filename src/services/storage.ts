import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { HistoryItem } from '../types';

interface HistoryDB extends DBSchema {
    history: {
        key: string;
        value: HistoryItem;
        indexes: { by_timestamp: number };
    };
}

// named after the project's old name; renaming it would orphan everyone's saved history
const DB_NAME = 'texify';
const DB_VERSION = 1;
const STORE = 'history' as const;

let dbPromise: Promise<IDBPDatabase<HistoryDB>> | null = null;

function getDB(): Promise<IDBPDatabase<HistoryDB>> {
    if (!dbPromise) {
        dbPromise = openDB<HistoryDB>(DB_NAME, DB_VERSION, {
            upgrade(db) {
                const store = db.createObjectStore(STORE, { keyPath: 'id' });
                store.createIndex('by_timestamp', 'timestamp');
            },
        });
    }
    return dbPromise;
}

export const historyStorage = {
    async getAll(): Promise<HistoryItem[]> {
        const db = await getDB();
        const items = await db.getAllFromIndex(STORE, 'by_timestamp');
        return items.reverse();
    },

    async add(item: HistoryItem): Promise<void> {
        const db = await getDB();
        await db.put(STORE, item);
    },

    async remove(id: string): Promise<void> {
        const db = await getDB();
        await db.delete(STORE, id);
    },

    async clear(): Promise<void> {
        const db = await getDB();
        await db.clear(STORE);
    },
};

// history used to live in localStorage: move it into IndexedDB once, then drop the old key
const LEGACY_KEY = 'texify_history';

export async function migrateFromLocalStorage(): Promise<void> {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return;

    try {
        const items: HistoryItem[] = JSON.parse(raw);
        if (Array.isArray(items) && items.length > 0) {
            const db = await getDB();
            const tx = db.transaction(STORE, 'readwrite');
            await Promise.all(items.map(item => tx.store.put(item)));
            await tx.done;
        }
    } catch {
        // unreadable legacy data: nothing worth recovering
    } finally {
        localStorage.removeItem(LEGACY_KEY);
    }
}
