import { useState, useEffect, useRef, useCallback } from "react";
import {
  MapPolygonEditor,
  type MapPolygon,
  type PolygonID,
  type DraftShape,
  createDraft,
  addPoint,
  closeDraft,
} from "map-polygon-editor";
import { IpcStorageAdapter } from "./lib/ipcStorageAdapter";
import MapCanvas from "./components/MapCanvas";
import PolygonPanel from "./components/PolygonPanel";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type AppMode = "idle" | "drawing" | "saving";

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

export default function App() {
  const editorRef = useRef<MapPolygonEditor | null>(null);

  const [initialized, setInitialized] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [mode, setMode] = useState<AppMode>("idle");
  const [draft, setDraft] = useState<DraftShape>(createDraft());
  const [polygons, setPolygons] = useState<MapPolygon[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  // ---- Initialize editor once ----
  useEffect(() => {
    const adapter = new IpcStorageAdapter();
    const editor = new MapPolygonEditor({
      storageAdapter: adapter,
    });
    editorRef.current = editor;

    editor
      .initialize()
      .then(() => {
        setPolygons(editor.getAllPolygons());
        setCanUndo(editor.canUndo());
        setCanRedo(editor.canRedo());
        setInitialized(true);
      })
      .catch((e: unknown) => {
        setInitError(String(e));
      });
  }, []);

  // ---- Helpers ----

  const refreshState = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    setPolygons(editor.getAllPolygons());
    setCanUndo(editor.canUndo());
    setCanRedo(editor.canRedo());
  }, []);

  // ---- Drawing ----

  const handleStartDrawing = useCallback(() => {
    setDraft(createDraft());
    setMode("drawing");
  }, []);

  const handleMapClick = useCallback(
    (lat: number, lng: number) => {
      if (mode !== "drawing") return;
      setDraft((prev) => addPoint(prev, { lat, lng }));
    },
    [mode],
  );

  const handleCloseDraft = useCallback(() => {
    setDraft((prev) => {
      if (prev.points.length < 3) return prev;
      return closeDraft(prev);
    });
    setMode("saving");
  }, []);

  const handleCancel = useCallback(() => {
    setDraft(createDraft());
    setMode("idle");
  }, []);

  // ---- Save ----

  const handleSavePolygon = useCallback(
    async (name: string) => {
      const editor = editorRef.current;
      if (!editor || !draft.isClosed) return;
      try {
        await editor.saveAsPolygon(draft, name);
        setDraft(createDraft());
        setMode("idle");
        refreshState();
      } catch (e) {
        console.error("saveAsPolygon error:", e);
        alert(String(e));
      }
    },
    [draft, refreshState],
  );

  // ---- Delete ----

  const handleDeletePolygon = useCallback(
    async (id: PolygonID) => {
      const editor = editorRef.current;
      if (!editor) return;
      try {
        await editor.deletePolygon(id);
        refreshState();
      } catch (e) {
        console.error("deletePolygon error:", e);
        alert(String(e));
      }
    },
    [refreshState],
  );

  // ---- Undo / Redo ----

  const handleUndo = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.undo();
    refreshState();
  }, [refreshState]);

  const handleRedo = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.redo();
    refreshState();
  }, [refreshState]);

  // ---- Render ----

  if (!initialized && !initError) {
    return <div className="initializing">初期化中...</div>;
  }

  if (initError) {
    return (
      <div className="initializing" style={{ color: "#e74c3c" }}>
        初期化エラー: {initError}
      </div>
    );
  }

  const modeHint =
    mode === "drawing"
      ? `描画モード — 地図をクリックして頂点を追加（${draft.points.length} 点）。3点以上で「閉じて保存」が有効になります。`
      : mode === "saving"
        ? "保存モード — 右パネルでポリゴン名を入力して保存してください。"
        : null;

  return (
    <div className="app">
      {/* Toolbar */}
      <div className="toolbar">
        <span className="toolbar-title">Map Polygon Editor Demo</span>
        <div className="toolbar-actions">
          {mode === "idle" && (
            <button className="btn-success" onClick={handleStartDrawing}>
              ＋ 新しいポリゴンを描画
            </button>
          )}
          {mode === "drawing" && (
            <>
              <button
                className="btn-success"
                onClick={handleCloseDraft}
                disabled={draft.points.length < 3}
              >
                ✓ 閉じて保存
              </button>
              <button className="btn-danger" onClick={handleCancel}>
                ✕ キャンセル
              </button>
            </>
          )}
          {mode === "saving" && (
            <button className="btn-danger" onClick={handleCancel}>
              ✕ キャンセル
            </button>
          )}
          <button onClick={handleUndo} disabled={!canUndo}>
            ↩ Undo
          </button>
          <button onClick={handleRedo} disabled={!canRedo}>
            ↪ Redo
          </button>
        </div>
      </div>

      {/* Mode hint bar */}
      {modeHint && <div className="mode-hint">{modeHint}</div>}

      {/* Main content */}
      <div className="content">
        <MapCanvas
          polygons={polygons}
          draft={mode !== "idle" ? draft : null}
          mode={mode}
          onMapClick={handleMapClick}
        />
        <PolygonPanel
          mode={mode}
          polygons={polygons}
          onSavePolygon={handleSavePolygon}
          onCancelSave={handleCancel}
          onDeletePolygon={handleDeletePolygon}
        />
      </div>
    </div>
  );
}
