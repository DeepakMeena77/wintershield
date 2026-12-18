import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, MapPin, Snowflake, ThermometerSnowflake } from 'lucide-react';
import { DispatchUnit, Incident, Shelter } from '../types';

interface WinterMapProps {
  shelters: Shelter[];
  units: DispatchUnit[];
  incidents: Incident[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
  isDark?: boolean;
}

const VIEW_W = 680;
const VIEW_H = 380;

function project(lat: number, lng: number): { x: number; y: number } {
  const minLng = 70.0;
  const maxLng = 90.0;
  const minLat = 17.5;
  const maxLat = 32.0;
  const x = ((lng - minLng) / (maxLng - minLng)) * 568 + 56;
  const y = ((maxLat - lat) / (maxLat - minLat)) * 304 + 38;
  return { x, y };
}

type AnchorSide = 'left' | 'right';

function getLabelPlacement(cityKey: string): { side: AnchorSide; dx: number; dy: number } {
  const key = cityKey.toLowerCase();
  if (key.includes('pilibanga')) return { side: 'left', dx: -13, dy: -4 };
  if (key.includes('jaipur')) return { side: 'left', dx: -13, dy: 14 };
  if (key.includes('bhubaneswar')) return { side: 'left', dx: -13, dy: 2 };
  if (key.includes('delhi')) return { side: 'right', dx: 13, dy: -8 };
  if (key.includes('lucknow')) return { side: 'right', dx: 13, dy: -6 };
  return { side: 'right', dx: 13, dy: -5 };
}

const CORRIDOR_PAIRS: Array<[string, string]> = [
  ['pilibanga', 'delhi'],
  ['jaipur', 'delhi'],
  ['delhi', 'lucknow'],
  ['lucknow', 'patna'],
  ['patna', 'bhubaneswar']
];

export const WinterMap: React.FC<WinterMapProps> = ({
  shelters,
  units,
  incidents,
  selectedIncidentId,
  onSelectIncident,
  isDark = false
}) => {
  const [hoveredShelterId, setHoveredShelterId] = useState<string | null>(null);
  const activeIncidents = incidents.filter((i) => i.status !== 'DELIVERED');

  const inspectedShelter = useMemo(() => {
    if (hoveredShelterId) {
      return shelters.find((s) => s.shelterId === hoveredShelterId) ?? shelters[0] ?? null;
    }
    const selInc = incidents.find((i) => i.incidentId === selectedIncidentId);
    if (selInc) {
      return shelters.find((s) => s.shelterId === selInc.shelterId) ?? shelters[0] ?? null;
    }
    return shelters[0] ?? null;
  }, [hoveredShelterId, incidents, selectedIncidentId, shelters]);

  const corridorLines = useMemo(() => {
    return CORRIDOR_PAIRS.map(([aKey, bKey]) => {
      const a = shelters.find((s) => s.cityKey === aKey);
      const b = shelters.find((s) => s.cityKey === bKey);
      if (!a || !b) return null;
      return {
        id: `${aKey}-${bKey}`,
        from: project(a.lat, a.lng),
        to: project(b.lat, b.lng)
      };
    }).filter((x): x is { id: string; from: { x: number; y: number }; to: { x: number; y: number } } => x !== null);
  }, [shelters]);

  const mapBg = isDark ? '#0B0D12' : '#EAF0F8';
  const landFill = isDark ? '#141821' : '#FFFFFF';
  const landStroke = isDark ? '#272D3D' : '#CBD5E1';
  const gridStroke = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.045)';
  const cityFill = isDark ? '#F4F4F5' : '#0F172A';
  const metaFill = isDark ? '#A1A1AA' : '#64748B';
  const tempAccent = isDark ? '#60A5FA' : '#2563EB';
  const denseAccent = isDark ? '#FBBF24' : '#D97706';

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      className="ws-surface overflow-hidden rounded-2xl"
      aria-label="Live Winter Operations Grid"
    >
      {/* Clean Card Header + Compact Inline Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ws-border)] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--ws-text)]">
              Live Winter Operations Grid
            </h2>
            <p className="text-[11px] text-[var(--ws-text-muted)]">
              North &amp; East India cold-wave corridors · live fog visibility telemetry
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[var(--ws-text-secondary)]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-2.5 py-1">
            <span className="h-2 w-2 rounded-full bg-blue-600 dark:bg-blue-400" /> Shelter Node
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-2.5 py-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> Active SOS
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-2.5 py-1">
            <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" /> Relief Unit
          </span>
        </div>
      </div>

      {/* Crisp Cartographic Canvas */}
      <div className="relative" style={{ backgroundColor: mapBg }}>
        <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="h-[300px] w-full select-none sm:h-[330px]">
          <defs>
            <radialGradient id="fogHazardMist" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={isDark ? 'rgba(245, 158, 11, 0.24)' : 'rgba(217, 119, 6, 0.2)'} />
              <stop offset="60%" stopColor={isDark ? 'rgba(59, 130, 246, 0.08)' : 'rgba(37, 99, 235, 0.08)'} />
              <stop offset="100%" stopColor="rgba(37, 99, 235, 0)" />
            </radialGradient>
            <radialGradient id="fogCoolMist" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={isDark ? 'rgba(59, 130, 246, 0.16)' : 'rgba(37, 99, 235, 0.1)'} />
              <stop offset="100%" stopColor="rgba(37, 99, 235, 0)" />
            </radialGradient>
            <filter id="landShadow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow
                dx="0"
                dy="4"
                stdDeviation="6"
                floodColor={isDark ? '#000000' : '#0f172a'}
                floodOpacity={isDark ? '0.45' : '0.07'}
              />
            </filter>
          </defs>

