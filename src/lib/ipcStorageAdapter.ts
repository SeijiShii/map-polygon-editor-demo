import type { StorageAdapter, ChangeSet, PersistedDraft, DraftID, MapPolygon, Group } from 'map-polygon-editor'

export class IpcStorageAdapter implements StorageAdapter {
  async loadAll(): Promise<{ polygons: MapPolygon[]; groups: Group[]; drafts: PersistedDraft[] }> {
    const data = await window.api.loadAll()
    return {
      polygons: (data.polygons as MapPolygon[]) ?? [],
      groups: (data.groups as Group[]) ?? [],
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
