import { useState, useEffect } from "react";
import type { MapPolygon, PolygonID } from "map-polygon-editor";

interface Props {
  mode: "idle" | "drawing" | "saving";
  polygons: MapPolygon[];
  onSavePolygon: (name: string) => void;
  onCancelSave: () => void;
  onDeletePolygon: (id: PolygonID) => void;
}

export default function PolygonPanel({
  mode,
  polygons,
  onSavePolygon,
  onCancelSave,
  onDeletePolygon,
}: Props) {
  const [name, setName] = useState("");

  // Reset form when entering saving mode
  useEffect(() => {
    if (mode === "saving") {
      setName("");
    }
  }, [mode]);

  const handleSave = () => {
    if (!name.trim()) return;
    onSavePolygon(name.trim());
    setName("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSave();
  };

  return (
    <div className="panel">
      {/* Save form — shown only when in saving mode */}
      {mode === "saving" && (
        <div className="save-form">
          <h3>ポリゴンを保存</h3>

          <label>ポリゴン名</label>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="例：東京都"
          />

          <div className="save-actions">
            <button
              className="save-btn"
              onClick={handleSave}
              disabled={!name.trim()}
            >
              保存
            </button>
            <button className="cancel-btn" onClick={onCancelSave}>
              キャンセル
            </button>
          </div>
        </div>
      )}

      {/* Polygon list — always shown */}
      <div className="area-list">
        <h3>ポリゴン一覧（{polygons.length} 件）</h3>
        {polygons.length === 0 ? (
          <p className="empty">ポリゴンがありません</p>
        ) : (
          <ul>
            {polygons.map((polygon) => (
              <li key={polygon.id}>
                <span className="area-name" title={polygon.display_name}>
                  {polygon.display_name}
                </span>
                <button onClick={() => onDeletePolygon(polygon.id)}>
                  削除
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
