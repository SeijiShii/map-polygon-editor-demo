import { useState, useEffect } from 'react'
import type { Area, AreaLevel, AreaID } from 'map-polygon-editor'
import { makeAreaID } from 'map-polygon-editor'

const LEVEL_BADGE_CLASS: Record<string, string> = {
  country: 'level-country',
  prefecture: 'level-prefecture',
  city: 'level-city'
}

interface Props {
  mode: 'idle' | 'drawing' | 'saving'
  areas: Area[]
  areaLevels: AreaLevel[]
  onSaveArea: (name: string, levelKey: string, parentId?: AreaID) => void
  onCancelSave: () => void
  onDeleteArea: (id: AreaID) => void
}

export default function AreaPanel({
  mode,
  areas,
  areaLevels,
  onSaveArea,
  onCancelSave,
  onDeleteArea
}: Props) {
  const defaultLevel = areaLevels[0]?.key ?? ''
  const [name, setName] = useState('')
  const [levelKey, setLevelKey] = useState(defaultLevel)
  const [parentId, setParentId] = useState('')

  // Reset form when entering saving mode
  useEffect(() => {
    if (mode === 'saving') {
      setName('')
      setLevelKey(areaLevels[1]?.key ?? areaLevels[0]?.key ?? '')
      setParentId('')
    }
  }, [mode, areaLevels])

  // Derive available parents for the selected level
  const selectedLevel = areaLevels.find((l) => l.key === levelKey)
  const parentLevelKey = selectedLevel?.parent_level_key ?? null
  const availableParents = parentLevelKey ? areas.filter((a) => a.level_key === parentLevelKey) : []

  const handleSave = () => {
    if (!name.trim()) return
    const pid = parentId ? makeAreaID(parentId) : undefined
    onSaveArea(name.trim(), levelKey, pid)
    setName('')
    setParentId('')
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSave()
  }

  return (
    <div className="panel">
      {/* Save form — shown only when in saving mode */}
      {mode === 'saving' && (
        <div className="save-form">
          <h3>エリアを保存</h3>

          <label>エリア名</label>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="例：東京都"
          />

          <label>レベル</label>
          <select value={levelKey} onChange={(e) => setLevelKey(e.target.value)}>
            {areaLevels.map((l) => (
              <option key={l.key} value={l.key}>
                {l.name}
              </option>
            ))}
          </select>

          {availableParents.length > 0 && (
            <>
              <label>親エリア（{areaLevels.find((l) => l.key === parentLevelKey)?.name}）</label>
              <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
                <option value="">なし</option>
                {availableParents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.display_name}
                  </option>
                ))}
              </select>
            </>
          )}

          <div className="save-actions">
            <button className="save-btn" onClick={handleSave} disabled={!name.trim()}>
              保存
            </button>
            <button className="cancel-btn" onClick={onCancelSave}>
              キャンセル
            </button>
          </div>
        </div>
      )}

      {/* Area list — always shown */}
      <div className="area-list">
        <h3>エリア一覧（{areas.length} 件）</h3>
        {areas.length === 0 ? (
          <p className="empty">エリアがありません</p>
        ) : (
          <ul>
            {areas.map((area) => {
              const badgeClass = LEVEL_BADGE_CLASS[area.level_key] ?? 'level-unknown'
              const levelName =
                areaLevels.find((l) => l.key === area.level_key)?.name ?? area.level_key
              return (
                <li key={area.id}>
                  <span className={`level-badge ${badgeClass}`}>{levelName}</span>
                  <span className="area-name" title={area.display_name}>
                    {area.display_name}
                  </span>
                  <button onClick={() => onDeleteArea(area.id)}>削除</button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
