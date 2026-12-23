const DB_NAME = 'tempocast_mp3_library_v1';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';
const URI_PREFIX = 'idb-mp3://';

export interface StoredMp3Record {
  id: string;
  blob: Blob;
  title: string;
  fileName: string;
  durationSec: number;
  sizeBytes: number;
  bitrateKbps: number;
  savedAt: number;
}

export function isLocalMp3Uri(value: string): boolean {
  return value.startsWith(URI_PREFIX);
}

export function toLocalMp3Uri(id: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  return `${URI_PREFIX}${safeId}`;
}

export function extractLocalMp3Id(value: string): string {
  if (!isLocalMp3Uri(value)) return '';
  return value.slice(URI_PREFIX.length).trim();
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('เบราว์เซอร์นี้ไม่รองรับการเก็บไฟล์ MP3 ในเครื่อง (IndexedDB)'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('เปิดคลัง MP3 ในเครื่องไม่สำเร็จ'));
  });
}

export async function saveLocalMp3(record: StoredMp3Record): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('บันทึกไฟล์ MP3 ไม่สำเร็จ'));
    });
  } finally {
    db.close();
  }
}

export async function getLocalMp3Record(id: string): Promise<StoredMp3Record | null> {
  if (!id) return null;
  const db = await openDb();
  try {
    return await new Promise<StoredMp3Record | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as StoredMp3Record | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('อ่านไฟล์ MP3 ไม่สำเร็จ'));
    });
  } finally {
    db.close();
  }
}

export async function getLocalMp3Blob(id: string): Promise<Blob | null> {
  const record = await getLocalMp3Record(id);
  return record?.blob ?? null;
}

export async function deleteLocalMp3(id: string): Promise<void> {
  if (!id) return;
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('ลบไฟล์ MP3 ไม่สำเร็จ'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Best-effort cleanup
  }
}
