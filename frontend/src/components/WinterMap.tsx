import React from 'react';
import { DispatchUnit, Incident, Shelter } from '../types';

interface WinterMapProps {
  shelters: Shelter[];
  units: DispatchUnit[];
  incidents: Incident[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
}

function project(lat: number, lng: number): { x: number; y: number } {
  // Maps northern/eastern India region cleanly onto 640x360 viewport
  const minLng = 71.5;
  const maxLng = 88.5;
  const minLat = 18.5;
  const maxLat = 31.2;
  const x = ((lng - minLng) / (maxLng - minLng)) * 560 + 40;
  const y = ((maxLat - lat) / (maxLat - minLat)) * 300 + 30;
  return { x, y };
}

export const WinterMap: React.FC<WinterMapProps> = ({
  shelters,
  units,
  incidents,
  selectedIncidentId,
  onSelectIncident
}) => {
  const activeIncidents = incidents.filter((i) => i.status !== 'DELIVERED');

  return (
    <div className="relative rounded-xl border border-slate-800 bg-slate-900/90 p-3 shadow-lg">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
        <span className="font-semibold uppercase tracking-wider text-cyan-300">
          Live Winter Operations Grid (Cold-Wave &amp; Fog Telemetry)
        </span>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" /> Shelter Node
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Active SOS
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Relief Unit
          </span>
        </div>
      </div>

      <svg viewBox="0 0 640 360" className="h-72 w-full rounded-lg bg-slate-950/95">
        <defs>
          <radialGradient id="fogGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(56, 189, 248, 0.25)" />
            <stop offset="100%" stopColor="rgba(56, 189, 248, 0)" />
          </radialGradient>
        </defs>

        {/* Subtle telemetry grid */}
        {[60, 120, 180, 240, 300].map((y) => (
          <line key={`hy-${y}`} x1="0" y1={y} x2="640" y2={y} stroke="#1e293b" strokeWidth="1" />
        ))}
        {[100, 200, 300, 400, 500].map((x) => (
          <line key={`vx-${x}`} x1={x} y1="0" x2={x} y2="360" stroke="#1e293b" strokeWidth="1" />
        ))}

        {/* Dense fog hazard envelopes */}
        {shelters.map((s) => {
          const { x, y } = project(s.lat, s.lng);
          const fogRadius = s.fogVisibilityM <= 80 ? 44 : 26;
          return (
            <circle
              key={`fog-${s.shelterId}`}
              cx={x}
              cy={y}
              r={fogRadius}
              fill="url(#fogGlow)"
              stroke={s.fogVisibilityM <= 80 ? 'rgba(245, 158, 11, 0.35)' : 'none'}
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Active dispatch arcs */}
        {activeIncidents.map((inc) => {
          const unit = units.find((u) => u.unitId === inc.assignedUnitId);
          if (!unit) return null;
          const from = project(unit.lat, unit.lng);
          const to = project(inc.lat, inc.lng);
          const selected = inc.incidentId === selectedIncidentId;
          return (
            <line
              key={`arc-${inc.incidentId}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke={inc.status === 'IN_TRANSIT' ? '#34d399' : '#f59e0b'}
              strokeWidth={selected ? 2.8 : 1.8}
              strokeDasharray="5 4"
            />
          );
        })}

        {/* Shelters */}
        {shelters.map((s) => {
          const { x, y } = project(s.lat, s.lng);
          return (
            <g key={s.shelterId}>
              <circle cx={x} cy={y} r={6} fill="#22d3ee" stroke="#083344" strokeWidth={1.5} />
              <text x={x + 9} y={y - 3} fontSize="10" fill="#e2e8f0" fontWeight="600">
                {s.cityDisplay.split(',')[0]} ({s.tempC}°C · {s.fogVisibilityM}m)
              </text>
              <text x={x + 9} y={y + 9} fontSize="8.5" fill="#94a3b8">
                {s.availableBlankets} blankets · {s.availableBeds} beds
              </text>
            </g>
          );
        })}

        {/* Volunteer / Relief units */}
        {units.map((u) => {
          const { x, y } = project(u.lat, u.lng);
          const color =
            u.status === 'OFFLINE_TIMEOUT'
              ? '#ef4444'
              : u.status === 'IDLE'
                ? '#10b981'
                : '#facc15';
          return (
            <g key={u.unitId}>
              <rect x={x - 4} y={y - 4} width={8} height={8} rx={2} fill={color} stroke="#0f172a" />
            </g>
          );
        })}

        {/* Active SOS Markers */}
        {activeIncidents.map((inc) => {
          const { x, y } = project(inc.lat, inc.lng);
          const selected = inc.incidentId === selectedIncidentId;
          return (
            <g
              key={inc.incidentId}
              className="cursor-pointer"
              onClick={() => onSelectIncident(inc.incidentId)}
            >
              <circle cx={x} cy={y} r={14} fill="rgba(245, 158, 11, 0.25)" className="pulse-ring" />
              <circle
                cx={x}
                cy={y}
                r={7}
                fill="#f59e0b"
                stroke={selected ? '#ffffff' : '#451a03'}
                strokeWidth={selected ? 2.5 : 1.5}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
