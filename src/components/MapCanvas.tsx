import { useEffect, useRef } from "react";
import L from "leaflet";
import type { MapPolygon, DraftShape } from "map-polygon-editor";

// Leaflet default icon fix for Vite
// eslint-disable-next-line @typescript-eslint/no-explicit-any
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  iconRetinaUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

interface Props {
  polygons: MapPolygon[];
  draft: DraftShape | null;
  mode: "idle" | "drawing" | "saving";
  onMapClick: (lat: number, lng: number) => void;
}

export default function MapCanvas({ polygons, draft, mode, onMapClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polygonGroupRef = useRef<L.LayerGroup | null>(null);
  const draftGroupRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      doubleClickZoom: false,
    }).setView([35.68, 139.69], 9);

    // Tile layers
    const gsiLayer = L.tileLayer("tile://gsi/{z}/{x}/{y}.png", {
      attribution:
        '<a href="https://maps.gsi.go.jp/development/ichiran.html">国土地理院</a>',
      maxZoom: 18,
    });

    const osmLayer = L.tileLayer("tile://osm/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    });

    // GSI as default
    gsiLayer.addTo(map);

    // Layer switcher control
    L.control
      .layers(
        {
          "地理院地図": gsiLayer,
          OpenStreetMap: osmLayer,
        },
        {},
        { position: "topright" },
      )
      .addTo(map);

    const polygonGroup = L.layerGroup().addTo(map);
    const draftGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    polygonGroupRef.current = polygonGroup;
    draftGroupRef.current = draftGroup;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Map click handler
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handler = (e: L.LeafletMouseEvent) => {
      if (mode === "drawing") {
        onMapClick(e.latlng.lat, e.latlng.lng);
      }
    };
    map.on("click", handler);
    return () => {
      map.off("click", handler);
    };
  }, [mode, onMapClick]);

  // Cursor style
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const container = map.getContainer();
    container.style.cursor = mode === "drawing" ? "crosshair" : "";
  }, [mode]);

  // Render saved polygons
  useEffect(() => {
    const group = polygonGroupRef.current;
    if (!group) return;
    group.clearLayers();

    for (const polygon of polygons) {
      const geom = polygon.geometry;
      const color = "#3498db";

      if (geom.type === "Polygon") {
        const ring = geom.coordinates[0]!;
        const latlngs = ring.map((c) => [c[1]!, c[0]!] as [number, number]);
        L.polygon(latlngs, { color, fillOpacity: 0.25, weight: 2 })
          .bindTooltip(polygon.display_name)
          .addTo(group);
      }
    }
  }, [polygons]);

  // Render draft (in-progress drawing)
  useEffect(() => {
    const group = draftGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (!draft || draft.points.length === 0) return;

    const latlngs = draft.points.map((p) => [p.lat, p.lng] as [number, number]);

    if (draft.isClosed) {
      L.polygon(latlngs, {
        color: "#f39c12",
        fillOpacity: 0.3,
        weight: 2,
        dashArray: "6 4",
      }).addTo(group);
    } else {
      L.polyline(latlngs, {
        color: "#f39c12",
        weight: 2,
        dashArray: "6 4",
      }).addTo(group);
    }

    // Vertex markers
    draft.points.forEach((p, i) => {
      const isFirst = i === 0;
      L.circleMarker([p.lat, p.lng], {
        radius: isFirst ? 8 : 5,
        color: "#f39c12",
        fillColor: isFirst ? "#f39c12" : "white",
        fillOpacity: 1,
        weight: 2,
      }).addTo(group);
    });
  }, [draft]);

  return <div ref={containerRef} className="map-container" />;
}