          {/* Subtle coordinate grid */}
          {[76, 152, 228, 304].map((y) => (
            <line key={`hy-${y}`} x1="0" y1={y} x2={VIEW_W} y2={y} stroke={gridStroke} strokeWidth="1" />
          ))}
          {[113, 226, 340, 453, 566].map((x) => (
            <line key={`vx-${x}`} x1={x} y1="0" x2={x} y2={VIEW_H} stroke={gridStroke} strokeWidth="1" />
          ))}

          {/* North & East India Landmass Silhouette */}
          <path
            d="M 195,18 L 285,22 L 325,64 L 405,102 L 485,118 L 570,126 L 626,114 L 618,174 L 578,218 L 540,266 L 494,322 L 424,354 L 330,362 L 245,346 L 166,278 L 112,230 L 96,168 L 140,106 L 164,56 Z"
            fill={landFill}
            stroke={landStroke}
            strokeWidth="1.4"
            filter="url(#landShadow)"
          />

          {/* Cold-wave highway & rail corridor backbone */}
          {corridorLines.map((line) => (
            <line
              key={line.id}
              x1={line.from.x}
              y1={line.from.y}
              x2={line.to.x}
              y2={line.to.y}
              stroke={isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(100, 116, 139, 0.25)'}
              strokeWidth="1.35"
              strokeDasharray="4 4"
            />
          ))}

          {/* Fog visibility envelopes */}
          {shelters.map((s) => {
            const { x, y } = project(s.lat, s.lng);
            const denseFog = s.fogVisibilityM <= 80;
            const fogRadius = denseFog ? 44 : 26;
            return (
              <g key={`fog-${s.shelterId}`}>
                <circle
                  cx={x}
                  cy={y}
                  r={fogRadius}
                  fill={denseFog ? 'url(#fogHazardMist)' : 'url(#fogCoolMist)'}
                  className={denseFog ? 'fog-halo' : undefined}
                />
                {denseFog && (
                  <circle
                    cx={x}
                    cy={y}
                    r={fogRadius - 7}
                    fill="none"
                    stroke={isDark ? 'rgba(251, 191, 36, 0.35)' : 'rgba(217, 119, 6, 0.35)'}
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                )}
              </g>
            );
          })}

          {/* Animated Curved Dispatch Trajectories */}
          {activeIncidents.map((inc) => {
            const unit = units.find((u) => u.unitId === inc.assignedUnitId);
            if (!unit) return null;
            const from = project(unit.lat, unit.lng);
            const to = project(inc.lat, inc.lng);
            const mx = (from.x + to.x) / 2;
            const my = (from.y + to.y) / 2 - 28;
            const arcD = `M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`;
            const selected = inc.incidentId === selectedIncidentId;
            const routeColor = inc.status === 'IN_TRANSIT' ? '#059669' : '#2563EB';

            return (
              <g key={`arc-${inc.incidentId}`}>
                <path
                  d={arcD}
                  fill="none"
                  stroke={routeColor}
                  strokeOpacity={0.2}
                  strokeWidth={selected ? 4.5 : 3}
                />
                <path
                  d={arcD}
                  fill="none"
                  stroke={routeColor}
                  strokeWidth={selected ? 2.4 : 1.75}
                  strokeDasharray="7 7"
                  className="route-flow"
                />
                <circle r={selected ? 4 : 3} fill={routeColor} stroke="#ffffff" strokeWidth="1.5">
                  <animateMotion dur="1.9s" repeatCount="indefinite" path={arcD} />
                </circle>
              </g>
            );
          })}

          {/* Shelters with clean zero-overlap labels */}
          {shelters.map((s) => {
            const { x, y } = project(s.lat, s.lng);
            const placement = getLabelPlacement(s.cityKey);
            const isHovered = hoveredShelterId === s.shelterId;
            const denseFog = s.fogVisibilityM <= 80;
            const textAnchor = placement.side === 'right' ? 'start' : 'end';
            const cityLabel = s.cityDisplay.split(',')[0];

            return (
              <g
                key={s.shelterId}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredShelterId(s.shelterId)}
                onMouseLeave={() => setHoveredShelterId(null)}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={isHovered ? 12 : 8.5}
                  fill={isDark ? 'rgba(59, 130, 246, 0.16)' : 'rgba(37, 99, 235, 0.12)'}
                  stroke={isHovered ? tempAccent : 'transparent'}
                  strokeWidth={1.25}
                />
                <circle
                  cx={x}
                  cy={y}
                  r={5.2}
                  fill={denseFog ? denseAccent : tempAccent}
                  stroke="#FFFFFF"
                  strokeWidth={1.75}
                />
                <text
                  x={x + placement.dx}
                  y={y + placement.dy}
                  textAnchor={textAnchor}
                  fontSize="11"
                  fontFamily="Geist, Inter, sans-serif"
                  fontWeight="600"
                  fill={cityFill}
                >
                  {cityLabel}{' '}
                  <tspan
                    fill={denseFog ? denseAccent : tempAccent}
                    fontFamily="JetBrains Mono, monospace"
                    fontSize="10"
                  >
                    {s.tempC}°C · {s.fogVisibilityM}m
                  </tspan>
                </text>
                <text
                  x={x + placement.dx}
                  y={y + placement.dy + 12.5}
                  textAnchor={textAnchor}
                  fontSize="9.2"
                  fontFamily="JetBrains Mono, monospace"
                  fill={metaFill}
                >
                  {s.availableBlankets} blankets · {s.availableBeds} beds
                </text>
              </g>
            );
          })}

