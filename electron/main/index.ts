import { app, BrowserWindow, ipcMain, net, protocol, shell } from "electron";
import { join } from "path";
import { readFile, writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import { optimizer, is } from "@electron-toolkit/utils";

// ---------------------------------------------------------------------------
// Persistence helpers
// ---------------------------------------------------------------------------

const dataDir = join(app.getPath("userData"), "map-polygon-editor-demo");
const dataFile = join(dataDir, "data.json");

interface AppData {
  polygons: unknown[];
  groups: unknown[];
  drafts: unknown[];
}

async function ensureDataDir(): Promise<void> {
  if (!existsSync(dataDir)) {
    await mkdir(dataDir, { recursive: true });
  }
}

async function loadData(): Promise<AppData> {
  await ensureDataDir();
  if (!existsSync(dataFile)) {
    return { polygons: [], groups: [], drafts: [] };
  }
  const raw = await readFile(dataFile, "utf-8");
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  return {
    polygons: (parsed.polygons as unknown[]) ?? [],
    groups: (parsed.groups as unknown[]) ?? [],
    drafts: (parsed.drafts as unknown[]) ?? [],
  };
}

async function saveData(data: AppData): Promise<void> {
  await ensureDataDir();
  await writeFile(dataFile, JSON.stringify(data, null, 2), "utf-8");
}

// ---------------------------------------------------------------------------
// Tile providers
// ---------------------------------------------------------------------------

interface TileProvider {
  name: string;
  urlTemplate: (z: string, x: string, y: string) => string;
}

const TILE_PROVIDERS: Record<string, TileProvider> = {
  osm: {
    name: "OpenStreetMap",
    urlTemplate: (z, x, y) =>
      `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
  },
  gsi: {
    name: "地理院地図",
    urlTemplate: (z, x, y) =>
      `https://cyberjapandata.gsi.go.jp/xyz/std/${z}/${x}/${y}.png`,
  },
};

// ---------------------------------------------------------------------------
// Tile cache helpers
// ---------------------------------------------------------------------------

const tileCacheBaseDir = join(dataDir, "tile-cache");

interface TileMeta {
  etag?: string;
  lastModified?: string;
}

function tilePaths(provider: string, z: string, x: string, y: string) {
  const dir = join(tileCacheBaseDir, provider, z, x);
  return {
    dir,
    png: join(dir, `${y}.png`),
    meta: join(dir, `${y}.meta.json`),
  };
}

async function getCachedTile(
  provider: string,
  z: string,
  x: string,
  y: string,
): Promise<{ data: Buffer; meta: TileMeta } | null> {
  const paths = tilePaths(provider, z, x, y);
  if (!existsSync(paths.png)) return null;
  const data = await readFile(paths.png);
  let meta: TileMeta = {};
  if (existsSync(paths.meta)) {
    try {
      meta = JSON.parse(await readFile(paths.meta, "utf-8")) as TileMeta;
    } catch {
      // ignore corrupt meta
    }
  }
  return { data, meta };
}

async function saveTileToCache(
  provider: string,
  z: string,
  x: string,
  y: string,
  data: Buffer,
  meta: TileMeta,
): Promise<void> {
  const paths = tilePaths(provider, z, x, y);
  if (!existsSync(paths.dir)) {
    await mkdir(paths.dir, { recursive: true });
  }
  await writeFile(paths.png, data);
  await writeFile(paths.meta, JSON.stringify(meta), "utf-8");
}

async function revalidateTile(
  provider: string,
  z: string,
  x: string,
  y: string,
  meta: TileMeta,
): Promise<void> {
  const prov = TILE_PROVIDERS[provider];
  if (!prov) return;
  const tileUrl = prov.urlTemplate(z, x, y);
  const headers: Record<string, string> = {
    "User-Agent": "map-polygon-editor-demo/0.1.0",
  };
  if (meta.etag) headers["If-None-Match"] = meta.etag;
  if (meta.lastModified) headers["If-Modified-Since"] = meta.lastModified;

  try {
    const resp = await net.fetch(tileUrl, { headers });
    if (resp.status === 304) return;
    if (!resp.ok) return;

    const buffer = Buffer.from(await resp.arrayBuffer());
    const newMeta: TileMeta = {
      etag: resp.headers.get("ETag") ?? undefined,
      lastModified: resp.headers.get("Last-Modified") ?? undefined,
    };
    await saveTileToCache(provider, z, x, y, buffer, newMeta);
  } catch {
    // revalidation is best-effort
  }
}

async function fetchTileFromProvider(
  provider: string,
  z: string,
  x: string,
  y: string,
): Promise<Response> {
  const prov = TILE_PROVIDERS[provider];
  if (!prov) {
    return new Response(`Unknown provider: ${provider}`, { status: 400 });
  }

  // Check cache first
  const cached = await getCachedTile(provider, z, x, y);
  if (cached) {
    revalidateTile(provider, z, x, y, cached.meta).catch(() => {});
    return new Response(new Uint8Array(cached.data), {
      headers: { "Content-Type": "image/png" },
    });
  }

  // Cache miss — fetch from upstream
  const tileUrl = prov.urlTemplate(z, x, y);
  const resp = await net.fetch(tileUrl, {
    headers: { "User-Agent": "map-polygon-editor-demo/0.1.0" },
  });
  if (!resp.ok) {
    throw new Error(`${provider} fetch failed: ${resp.status}`);
  }
  const buffer = Buffer.from(await resp.arrayBuffer());
  const meta: TileMeta = {
    etag: resp.headers.get("ETag") ?? undefined,
    lastModified: resp.headers.get("Last-Modified") ?? undefined,
  };
  saveTileToCache(provider, z, x, y, buffer, meta).catch(() => {});

  return new Response(new Uint8Array(buffer), {
    headers: { "Content-Type": "image/png" },
  });
}

// ---------------------------------------------------------------------------
// Register tile: protocol scheme (must be before app.whenReady)
// ---------------------------------------------------------------------------

protocol.registerSchemesAsPrivileged([
  {
    scheme: "tile",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
    },
  },
]);

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      sandbox: false,
    },
  });

  mainWindow.on("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: "deny" };
  });

  if (is.dev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

app.whenReady().then(() => {
  app.on("browser-window-created", (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  // ---- Tile cache protocol handler ----
  protocol.handle("tile", async (request) => {
    // URL format: tile://{provider}/{z}/{x}/{y}.png
    const url = new URL(request.url);
    const provider = url.hostname; // "osm" or "gsi"
    const parts = url.pathname
      .replace(/^\/+/, "")
      .replace(/\.png$/, "")
      .split("/");
    if (parts.length !== 3) {
      return new Response("Invalid tile path", { status: 400 });
    }
    const [z, x, y] = parts;

    try {
      return await fetchTileFromProvider(provider, z!, x!, y!);
    } catch {
      // For GSI: fallback to OSM when tile is unavailable
      if (provider === "gsi") {
        try {
          return await fetchTileFromProvider("osm", z!, x!, y!);
        } catch (e) {
          return new Response(`Tile fetch error: ${e}`, { status: 502 });
        }
      }
      return new Response("Tile not available", { status: 404 });
    }
  });

  // IPC: loadAll
  ipcMain.handle("storage:loadAll", async () => {
    return await loadData();
  });

  // IPC: batchWrite — applies ChangeSet to persisted JSON
  ipcMain.handle(
    "storage:batchWrite",
    async (
      _,
      changeset: {
        createdPolygons: Array<{ id: string }>;
        deletedPolygonIds: string[];
        modifiedPolygons: Array<{ id: string }>;
        createdGroups: Array<{ id: string }>;
        deletedGroupIds: string[];
        modifiedGroups: Array<{ id: string }>;
      },
    ) => {
      const data = await loadData();

      // Polygons
      for (const p of changeset.createdPolygons) {
        data.polygons.push(p);
      }
      for (const id of changeset.deletedPolygonIds) {
        data.polygons = data.polygons.filter(
          (p) => (p as { id: string }).id !== id,
        );
      }
      for (const p of changeset.modifiedPolygons) {
        const idx = data.polygons.findIndex(
          (x) => (x as { id: string }).id === p.id,
        );
        if (idx >= 0) data.polygons[idx] = p;
      }

      // Groups
      for (const g of changeset.createdGroups) {
        data.groups.push(g);
      }
      for (const id of changeset.deletedGroupIds) {
        data.groups = data.groups.filter(
          (g) => (g as { id: string }).id !== id,
        );
      }
      for (const g of changeset.modifiedGroups) {
        const idx = data.groups.findIndex(
          (x) => (x as { id: string }).id === g.id,
        );
        if (idx >= 0) data.groups[idx] = g;
      }

      await saveData(data);
    },
  );

  // IPC: saveDraft
  ipcMain.handle("storage:saveDraft", async (_, draft: { id: string }) => {
    const data = await loadData();
    const idx = data.drafts.findIndex(
      (d) => (d as { id: string }).id === draft.id,
    );
    if (idx >= 0) {
      data.drafts[idx] = draft;
    } else {
      data.drafts.push(draft);
    }
    await saveData(data);
  });

  // IPC: deleteDraft
  ipcMain.handle("storage:deleteDraft", async (_, id: string) => {
    const data = await loadData();
    data.drafts = data.drafts.filter((d) => (d as { id: string }).id !== id);
    await saveData(data);
  });

  createWindow();

  app.on("activate", function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
