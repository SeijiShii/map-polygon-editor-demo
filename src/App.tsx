import { useState, useEffect, useRef, useCallback } from 'react'
import {
  MapPolygonEditor,
  type Area,
  type AreaLevel,
  type AreaID,
  type DraftShape,
  createDraft,
  addPoint,
  closeDraft
} from 'map-polygon-editor'
import { IpcStorageAdapter } from './lib/ipcStorageAdapter'
import MapCanvas from './components/MapCanvas'
import AreaPanel from './components/AreaPanel'

// ---------------------------------------------------------------------------
// Area level configuration (hardcoded for demo)
// ---------------------------------------------------------------------------

const AREA_LEVELS: AreaLevel[] = [
  { key: 'country', name: '国', parent_level_key: null, description: '国レベル' },
  { key: 'prefecture', name: '都道府県', parent_level_key: 'country', description: '都道府県レベル' },
  { key: 'city', name: '市区町村', parent_level_key: 'prefecture', description: '市区町村レベル' }
]

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type AppMode = 'idle' | 'drawing' | 'saving'

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

export default function App() {
  const editorRef = useRef<MapPolygonEditor | null>(null)

  const [initialized, setInitialized] = useState(false)
  const [initError, setInitError] = useState<string | null>(null)
  const [mode, setMode] = useState<AppMode>('idle')
  const [draft, setDraft] = useState<DraftShape>(createDraft())
  const [areas, setAreas] = useState<Area[]>([])
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)

  // ---- Initialize editor once ----
  useEffect(() => {
    const adapter = new IpcStorageAdapter()
    const editor = new MapPolygonEditor({
      storageAdapter: adapter,
      areaLevels: AREA_LEVELS
    })
    editorRef.current = editor

    editor
      .initialize()
      .then(() => {
        setAreas(editor.getAllAreas())
        setCanUndo(editor.canUndo())
        setCanRedo(editor.canRedo())
        setInitialized(true)
      })
      .catch((e: unknown) => {
        setInitError(String(e))
      })
  }, [])

  // ---- Helpers ----

  const refreshAreas = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    setAreas(editor.getAllAreas())
    setCanUndo(editor.canUndo())
    setCanRedo(editor.canRedo())
  }, [])

  // ---- Drawing ----

  const handleStartDrawing = useCallback(() => {
    setDraft(createDraft())
    setMode('drawing')
  }, [])

  const handleMapClick = useCallback(
    (lat: number, lng: number) => {
      if (mode !== 'drawing') return
      setDraft((prev) => addPoint(prev, { lat, lng }))
    },
    [mode]
  )

  const handleCloseDraft = useCallback(() => {
    setDraft((prev) => {
      if (prev.points.length < 3) return prev
      return closeDraft(prev)
    })
    setMode('saving')
  }, [])

  const handleCancel = useCallback(() => {
    setDraft(createDraft())
    setMode('idle')
  }, [])

  // ---- Save ----

  const handleSaveArea = useCallback(
    async (name: string, levelKey: string, parentId?: AreaID) => {
      const editor = editorRef.current
      if (!editor || !draft.isClosed) return
      try {
        await editor.saveAsArea(draft, name, levelKey, parentId)
        setDraft(createDraft())
        setMode('idle')
        refreshAreas()
      } catch (e) {
        console.error('saveAsArea error:', e)
        alert(String(e))
      }
    },
    [draft, refreshAreas]
  )

  // ---- Delete ----

  const handleDeleteArea = useCallback(
    async (id: AreaID) => {
      const editor = editorRef.current
      if (!editor) return
      try {
        await editor.deleteArea(id)
        refreshAreas()
      } catch (e) {
        console.error('deleteArea error:', e)
        alert(String(e))
      }
    },
    [refreshAreas]
  )

  // ---- Undo / Redo ----

  const handleUndo = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    editor.undo()
    refreshAreas()
  }, [refreshAreas])

  const handleRedo = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    editor.redo()
    refreshAreas()
  }, [refreshAreas])

  // ---- Render ----

  if (!initialized && !initError) {
    return <div className="initializing">初期化中...</div>
  }

  if (initError) {
    return <div className="initializing" style={{ color: '#e74c3c' }}>初期化エラー: {initError}</div>
  }

  const modeHint =
    mode === 'drawing'
      ? `描画モード — 地図をクリックして頂点を追加（${draft.points.length} 点）。3点以上で「閉じて保存」が有効になります。`
      : mode === 'saving'
      ? '保存モード — 右パネルでエリア名・レベルを入力して保存してください。'
      : null

  return (
    <div className="app">
      {/* Toolbar */}
      <div className="toolbar">
        <span className="toolbar-title">Map Polygon Editor Demo</span>
        <div className="toolbar-actions">
          {mode === 'idle' && (
            <button className="btn-success" onClick={handleStartDrawing}>
              ＋ 新しいエリアを描画
            </button>
          )}
          {mode === 'drawing' && (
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
          {mode === 'saving' && (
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
          areas={areas}
          areaLevels={AREA_LEVELS}
          draft={mode !== 'idle' ? draft : null}
          mode={mode}
          onMapClick={handleMapClick}
        />
        <AreaPanel
          mode={mode}
          areas={areas}
          areaLevels={AREA_LEVELS}
          onSaveArea={handleSaveArea}
          onCancelSave={handleCancel}
          onDeleteArea={handleDeleteArea}
        />
      </div>
    </div>
  )
}
