import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  loadAll: (): Promise<{ areas: unknown[]; drafts: unknown[] }> =>
    ipcRenderer.invoke('storage:loadAll'),

  batchWrite: (changeset: unknown): Promise<void> =>
    ipcRenderer.invoke('storage:batchWrite', changeset),

  saveDraft: (draft: unknown): Promise<void> =>
    ipcRenderer.invoke('storage:saveDraft', draft),

  deleteDraft: (id: string): Promise<void> =>
    ipcRenderer.invoke('storage:deleteDraft', id)
})
