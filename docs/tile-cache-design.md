# タイルキャッシュ設計

## 目的

OpenStreetMap タイルサーバーへのリクエストを削減し、
同一エリアの再訪問時にローカルキャッシュから高速表示する。
個別訪問アプリでは同じ地域を繰り返し表示するため効果が大きい。

## 設計方針

Electron の `protocol.handle` でカスタムプロトコル `tile:` を登録し、
タイルリクエストをメインプロセスでインターセプトする。

## アーキテクチャ

```
MapCanvas (Renderer)
  │
  │  L.tileLayer('tile://osm/{z}/{x}/{y}.png')
  │
  ▼
protocol.handle('tile')        ← Electron メインプロセス
  │
  ├─ キャッシュにある？ → YES → ディスクから読み取り → Response 返却
  │
  └─ NO → net.fetch('https://tile.openstreetmap.org/...')
           │
           ├─ 成功 → ディスクに保存 → Response 返却
           └─ 失敗 → エラー Response
```

## キャッシュディレクトリ構成

```
{userData}/map-polygon-editor-demo/
├── data.json              # 既存: エリア・ドラフトデータ
└── tile-cache/
    └── osm/
        └── {z}/
            └── {x}/
                └── {y}.png
```

## 実装対象ファイル

### 1. electron/main/index.ts

- `protocol.handle('tile', ...)` を `app.whenReady()` 内で登録
- キャッシュディレクトリ: `{userData}/map-polygon-editor-demo/tile-cache/osm/`
- 処理フロー:
  1. URL パスから z/x/y を抽出
  2. キャッシュファイルの存在チェック
  3. キャッシュヒット → `readFile` で読み取り、`new Response(buffer)` を返却
  4. キャッシュミス → `net.fetch` で OSM から取得 → ディスク保存 → Response 返却

### 2. src/components/MapCanvas.tsx

- タイル URL を `tile://osm/{z}/{x}/{y}.png` に変更
- attribution は変更なし (OSM クレジット維持)

### 3. electron/main/index.ts (protocol 登録タイミング)

- `protocol.registerSchemesAsPrivileged` は `app.whenReady()` の前に呼ぶ必要がある
- `tile` スキームに `standard`, `secure`, `supportFetchAPI` を設定

## OSM 利用規約の遵守

- User-Agent ヘッダにアプリ名を設定
- リクエスト間隔の制限は不要 (キャッシュにより自然に削減される)
- Attribution を地図上に表示 (既存の実装を維持)

## キャッシュポリシー

- 有効期限: なし (地図タイルは頻繁に更新されないため)
- 将来的に必要なら:
  - ファイルの mtime ベースで一定期間後に再取得
  - キャッシュクリアボタンの UI 追加
  - 最大キャッシュサイズの制限

## オフライン対応

キャッシュ済みエリアはオフラインでも表示可能。
未キャッシュエリアはグレータイル (またはエラー) になる。

## 想定されるキャッシュサイズ

| ズームレベル | 1タイル | 概算用途 |
|---|---|---|
| 9-12 | ~20KB | 広域表示 (市区町村) |
| 13-16 | ~30KB | 詳細表示 (個別訪問) |
| 17-18 | ~40KB | 住所レベル |

個別訪問で特定市区町村をカバーする場合:
- ズーム 13-17 で約 1,000〜5,000 タイル ≈ 30〜200MB

## ステータス

- [ ] protocol.registerSchemesAsPrivileged 追加
- [ ] protocol.handle でキャッシュハンドラ実装
- [ ] MapCanvas のタイル URL 変更
- [ ] 動作確認