          {/* Fleet Relief Units */}
          {units.map((u) => {
            const { x, y } = project(u.lat, u.lng);
            const color =
              u.status === 'OFFLINE_TIMEOUT'
                ? '#DC2626'
                : u.status === 'IDLE'
                  ? '#10B981'
                  : '#D97706';
            return (
              <g key={u.unitId}>
                <title>
                  {u.callSign} ({u.status})
                </title>
                <rect
                  x={x - 4.5}
                  y={y - 4.5}
                  width={9}
                  height={9}
                  rx={2.5}
                  fill={color}
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                />
              </g>
            );
          })}

          {/* Active SOS Pulsing Beacons */}
          {activeIncidents.map((inc) => {
            const { x, y } = project(inc.lat, inc.lng);
            const selected = inc.incidentId === selectedIncidentId;
            return (
              <g
                key={inc.incidentId}
                className="cursor-pointer"
                onClick={() => onSelectIncident(inc.incidentId)}
              >
                <circle cx={x} cy={y} r={16} fill="rgba(245, 158, 11, 0.28)" className="pulse-ring" />
                <circle
                  cx={x}
                  cy={y}
                  r={selected ? 7.5 : 6}
                  fill="#F59E0B"
                  stroke="#FFFFFF"
                  strokeWidth={selected ? 2.4 : 1.75}
                />
              </g>
            );
          })}
        </svg>

        {/* Bottom Hub Telemetry Strip */}
        {inspectedShelter && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ws-border)] bg-[var(--ws-surface)]/95 px-5 py-2.5 text-xs backdrop-blur">
            <div className="flex items-center gap-2">
              <Snowflake className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span className="font-semibold text-[var(--ws-text)]">{inspectedShelter.name}</span>
              <span className="text-[var(--ws-text-muted)]">({inspectedShelter.cityDisplay})</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
              <span className="inline-flex items-center gap-1 text-[var(--ws-text-secondary)]">
                <ThermometerSnowflake className="h-3.5 w-3.5 text-blue-500" />
                {inspectedShelter.tempC}°C
              </span>
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                <Eye className="h-3.5 w-3.5" />
                {inspectedShelter.fogVisibilityM}m vis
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
      </div>
    </motion.section>
  );
};
