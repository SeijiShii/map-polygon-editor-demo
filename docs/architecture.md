# Map Polygon Editor Demo — アーキテクチャ

## 概要

`map-polygon-editor` ライブラリのデモ用 Electron デスクトップアプリ。
地図上でポリゴンを描画・保存・管理する個別訪問アプリのプロトタイプ。

## 技術スタック

| レイヤー | 技術 | バージョン |
|---|---|---|
| デスクトップフレームワーク | Electron | 34.x |
| ビルドツール | electron-vite + Vite | 2.3.x / 5.4.x |
| フロントエンド | React + TypeScript | 18.x / 5.7.x |
| 地図表示 | Leaflet | 1.9.4 |
| 地図タイル | OpenStreetMap | — |
| ポリゴン管理 | map-polygon-editor (GitHub) | 0.1.0 |

## プロジェクト構成

```
map-polygon-editor-demo/
├── electron/
│   ├── main/index.ts          # Electron メインプロセス
│   └── preload/index.ts       # IPC ブリッジ (contextBridge)
├── src/
│   ├── main.tsx               # React エントリポイント
│   ├── App.tsx                # アプリルート (状態管理・操作ハンドラ)
│   ├── App.css                # 全スタイル定義
│   ├── env.d.ts               # window.api 型定義
│   ├── components/
│   │   ├── MapCanvas.tsx      # Leaflet 地図コンポーネント
│   │   └── AreaPanel.tsx      # 右サイドパネル (保存フォーム + エリア一覧)
│   └── lib/
│       └── ipcStorageAdapter.ts  # StorageAdapter の IPC 実装
├── docs/                      # ドキュメント
├── electron.vite.config.ts    # ビルド設定
├── index.html                 # HTML テンプレート
├── tsconfig.json              # TS 設定 (references)
├── tsconfig.web.json          # レンダラー用 TS 設定
└── tsconfig.node.json         # メイン/プリロード用 TS 設定
```

## アーキテクチャ図

```
┌─────────────────────────────────────────────────┐
│                  Electron Main                   │
│  ┌─────────────────────────────────────────────┐ │
│  │  IPC Handlers                               │ │
│  │  - storage:loadAll                          │ │
│  │  - storage:batchWrite                       │ │
│  │  - storage:saveDraft                        │ │
│  │  - storage:deleteDraft                      │ │
│  └──────────────┬──────────────────────────────┘ │
│                 │ JSON ファイル R/W               │
│                 ▼                                │
│  userData/map-polygon-editor-demo/data.json      │
└────────────────────┬────────────────────────────┘
                     │ IPC (contextBridge)
┌────────────────────▼────────────────────────────┐
│              Renderer (React)                    │
│                                                  │
│  ┌──────────────────────────────────────────┐    │
│  │  App.tsx                                  │    │
│  │  - MapPolygonEditor インスタンス管理      │    │
│  │  - 描画モード制御 (idle/drawing/saving)   │    │
│  │  - Undo/Redo                              │    │
│  └────┬──────────────────────────┬───────────┘    │
│       │                          │               │
│  ┌────▼──────────┐    ┌─────────▼───────────┐   │
│  │ MapCanvas.tsx  │    │  AreaPanel.tsx       │   │
│  │ - Leaflet地図  │    │  - 保存フォーム     │   │
│  │ - OSMタイル    │    │  - エリア一覧       │   │
│  │ - ポリゴン描画 │    │  - 削除操作         │   │
│  └───────────────┘    └─────────────────────┘   │
│                                                  │
│  ┌──────────────────────────────────────────┐    │
│  │  IpcStorageAdapter                        │    │
│  │  StorageAdapter 実装 → window.api 経由    │    │
│  └──────────────────────────────────────────┘    │
└──────────────────────────────────────────────────┘
```

## map-polygon-editor ライブラリ

GitHub: `github:SeijiShii/map-polygon-editor`

v2 で Area/AreaLevel モデルが廃止され、**Polygon + Group** のデータ志向モデルに移行した。

### 主要な型

| 型 | 説明 |
|---|---|
| `MapPolygon` | ジオメトリを持つリーフノード (GeoJSONPolygon + メタデータ) |
| `PolygonID` | ポリゴン ID (branded string) |
| `Group` | 論理コンテナ (ジオメトリなし、親子階層を構成) |
| `GroupID` | グループ ID (branded string) |
| `GeoJSONPolygon` | `{ type: "Polygon", coordinates: number[][][] }` |
| `DraftShape` | 描画中のポリゴン (`points: Point[]` + `isClosed`) |
| `PersistedDraft` | 永続化されたドラフト (DraftID 付き) |
| `StorageAdapter` | 永続化インターフェース |
| `ChangeSet` | バッチ書き込み用の変更セット (polygons + groups) |
| `HistoryEntry` | Undo/Redo 用の履歴エントリ |
| `GeometryViolation` | ドラフト検証結果 (TOO_FEW_VERTICES/SELF_INTERSECTION/ZERO_AREA) |

### MapPolygonEditor API

#### 初期化・クエリ (同期)

| メソッド | 戻り値 | 説明 |
|---|---|---|
| `initialize()` | `Promise<void>` | StorageAdapter からデータ読み込み |
| `getPolygon(id)` | `MapPolygon \| null` | ポリゴン取得 |
| `getGroup(id)` | `Group \| null` | グループ取得 |
| `getAllPolygons()` | `MapPolygon[]` | 全ポリゴン取得 |
| `getAllGroups()` | `Group[]` | 全グループ取得 |
| `getRoots()` | `(MapPolygon \| Group)[]` | ルートノード一覧 |
| `getChildren(groupId)` | `(MapPolygon \| Group)[]` | グループ直下の子要素 |
| `getDescendantPolygons(groupId)` | `MapPolygon[]` | グループ配下の全ポリゴン (再帰) |
| `getGroupPolygons(groupId)` | `GeoJSONPolygon[]` | グループ配下のジオメトリ (union 済み) |

