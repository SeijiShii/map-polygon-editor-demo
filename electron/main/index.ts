import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { join } from 'path'
import { readFile, writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { optimizer, is } from '@electron-toolkit/utils'

// ---------------------------------------------------------------------------
// Persistence helpers
// ---------------------------------------------------------------------------

const dataDir = join(app.getPath('userData'), 'map-polygon-editor-demo')
const dataFile = join(dataDir, 'data.json')

interface AppData {
  areas: unknown[]
  drafts: unknown[]
}

async function ensureDataDir(): Promise<void> {
  if (!existsSync(dataDir)) {
    await mkdir(dataDir, { recursive: true })
  }
}

async function loadData(): Promise<AppData> {
  await ensureDataDir()
  if (!existsSync(dataFile)) {
    return { areas: [], drafts: [] }
  }
  const raw = await readFile(dataFile, 'utf-8')
  return JSON.parse(raw) as AppData
}

async function saveData(data: AppData): Promise<void> {
  await ensureDataDir()
  await writeFile(dataFile, JSON.stringify(data, null, 2), 'utf-8')
}

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

app.whenReady().then(() => {
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC: loadAll
  ipcMain.handle('storage:loadAll', async () => {
    return await loadData()
  })

  // IPC: batchWrite — applies ChangeSet to persisted JSON
  ipcMain.handle(
    'storage:batchWrite',
    async (
      _,
      changeset: {
        created: Array<{ id: string }>
        deleted: string[]
        modified: Array<{ id: string }>
      }
    ) => {
      const data = await loadData()

      for (const area of changeset.created) {
        data.areas.push(area)
      }
      for (const id of changeset.deleted) {
        data.areas = data.areas.filter(
          (a) => (a as { id: string }).id !== id
        )
      }
      for (const area of changeset.modified) {
        const idx = data.areas.findIndex(
          (a) => (a as { id: string }).id === area.id
        )
        if (idx >= 0) data.areas[idx] = area
      }

      await saveData(data)
    }
  )

  // IPC: saveDraft
  ipcMain.handle('storage:saveDraft', async (_, draft: { id: string }) => {
    const data = await loadData()
    const idx = data.drafts.findIndex(
      (d) => (d as { id: string }).id === draft.id
    )
    if (idx >= 0) {
      data.drafts[idx] = draft
    } else {
      data.drafts.push(draft)
    }
    await saveData(data)
  })

  // IPC: deleteDraft
  ipcMain.handle('storage:deleteDraft', async (_, id: string) => {
    const data = await loadData()
    data.drafts = data.drafts.filter((d) => (d as { id: string }).id !== id)
    await saveData(data)
  })

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
