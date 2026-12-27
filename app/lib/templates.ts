// Plantillas de memes del usuario, guardadas en su navegador (IndexedDB)
export interface Template { id: number; file: File }

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('redimension-memes', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('templates', { keyPath: 'id', autoIncrement: true })
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('templates', mode)
      const request = action(tx.objectStore('templates'))
      tx.oncomplete = () => { db.close(); resolve(request.result) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  })
}

export const listTemplates = () => run<Template[]>('readonly', (s) => s.getAll())
export const addTemplate = (file: File) => run('readwrite', (s) => s.add({ file }))
export const deleteTemplate = (id: number) => run('readwrite', (s) => s.delete(id))
