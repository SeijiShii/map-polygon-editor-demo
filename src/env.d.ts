/// <reference types="vite/client" />

interface Window {
  api: {
    loadAll: () => Promise<{
      polygons: unknown[];
      groups: unknown[];
      drafts: unknown[];
    }>;
    batchWrite: (changeset: unknown) => Promise<void>;
    saveDraft: (draft: unknown) => Promise<void>;
    deleteDraft: (id: string) => Promise<void>;
  };
}
