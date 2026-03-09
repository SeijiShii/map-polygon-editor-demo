import type { StorageAdapter, ChangeSet, PersistedDraft, DraftID, Area } from 'map-polygon-editor'

export class IpcStorageAdapter implements StorageAdapter {
  async loadAll(): Promise<{ areas: Area[]; drafts: PersistedDraft[] }> {
    const data = await window.api.loadAll()
    return {
      areas: (data.areas as Area[]) ?? [],
      drafts: (data.drafts as PersistedDraft[]) ?? []
    }
  }

  async batchWrite(changes: ChangeSet): Promise<void> {
    await window.api.batchWrite(changes)
  }

  async saveDraft(draft: PersistedDraft): Promise<void> {
    await window.api.saveDraft(draft)
  }

  async deleteDraft(id: DraftID): Promise<void> {
    await window.api.deleteDraft(id as string)
  }
}
