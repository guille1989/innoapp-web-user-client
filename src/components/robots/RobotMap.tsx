import L from "leaflet";
import { useEffect, useRef } from "react";
import type { Robot, RobotStatus } from "../../types";
import { measureMapInsets } from "../../lib/mapFit";
import { addBasemap, MAP_MAX_ZOOM } from "./basemap";

const STATUS_LABEL: Record<RobotStatus, string> = { online: "online", warn: "reintentando", offline: "offline" };
const STATUS_BG: Record<RobotStatus, string> = {
  online: "var(--teal-dim)",
  warn: "rgba(var(--amber-rgb),.12)",
  offline: "rgba(140,147,163,.15)",
};
const STATUS_FG: Record<RobotStatus, string> = {
  online: "var(--teal)",
  warn: "var(--amber)",
  offline: "var(--muted)",
};

interface RobotMapProps {
  active: boolean;
  robots: Robot[];
  /** Cambia al plegar, desplegar o ampliar el panel que flota sobre el mapa. */
  panelLayout: string;
}

function markerIcon(status: RobotStatus) {
  return L.divIcon({
    className: "",
    html: `<div class="marker-dot ${status}"></div>`,
    iconSize: [15, 15],
    iconAnchor: [7, 7],
  });
}

function popupContent(robot: Robot) {
  const popup = document.createElement("div");
  const title = document.createElement("div");
  title.className = "map-popup-title";
  title.textContent = robot.name;
  const meta = document.createElement("div");
  meta.className = "map-popup-meta";
  meta.textContent = `${robot.store} · ${robot.city}`;
  const badge = document.createElement("span");
  badge.className = "map-popup-badge";
  badge.style.background = STATUS_BG[robot.status];
  badge.style.color = STATUS_FG[robot.status];
  badge.textContent = `${STATUS_LABEL[robot.status]} · ${robot.meta}`;
  popup.append(title, meta, badge);
  return popup;
}

export function RobotMap({ active, robots, panelLayout }: RobotMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  // Qué conjunto de agentes ubicados ya encuadramos — para recentrar solo
  // cuando cambia (un agente estrena ubicación), no en cada refresco de estado.
  const fittedKeyRef = useRef<string>("");
  const fittedLayoutRef = useRef<string>("");
  // Si la persona ya movió el mapa, el encuadre es suyo.
  const userMovedRef = useRef(false);

  useEffect(() => {
    if (!active || !containerRef.current) return;

    let map = mapRef.current;
    if (!map) {
      // Sin agentes ubicados todavía: mapa-mundi neutro (no un país concreto).
      map = L.map(containerRef.current, { zoomControl: false, attributionControl: true, maxZoom: MAP_MAX_ZOOM }).setView([15, 0], 2);
      addBasemap(map);
      mapRef.current = map;
    }

    const visibleIds = new Set<string>();
    for (const robot of robots) {
      if (robot.lat === undefined || robot.lng === undefined) continue;
      visibleIds.add(robot.id);
      const marker = markersRef.current.get(robot.id);
      if (marker) {
        marker.setLatLng([robot.lat, robot.lng]);
        marker.setIcon(markerIcon(robot.status));
        marker.setPopupContent(popupContent(robot));
      } else {
        markersRef.current.set(
          robot.id,
          L.marker([robot.lat, robot.lng], { icon: markerIcon(robot.status) }).addTo(map).bindPopup(popupContent(robot)),
        );
      }
    }

    for (const [id, marker] of markersRef.current) {
      if (!visibleIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    // Recentrar sobre los agentes ubicados. Solo cuando cambia el conjunto
    // (uno estrena/pierde ubicación), no en cada refresco — así no le
    // arrebatamos el encuadre al usuario mientras mira el mapa.
    const located = robots.filter((r): r is Robot & { lat: number; lng: number } => r.lat !== undefined && r.lng !== undefined);
    const fitKey = located.map((r) => r.id).sort().join(",");
    const newAgents = fitKey !== fittedKeyRef.current;
    const newLayout = panelLayout !== fittedLayoutRef.current;
    fittedLayoutRef.current = panelLayout;
    if (newAgents || (newLayout && !userMovedRef.current)) {
      fittedKeyRef.current = fitKey;
      if (located.length > 0 && containerRef.current.parentElement) {
        userMovedRef.current = false;
        map.invalidateSize();
        const { topLeft, bottomRight } = measureMapInsets(containerRef.current.parentElement);
        map.fitBounds(L.latLngBounds(located.map((r) => [r.lat, r.lng] as [number, number])), {
          paddingTopLeft: topLeft,
          paddingBottomRight: bottomRight,
          maxZoom: located.length === 1 ? 13 : 14,
          animate: false,
        });
      }
    }

    const timer = window.setTimeout(() => map.invalidateSize(), 60);
    return () => window.clearTimeout(timer);
  }, [active, robots, panelLayout]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const markMoved = () => { userMovedRef.current = true; };
    const events = ["pointerdown", "wheel", "keydown"] as const;
    events.forEach((name) => container.addEventListener(name, markMoved, { capture: true, passive: true }));
    return () => events.forEach((name) => container.removeEventListener(name, markMoved, { capture: true }));
  }, []);

  useEffect(() => {
    const markers = markersRef.current;
    return () => {
      markers.clear();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  return <div className="robot-map" ref={containerRef} />;
}
