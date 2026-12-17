import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Compass, Eye, Snowflake, ThermometerSnowflake } from 'lucide-react';
import { DispatchUnit, Incident, Shelter } from '../types';

interface WinterMapProps {
  shelters: Shelter[];
  units: DispatchUnit[];
  incidents: Incident[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
}

const VIEW_W = 680;
const VIEW_H = 390;

function project(lat: number, lng: number): { x: number; y: number } {
  const minLng = 70.0;
  const maxLng = 90.0;
  const minLat = 17.5;
  const maxLat = 32.0;
  const x = ((lng - minLng) / (maxLng - minLng)) * 568 + 56;
  const y = ((maxLat - lat) / (maxLat - minLat)) * 314 + 38;
  return { x, y };
}

type AnchorSide = 'left' | 'right' | 'bottom-left';

function getLabelPlacement(cityKey: string): { side: AnchorSide; dx: number; dy: number } {
  const key = cityKey.toLowerCase();
  if (key.includes('pilibanga')) return { side: 'left', dx: -12, dy: -6 };
  if (key.includes('jaipur')) return { side: 'bottom-left', dx: -12, dy: 16 };
  if (key.includes('bhubaneswar')) return { side: 'left', dx: -12, dy: 2 };
  if (key.includes('delhi')) return { side: 'right', dx: 12, dy: -10 };
  if (key.includes('lucknow')) return { side: 'right', dx: 12, dy: -8 };
  return { side: 'right', dx: 12, dy: -6 };
}

// Stylized North & East India winter operations contour mapped into 680x390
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
  onSelectIncident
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

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="ws-card overflow-hidden rounded-2xl p-4"
      aria-label="Live Winter Operations Grid"
    >
      {/* Header + Legend */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-400/30">
            <Compass className="h-3.5 w-3.5" />
          </span>
          <div>
            <h2 className="font-display text-xs font-semibold uppercase tracking-widest text-cyan-300">
              Live Winter Operations Grid (Cold-Wave &amp; Fog Telemetry)
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-300">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2 py-0.5 ring-1 ring-slate-700/70">
            <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" /> Shelter Node
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2 py-0.5 ring-1 ring-slate-700/70">
            <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" /> Active SOS
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2 py-0.5 ring-1 ring-slate-700/70">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" /> Relief Unit
          </span>
        </div>
      </div>

      {/* Interactive SVG Radar Map */}
      <div className="relative overflow-hidden rounded-xl border border-slate-800/80 bg-[#030711]">
        <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="h-[310px] w-full select-none sm:h-[340px]">
          <defs>
            <radialGradient id="fogDangerGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(245, 158, 11, 0.28)" />
              <stop offset="55%" stopColor="rgba(56, 189, 248, 0.14)" />
              <stop offset="100%" stopColor="rgba(14, 165, 233, 0)" />
            </radialGradient>
            <radialGradient id="fogMildGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(34, 211, 238, 0.22)" />
              <stop offset="100%" stopColor="rgba(34, 211, 238, 0)" />
            </radialGradient>
            <linearGradient id="indiaLand" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="rgba(15, 28, 52, 0.72)" />
              <stop offset="100%" stopColor="rgba(8, 16, 33, 0.55)" />
            </linearGradient>
            <linearGradient id="radarCone" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(34, 211, 238, 0.16)" />
              <stop offset="100%" stopColor="rgba(34, 211, 238, 0)" />
            </linearGradient>
            <filter id="glowSoft" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle graticule */}
          {[78, 156, 234, 312].map((y) => (
            <line key={`hy-${y}`} x1="0" y1={y} x2={VIEW_W} y2={y} stroke="rgba(148,163,184,0.06)" strokeWidth="1" />
          ))}
          {[113, 226, 340, 453, 566].map((x) => (
            <line key={`vx-${x}`} x1={x} y1="0" x2={x} y2={VIEW_H} stroke="rgba(148,163,184,0.06)" strokeWidth="1" />
          ))}

          {/* Stylized North & East India Landmass Contour */}
          <path
            d="M 195,18 L 285,22 L 325,65 L 405,105 L 485,122 L 570,130 L 628,118 L 620,178 L 580,222 L 542,272 L 496,332 L 425,365 L 330,374 L 245,356 L 165,285 L 110,235 L 94,172 L 138,108 L 162,56 Z"
            fill="url(#indiaLand)"
            stroke="rgba(56, 189, 248, 0.16)"
            strokeWidth="1.25"
          />

          {/* Radar sweep centered near Lucknow/Delhi ops theater */}
          <g className="radar-sweep" opacity="0.65">
            <path d="M 340,185 L 340,15 A 170,170 0 0,1 485,95 Z" fill="url(#radarCone)" />
            <line x1="340" y1="185" x2="340" y2="15" stroke="rgba(34, 211, 238, 0.18)" strokeWidth="1" />
          </g>

          {/* Cold-wave highway & rail corridor backbone */}
          {corridorLines.map((line) => (
            <line
              key={line.id}
              x1={line.from.x}
              y1={line.from.y}
              x2={line.to.x}
              y2={line.to.y}
              stroke="rgba(56, 189, 248, 0.15)"
              strokeWidth="1.2"
              strokeDasharray="3 5"
            />
          ))}

