import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { motion } from 'framer-motion';
import { Crosshair, Eye, MapPin, RefreshCw, Snowflake, ThermometerSnowflake } from 'lucide-react';
import { DispatchUnit, Incident, Shelter } from '../types';

interface LeafletOperationsMapProps {
  shelters: Shelter[];
  units: DispatchUnit[];
  incidents: Incident[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
  onSyncWeather: () => Promise<void>;
  syncingWeather: boolean;
  isDark: boolean;
}

const INDIA_CENTER: [number, number] = [25.6, 80.2];
const INDIA_ZOOM = 5;

export const LeafletOperationsMap: React.FC<LeafletOperationsMapProps> = ({
  shelters,
  units,
  incidents,
  selectedIncidentId,
  onSelectIncident,
  onSyncWeather,
  syncingWeather,
  isDark
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayersRef = useRef<L.TileLayer[]>([]);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const lastFlyIncidentRef = useRef<string | null>(null);
  const [focusedShelterId, setFocusedShelterId] = useState<string | null>(null);

  const activeIncidents = useMemo(
    () => incidents.filter((i) => i.status !== 'DELIVERED'),
    [incidents]
  );

  const inspectedShelter = useMemo(() => {
    if (focusedShelterId) {
      return shelters.find((s) => s.shelterId === focusedShelterId) ?? shelters[0] ?? null;
    }
    const sel = incidents.find((i) => i.incidentId === selectedIncidentId);
    if (sel) {
      return shelters.find((s) => s.shelterId === sel.shelterId) ?? shelters[0] ?? null;
    }
    return shelters[0] ?? null;
  }, [focusedShelterId, incidents, selectedIncidentId, shelters]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: INDIA_CENTER,
      zoom: INDIA_ZOOM,
      zoomControl: true,
      scrollWheelZoom: false
    });
    const layers = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = layers;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayersRef.current = [];
      layerGroupRef.current = null;
    };
  }, []);

  // Swap Esri Gray Canvas Light / Dark tiles cleanly (no API key or watermark)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const tl of tileLayersRef.current) {
      map.removeLayer(tl);
    }
    const baseUrl = isDark
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
      : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}';
    const refUrl = isDark
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'
      : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}';

    const baseLayer = L.tileLayer(baseUrl, {
      maxZoom: 16,
      attribution: '&copy; Esri, HERE, Garmin, OpenStreetMap'
    }).addTo(map);
    const refLayer = L.tileLayer(refUrl, {
      maxZoom: 16,
      opacity: 0.72
    }).addTo(map);

    tileLayersRef.current = [baseLayer, refLayer];
  }, [isDark]);

  // Smooth camera glide when a new incident is selected/dispatched
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedIncidentId) return;
    if (lastFlyIncidentRef.current === selectedIncidentId) return;
    const target = incidents.find((i) => i.incidentId === selectedIncidentId);
    if (!target) return;
    lastFlyIncidentRef.current = selectedIncidentId;
    map.flyTo([target.lat, target.lng], 8, { duration: 1.1 });
  }, [incidents, selectedIncidentId]);

  // Render shelters, fog zones, fleet units, dispatch routes, and SOS markers
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 1. Dense fog envelopes
    for (const s of shelters) {
      const dense = s.fogVisibilityM <= 80;
      L.circle([s.lat, s.lng], {
        radius: dense ? 65000 : 32000,
        color: dense ? '#d97706' : '#2563eb',
        weight: dense ? 1.5 : 1,
        dashArray: dense ? '4 4' : undefined,
        fillColor: dense ? '#f59e0b' : '#3b82f6',
        fillOpacity: dense ? 0.14 : 0.07
      }).addTo(group);
    }

    // 2. Dispatch route arcs between assigned unit and SOS
    for (const inc of activeIncidents) {
      const unit = units.find((u) => u.unitId === inc.assignedUnitId);
      if (!unit) continue;
      const color = inc.status === 'IN_TRANSIT' ? '#059669' : '#2563eb';
      L.polyline(
        [
          [unit.lat, unit.lng],
          [inc.lat, inc.lng]
        ],
        {
          color,
          weight: inc.incidentId === selectedIncidentId ? 3.5 : 2.2,
          dashArray: '8 6',
          opacity: 0.9
        }
      ).addTo(group);
    }

    // 3. Shelter telemetry markers with directional anchor offsets to prevent overlap
    const alignLeftKeys = new Set(['pilibanga', 'jaipur', 'bhubaneswar']);
    for (const s of shelters) {
      const cityShort = s.cityDisplay.split(',')[0];
      const dense = s.fogVisibilityM <= 80;
      const badgeColor = dense ? '#d97706' : '#2563eb';
      const alignLeft = alignLeftKeys.has(s.cityKey);
      const pillTransform = alignLeft
        ? 'translate(calc(-100% - 8px), -50%)'
        : 'translate(8px, -50%)';
      const icon = L.divIcon({
        className: 'ws-leaflet-shelter',
        iconSize: [0, 0],
        html: `
          <div style="position:relative;pointer-events:auto;">
            <span style="position:absolute;left:0;top:0;transform:translate(-50%,-50%);width:10px;height:10px;border-radius:9999px;background:${badgeColor};border:2px solid #ffffff;box-shadow:0 1px 4px rgba(15,23,42,0.35);"></span>
            <div style="position:absolute;left:0;top:0;transform:${pillTransform};display:inline-flex;align-items:center;gap:5px;white-space:nowrap;padding:2.5px 7px;border-radius:9999px;font-size:10.5px;font-weight:600;border:1px solid ${
              isDark ? 'rgba(255,255,255,0.16)' : '#cbd5e1'
            };background:${isDark ? '#18181b' : '#ffffff'};color:${
              isDark ? '#fafafa' : '#0f172a'
            };box-shadow:0 3px 10px rgba(15,23,42,0.14);">
              <span>${cityShort}</span>
              <span style="font-family:JetBrains Mono,monospace;font-size:9.5px;color:${badgeColor};">${s.tempC}°C · ${s.fogVisibilityM}m</span>
            </div>
          </div>
        `
      });
      const marker = L.marker([s.lat, s.lng], { icon }).addTo(group);
      marker.on('click', () => setFocusedShelterId(s.shelterId));
      marker.on('mouseover', () => setFocusedShelterId(s.shelterId));
    }

    // 4. Fleet relief units
    for (const u of units) {
      const fill =
        u.status === 'OFFLINE_TIMEOUT'
          ? '#dc2626'
          : u.status === 'IDLE'
            ? '#10b981'
            : '#f59e0b';
      const unitIcon = L.divIcon({
        className: 'ws-leaflet-unit',
        iconSize: [14, 14],
        iconAnchor: [7, 7],
        html: `<div title="${u.callSign} (${u.status})" style="width:12px;height:12px;border-radius:4px;background:${fill};border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.28);"></div>`
      });
      L.marker([u.lat, u.lng], { icon: unitIcon })
        .bindTooltip(`${u.callSign} · ${u.status}`, { direction: 'top' })
        .addTo(group);
    }

    // 5. Active SOS pulsing beacon markers
    for (const inc of activeIncidents) {
      const sosIcon = L.divIcon({
        className: 'ws-leaflet-sos',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html: `
          <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;cursor:pointer;">
            <span class="sos-beacon-ring" style="position:absolute;width:22px;height:22px;border-radius:9999px;background:rgba(245,158,11,0.45);"></span>
            <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#f59e0b;border:2.5px solid #ffffff;box-shadow:0 2px 8px rgba(217,119,6,0.6);"></span>
          </div>
        `
      });
      const m = L.marker([inc.lat, inc.lng], { icon: sosIcon }).addTo(group);
      m.on('click', () => onSelectIncident(inc.incidentId));
    }
  }, [activeIncidents, isDark, onSelectIncident, selectedIncidentId, shelters, units]);

  function handleResetView() {
    lastFlyIncidentRef.current = null;
    mapRef.current?.flyTo(INDIA_CENTER, INDIA_ZOOM, { duration: 0.9 });
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
      className="ws-surface overflow-hidden rounded-2xl"
      aria-label="Live Winter Operations Grid"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ws-border)] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--ws-text)]">
              Live Winter Operations Grid
            </h2>
            <p className="text-[11px] text-[var(--ws-text-muted)]">
              Interactive India Cartography · Auto-pan dispatch camera
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => void onSyncWeather()}
            disabled={syncingWeather}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-2.5 py-1 text-[var(--ws-text)] transition hover:border-blue-400 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 text-blue-600 dark:text-blue-400 ${syncingWeather ? 'animate-spin' : ''}`} />
            {syncingWeather ? 'Syncing...' : 'Sync Open-Meteo'}
          </button>
          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-2.5 py-1 text-[var(--ws-text-secondary)] transition hover:text-[var(--ws-text)]"
          >
            <Crosshair className="h-3 w-3" /> All Hubs
          </button>
        </div>
      </div>

      {/* Real Leaflet Interactive Map Container */}
      <div className="relative h-[320px] w-full sm:h-[360px]">
        <div ref={containerRef} className="h-full w-full" />

        {/* Legend Overlay */}
        <div className="pointer-events-none absolute right-3 top-3 z-[400] flex flex-wrap gap-1.5 text-[10px] font-medium">
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)]/90 px-2 py-0.5 text-[var(--ws-text-secondary)] shadow-sm backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-blue-600" /> Shelter Node
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)]/90 px-2 py-0.5 text-[var(--ws-text-secondary)] shadow-sm backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> Active SOS
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)]/90 px-2 py-0.5 text-[var(--ws-text-secondary)] shadow-sm backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Relief Unit
          </span>
        </div>
      </div>

      {/* Bottom Hub Telemetry Strip */}
      {inspectedShelter && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 py-2.5 text-xs sm:px-5">
          <div className="flex items-center gap-2">
            <Snowflake className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span className="font-semibold text-[var(--ws-text)]">{inspectedShelter.name}</span>
            <span className="rounded bg-[var(--ws-surface-muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ws-text-muted)]">
              {inspectedShelter.weatherSource === 'open-meteo-live' ? 'Open-Meteo Live' : 'Cold-Wave Drill'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3.5 font-mono text-[11px]">
            <span className="inline-flex items-center gap-1 text-[var(--ws-text-secondary)]">
              <ThermometerSnowflake className="h-3.5 w-3.5 text-blue-500" />
              {inspectedShelter.tempC}°C
            </span>
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
              <Eye className="h-3.5 w-3.5" />
              {inspectedShelter.fogVisibilityM}m
            </span>
            <span className="font-medium text-blue-600 dark:text-blue-400">
              {inspectedShelter.availableBlankets} blankets
            </span>
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              {inspectedShelter.availableBeds} beds
            </span>
          </div>
        </div>
      )}
    </motion.section>
  );
};
