# Map Polygon Editor Demo

[map-polygon-editor](https://github.com/SeijiShii/map-polygon-editor) ライブラリのデモ用 Electron デスクトップアプリ。
地図上でポリゴンを描画・保存・管理する個別訪問アプリのプロトタイプ。

## 技術スタック

- **Electron 34** + **electron-vite**
- **React 18** + **TypeScript 5.7**
- **Leaflet 1.9** (OpenStreetMap タイル / ローカルキャッシュ付き)
- **map-polygon-editor** (GitHub 参照)

## セットアップ

```bash
npm install
```

## 開発

```bash
npm run dev
```

### WSL2 での実行

WSL2 から Electron (GUI) を起動するには **WSLg** が必要です。

- **Windows 11**: WSLg は標準搭載。そのまま `npm run dev` で起動可能。
- **Windows 10 / WSLg 無効**: X Server (VcXsrv 等) をインストールし、`export DISPLAY=:0` を設定してから実行。

## ビルド

```bash
npm run build
```

ビルド成果物は `out/` に出力されます。

## プロジェクト構成

```
├── electron/
│   ├── main/index.ts        # メインプロセス (IPC, タイルキャッシュ)
│   └── preload/index.ts     # IPC ブリッジ
├── src/
│   ├── App.tsx              # アプリルート (状態管理)
│   ├── components/
│   │   ├── MapCanvas.tsx    # Leaflet 地図
│   │   └── AreaPanel.tsx    # サイドパネル
│   └── lib/
│       └── ipcStorageAdapter.ts  # StorageAdapter 実装
├── docs/                    # 設計ドキュメント
└── electron.vite.config.ts  # ビルド設定
```

## タイルキャッシュ

OSM タイルはローカルにキャッシュされ、同じエリアの再表示時にネットワークリクエストを削減します。
キャッシュ済みエリアはオフラインでも表示可能です。

- キャッシュ先: `{userData}/map-polygon-editor-demo/tile-cache/osm/{z}/{x}/{y}.png`
- 更新検知: ETag / Last-Modified による stale-while-revalidate 方式

## ドキュメント

- [docs/architecture.md](docs/architecture.md) — アーキテクチャ・ライブラリ API
- [docs/tile-cache-design.md](docs/tile-cache-design.md) — タイルキャッシュ設計
- [docs/roadmap.md](docs/roadmap.md) — ロードマップ

## ライセンス

MIT