          {/* Dense fog volumetric hazard halos */}
          {shelters.map((s) => {
            const { x, y } = project(s.lat, s.lng);
            const denseFog = s.fogVisibilityM <= 80;
            const fogRadius = denseFog ? 46 : 26;
            return (
              <g key={`fog-${s.shelterId}`}>
                <circle
                  cx={x}
                  cy={y}
                  r={fogRadius}
                  fill={denseFog ? 'url(#fogDangerGlow)' : 'url(#fogMildGlow)'}
                  className={denseFog ? 'fog-halo' : undefined}
                />
                {denseFog && (
                  <circle
                    cx={x}
                    cy={y}
                    r={fogRadius - 6}
                    fill="none"
                    stroke="rgba(251, 191, 36, 0.35)"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                  />
                )}
              </g>
            );
          })}

          {/* Curved Dispatch Arcs with animated flow & traveling beacon */}
          {activeIncidents.map((inc) => {
            const unit = units.find((u) => u.unitId === inc.assignedUnitId);
            if (!unit) return null;
            const from = project(unit.lat, unit.lng);
            const to = project(inc.lat, inc.lng);
            const mx = (from.x + to.x) / 2;
            const my = (from.y + to.y) / 2 - 26;
            const arcD = `M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`;
            const selected = inc.incidentId === selectedIncidentId;
            const routeColor = inc.status === 'IN_TRANSIT' ? '#34d399' : '#f59e0b';

            return (
              <g key={`arc-${inc.incidentId}`}>
                <path
                  d={arcD}
                  fill="none"
                  stroke={routeColor}
                  strokeOpacity={0.22}
                  strokeWidth={selected ? 4 : 2.5}
                />
                <path
                  d={arcD}
                  fill="none"
                  stroke={routeColor}
                  strokeWidth={selected ? 2.4 : 1.6}
                  strokeDasharray="7 7"
                  className="route-flow"
                  filter="url(#glowSoft)"
                />
                <circle r={selected ? 3.5 : 2.5} fill="#ffffff" filter="url(#glowSoft)">
                  <animateMotion dur="2s" repeatCount="indefinite" path={arcD} />
                </circle>
              </g>
            );
          })}

          {/* Shelters with collision-free label placements */}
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
                  r={isHovered ? 11 : 8}
                  fill="rgba(34, 211, 238, 0.16)"
                  stroke={isHovered ? '#67e8f9' : 'rgba(34, 211, 238, 0.4)'}
                  strokeWidth={1}
                />
                <circle
                  cx={x}
                  cy={y}
                  r={5}
                  fill={denseFog ? '#fbbf24' : '#22d3ee'}
                  stroke="#04101d"
                  strokeWidth={1.5}
                />
                <text
                  x={x + placement.dx}
                  y={y + placement.dy}
                  textAnchor={textAnchor}
                  fontSize="10.5"
                  fontFamily="Space Grotesk, sans-serif"
                  fontWeight="600"
                  fill="#f1f5f9"
                >
                  {cityLabel}{' '}
                  <tspan fill={denseFog ? '#fcd34d' : '#67e8f9'} fontFamily="JetBrains Mono, monospace" fontSize="9.5">
                    {s.tempC}°C · {s.fogVisibilityM}m
                  </tspan>
                </text>
                <text
                  x={x + placement.dx}
                  y={y + placement.dy + 11.5}
                  textAnchor={textAnchor}
                  fontSize="8.8"
                  fontFamily="JetBrains Mono, monospace"
                  fill="#94a3b8"
                >
                  {s.availableBlankets} blk · {s.availableBeds} beds
                </text>
              </g>
            );
          })}

          {/* Relief Fleet Units */}
          {units.map((u) => {
            const { x, y } = project(u.lat, u.lng);
            const color =
              u.status === 'OFFLINE_TIMEOUT'
                ? '#fb7185'
                : u.status === 'IDLE'
                  ? '#34d399'
                  : '#fbbf24';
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
                  stroke="#020617"
                  strokeWidth={1.25}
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
                <circle cx={x} cy={y} r={16} fill="rgba(245, 158, 11, 0.25)" className="pulse-ring" />
                <circle
                  cx={x}
                  cy={y}
                  r={selected ? 7.5 : 6}
                  fill="#f59e0b"
                  stroke={selected ? '#ffffff' : '#451a03'}
                  strokeWidth={selected ? 2.2 : 1.5}
                  filter="url(#glowSoft)"
                />
              </g>
            );
          })}
        </svg>

        {/* Bottom HUD Hub Telemetry Bar */}
        {inspectedShelter && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-slate-950/85 px-3.5 py-2 text-[11px]">
            <div className="flex items-center gap-2">
              <Snowflake className="h-3.5 w-3.5 text-cyan-400" />
              <span className="font-semibold text-slate-100">{inspectedShelter.name}</span>
              <span className="text-slate-400">({inspectedShelter.cityDisplay})</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono text-slate-300">
              <span className="inline-flex items-center gap-1">
                <ThermometerSnowflake className="h-3.5 w-3.5 text-sky-400" />
                {inspectedShelter.tempC}°C
              </span>
              <span className="inline-flex items-center gap-1">
                <Eye className="h-3.5 w-3.5 text-amber-400" />
                {inspectedShelter.fogVisibilityM}m vis
              </span>
              <span className="text-cyan-300">{inspectedShelter.availableBlankets} blankets</span>
              <span className="text-emerald-300">{inspectedShelter.availableBeds} beds</span>
            </div>
          </div>
        )}
      </div>
    </motion.section>
  );
};