#### ポリゴン操作 (非同期)

| メソッド | 説明 |
|---|---|
| `saveAsPolygon(draft, name)` | ドラフトをポリゴンとして保存 |
| `renamePolygon(id, name)` | ポリゴン名を変更 |
| `deletePolygon(id)` | ポリゴンを削除 |
| `loadPolygonToDraft(id)` | 既存ポリゴンをドラフトとして読み込み |
| `updatePolygonGeometry(id, draft)` | ポリゴンのジオメトリを更新 |

#### ジオメトリ操作 (非同期)

| メソッド | 説明 |
|---|---|
| `sharedEdgeMove(polygonIds, delta)` | 共有辺の移動 |
| `expandWithPolygon(targetId, draft)` | ポリゴンをドラフトで拡張 |
| `punchHole(targetId, draft)` | ポリゴンに穴を開ける |
| `carveInnerPolygon(targetId, draft, name)` | 内部ポリゴンを切り出す |
| `splitPolygon(targetId, linePoints, names)` | ポリゴンを分割 |

#### グループ操作 (非同期)

| メソッド | 説明 |
|---|---|
| `createGroup(name, childIds)` | グループ作成 (子ノード指定) |
| `renameGroup(id, name)` | グループ名を変更 |
| `deleteGroup(id, mode)` | グループ削除 (cascade/reparent) |
| `moveToGroup(nodeIds, targetGroupId)` | ノードをグループに移動 |
| `ungroupChildren(groupId)` | 子ノードをルートに戻す |

#### ドラフト操作 (純粋関数)

| 関数 | 説明 |
|---|---|
| `createDraft()` | 空のドラフト生成 |
| `addPoint(draft, point)` | 頂点追加 |
| `insertPoint(draft, index, point)` | 頂点挿入 |
| `movePoint(draft, index, point)` | 頂点移動 |
| `removePoint(draft, index)` | 頂点削除 |
| `closeDraft(draft)` | ドラフトを閉じる |
| `openDraft(draft)` | ドラフトを開く |
| `draftToGeoJSON(draft)` | GeoJSONPolygon に変換 |
| `validateDraft(draft)` | ジオメトリ検証 |

#### Undo/Redo・ドラフト永続化

| メソッド | 説明 |
|---|---|
| `canUndo()` / `canRedo()` | Undo/Redo 可能か |
| `undo()` / `redo()` | Undo/Redo 実行 |
| `saveDraftToStorage(draft, id?)` | ドラフトを永続化 |
| `loadDraftFromStorage(id)` | ドラフトを読み込み |
| `listPersistedDrafts()` | 永続化ドラフト一覧 |
| `deleteDraftFromStorage(id)` | ドラフトを削除 |

### StorageAdapter インターフェース

```typescript
interface StorageAdapter {
  loadAll(): Promise<{
    polygons: MapPolygon[]
    groups: Group[]
    drafts: PersistedDraft[]
  }>
  batchWrite(changes: ChangeSet): Promise<void>
  saveDraft(draft: PersistedDraft): Promise<void>
  deleteDraft(id: DraftID): Promise<void>
}
```

### ChangeSet 構造

```typescript
interface ChangeSet {
  createdPolygons: MapPolygon[]
  deletedPolygonIds: PolygonID[]
  modifiedPolygons: MapPolygon[]
  createdGroups: Group[]
  deletedGroupIds: GroupID[]
  modifiedGroups: Group[]
}
```

## データフロー

### 描画→保存フロー

```
1. ユーザーが「新しいポリゴンを描画」ボタンをクリック
   → mode: idle → drawing

2. 地図クリックで頂点追加
   → addPoint(draft, {lat, lng})
   → MapCanvas が DraftShape をポリライン/ポリゴンで描画

3. 「閉じて保存」ボタンをクリック
   → closeDraft(draft)
   → mode: drawing → saving

4. パネルでポリゴン名を入力して「保存」
   → editor.saveAsPolygon(draft, name)
   → IPC → メインプロセス → data.json に書き込み
   → mode: saving → idle
```

### 永続化

- 保存先: `{userData}/map-polygon-editor-demo/data.json`
- 形式: `{ polygons: MapPolygon[], groups: Group[], drafts: PersistedDraft[] }`
- 操作: ChangeSet ベースのバッチ書き込み

## NOTE: デモアプリの未対応箇所

現在のデモアプリ (App.tsx, AreaPanel.tsx 等) は旧 Area/AreaLevel API を使用しており、
v2 の Polygon+Group API への移行が必要。主な変更点:

- `Area` → `MapPolygon` + `Group`
- `AreaLevel` (国/都道府県/市区町村) → 廃止 (Group による自由な階層構造)
- `AreaID` → `PolygonID` / `GroupID`
- `saveAsArea()` → `saveAsPolygon()`
- `deleteArea()` → `deletePolygon()`
- `getAllAreas()` → `getAllPolygons()` / `getAllGroups()`
- `StorageAdapter.loadAll()` の戻り値: `{ areas }` → `{ polygons, groups, drafts }`

## 地図設定

- 初期表示: 東京 (35.68, 139.69), ズーム 9
- ダブルクリックズーム: 無効 (描画操作と干渉するため)
- タイルプロバイダ: OpenStreetMap
- アイコン: Leaflet デフォルトアイコンを CDN から取得 (Vite 対応)
