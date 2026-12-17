import { FormEvent, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  Activity,
  CheckCircle2,
  CloudSnow,
  Cpu,
  Database,
  Eye,
  Lock,
  Package,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
  Truck,
  Zap
} from 'lucide-react';
import { WinterMap } from './components/WinterMap';
import { DispatchUnit, Incident, RaceConditionResult, Shelter, TelemetryEvent } from './types';

const SAMPLE_SOS = [
  {
    label: 'Pilibanga Dense Fog (Hinglish)',
    text: 'Pilibanga railway station ke bahar 8 log thand me hain, 6 kambal chahiye, dense fog'
  },
  {
    label: 'Bhubaneswar ISBT Medical',
    text: 'Bhubaneswar ISBT 12 stranded passengers need 10 blankets and urgent medical aid'
  },
  {
    label: 'Delhi Kashmere Gate Cold-Wave',
    text: 'New Delhi Kashmere Gate 10 elderly workers shivering, need 10 blankets and warm shelter'
  }
];

const STREAM_FILTERS = ['ALL', 'StrandsAgent', 'DynamoDB', 'StepFunctions', 'EventBridge', 'SNS', 'S3'] as const;

function badgeClass(status: string): string {
  switch (status) {
    case 'DELIVERED':
    case 'SUCCEEDED':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    case 'IN_TRANSIT':
      return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35';
    case 'DISPATCHED':
    case 'WAITING':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    case 'REROUTED':
      return 'bg-orange-500/15 text-orange-300 border-orange-500/35';
    default:
      return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
  }
}

function serviceAccent(service: string): string {
  switch (service) {
    case 'StrandsAgent':
      return 'border-l-violet-400 text-violet-300';
    case 'DynamoDB':
      return 'border-l-amber-400 text-amber-300';
    case 'StepFunctions':
      return 'border-l-cyan-400 text-cyan-300';
    case 'EventBridge':
      return 'border-l-orange-400 text-orange-300';
    case 'SNS':
      return 'border-l-rose-400 text-rose-300';
    case 'S3':
      return 'border-l-emerald-400 text-emerald-300';
    default:
      return 'border-l-sky-400 text-sky-300';
  }
}

const PIPELINE_STAGES = [
  { key: 'ValidateAndTriageSOS', label: 'Strands Triage' },
  { key: 'ReserveShelterInventoryAtomic', label: 'DynamoDB Lock' },
  { key: 'AssignClosestAvailableUnit', label: 'Assign Unit' },
  { key: 'WaitForUnitAcknowledgementSLA', label: 'SLA / Proof' }
] as const;

export default function App() {
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [units, setUnits] = useState<DispatchUnit[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryEvent[]>([]);
  const [sosInput, setSosInput] = useState(SAMPLE_SOS[0].text);
  const [slaDemoSeconds, setSlaDemoSeconds] = useState(12);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [raceResult, setRaceResult] = useState<RaceConditionResult | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [streamFilter, setStreamFilter] = useState<(typeof STREAM_FILTERS)[number]>('ALL');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    void fetch('/api/state')
      .then((r) => r.json())
      .then((data) => {
        setShelters(data.shelters ?? []);
        setUnits(data.units ?? []);
        setIncidents(data.incidents ?? []);
        setTelemetry(data.telemetry ?? []);
      });

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/ws`);
    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onmessage = (msg) => {
      const payload = JSON.parse(msg.data);
      if (payload.type === 'SNAPSHOT') {
        setShelters(payload.shelters ?? []);
        setUnits(payload.units ?? []);
        setIncidents(payload.incidents ?? []);
        setTelemetry(payload.telemetry ?? []);
      } else if (payload.type === 'TELEMETRY') {
        setTelemetry((prev) => [payload.event, ...prev].slice(0, 60));
      }
    };
    return () => ws.close();
  }, []);

  const selectedIncident = useMemo(
    () => incidents.find((i) => i.incidentId === selectedId) ?? incidents[0] ?? null,
    [incidents, selectedId]
  );

  const metrics = useMemo(() => {
    const activeCount = incidents.filter((i) => i.status !== 'DELIVERED').length;
    const deliveredCount = incidents.filter((i) => i.status === 'DELIVERED').length;
    const idleUnits = units.filter((u) => u.status === 'IDLE').length;
    const totalBlankets = shelters.reduce((sum, s) => sum + s.availableBlankets, 0);
    const totalBeds = shelters.reduce((sum, s) => sum + s.availableBeds, 0);
    const minTemp = shelters.length > 0 ? Math.min(...shelters.map((s) => s.tempC)) : 0;
    const minFog = shelters.length > 0 ? Math.min(...shelters.map((s) => s.fogVisibilityM)) : 0;
    return { activeCount, deliveredCount, idleUnits, totalBlankets, totalBeds, minTemp, minFog };
  }, [incidents, shelters, units]);

  const filteredTelemetry = useMemo(
    () => (streamFilter === 'ALL' ? telemetry : telemetry.filter((e) => e.service === streamFilter)),
    [streamFilter, telemetry]
  );

  async function handleSubmitSos(e: FormEvent) {
    e.preventDefault();
    if (!sosInput.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/incidents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: sosInput, slaSeconds: slaDemoSeconds })
      });
      if (res.ok) {
        const inc = (await res.json()) as Incident;
        setSelectedId(inc.incidentId);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAck(id: string) {
    await fetch(`/api/incidents/${id}/ack`, { method: 'POST' });
  }

  async function handleDeliver(id: string) {
    await fetch(`/api/incidents/${id}/deliver`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Verified on-site winter kit & blanket handover' })
    });
  }

  async function handleForceTimeout(id: string) {
    await fetch(`/api/incidents/${id}/force-sla-timeout`, { method: 'POST' });
  }

  async function handleRaceTest() {
    const res = await fetch('/api/demo/race-condition', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as RaceConditionResult;
      setRaceResult(data);
      setSelectedId(data.incidentId);
    }
  }

  async function handleFogSpike() {
    await fetch('/api/demo/fog-spike', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ city: 'pilibanga' })
    });
  }

  async function handleReset() {
    setRaceResult(null);
    setSelectedId(null);
    await fetch('/api/reset', { method: 'POST' });
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="ws-bg-grid min-h-screen text-slate-100">
        {/* Sticky Elevated Command Header */}
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060a14]/85 px-4 py-3 backdrop-blur-xl sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/25 to-sky-600/10 text-cyan-300 ring-1 ring-cyan-400/35 shadow-[0_0_24px_-6px_rgba(34,211,238,0.65)]">
                <CloudSnow className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-lg font-bold tracking-tight text-white">WinterShield</h1>
                  <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-300">
                    <Sparkles className="h-3 w-3" />
                    AWS Serverless + Strands Agents
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Autonomous Cold-Wave &amp; Dense-Fog Relief Dispatch Engine · Team SoloByte
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 font-medium ${
                  wsConnected
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                }`}
              >
                <span className="relative flex h-2 w-2">
                  {wsConnected && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span className={`relative inline-flex h-2 w-2 rounded-full ${wsConnected ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                </span>
                <Radio className="h-3.5 w-3.5" />
                {wsConnected ? 'API Gateway WS Live' : 'Reconnecting WS'}
              </span>

              <button
                type="button"
                onClick={handleRaceTest}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 font-medium text-amber-200 transition hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 active:scale-[0.98]"
              >
                <Lock className="h-3.5 w-3.5 text-amber-300" /> Test DynamoDB Race Lock (5x)
              </button>
              <button
                type="button"
                onClick={handleFogSpike}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 font-medium text-cyan-200 transition hover:bg-cyan-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 active:scale-[0.98]"
              >
                <Zap className="h-3.5 w-3.5 text-cyan-300" /> Trigger Fog EventBridge
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 active:scale-[0.98]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-7xl space-y-4 px-4 py-4 sm:px-6">
          {/* 4-Tile Telemetry Bento KPI Row */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
            aria-label="Live Operational Metrics"
          >
            <div className="ws-card rounded-xl px-4 py-3">
              <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-400">
                <span>Emergency Queue</span>
                <ShieldAlert className="h-4 w-4 text-amber-400" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-white">{metrics.activeCount}</span>
                <span className="text-xs text-slate-400">active · {metrics.deliveredCount} delivered</span>
              </div>
            </div>

            <div className="ws-card rounded-xl px-4 py-3">
              <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-400">
                <span>Fleet Readiness</span>
                <Truck className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-display text-2xl font-bold text-white">
                  {metrics.idleUnits}/{units.length || 9}
                </span>
                <span className="font-mono text-xs text-emerald-300">IDLE</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-500"
                  style={{ width: `${units.length ? (metrics.idleUnits / units.length) * 100 : 100}%` }}
                />
              </div>
            </div>

            <div className="ws-card rounded-xl px-4 py-3">
              <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-400">
                <span>Shelter Inventory</span>
                <Package className="h-4 w-4 text-cyan-400" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-white">{metrics.totalBlankets}</span>
                <span className="text-xs text-slate-400">blankets · {metrics.totalBeds} warm beds</span>
              </div>
            </div>

            <div className="ws-card rounded-xl px-4 py-3">
              <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-400">
                <span>Fog Hazard Floor</span>
                <Eye className="h-4 w-4 text-amber-400" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-amber-300">{metrics.minFog}m</span>
                <span className="font-mono text-xs text-sky-300">min {metrics.minTemp}°C</span>
              </div>
            </div>
          </motion.section>

          <main className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Column: SOS Intake + Map + Active Dispatches */}
            <section className="space-y-4 lg:col-span-7">
              {/* SOS Form */}
              <motion.form
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
                onSubmit={handleSubmitSos}
                className="ws-card rounded-2xl p-4"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-400/30">
                      <Cpu className="h-3.5 w-3.5" />
                    </span>
                    <span className="font-display text-sm font-semibold text-white">
                      Hinglish / English SOS Intake (AWS Strands Agents Triage)
                    </span>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-400">
                    <Timer className="h-3.5 w-3.5 text-amber-400" />
                    <span>SLA Window:</span>
                    <select
                      value={slaDemoSeconds}
                      onChange={(e) => setSlaDemoSeconds(Number(e.target.value))}
                      className="rounded-lg border border-slate-700/90 bg-[#060b16] px-2.5 py-1 text-xs font-medium text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                    >
                      <option value={8}>8s (Fast Demo)</option>
                      <option value={12}>12s (Demo)</option>
                      <option value={25}>25s (Standard)</option>
                    </select>
                  </label>
                </div>

                <div className="mb-3 flex flex-wrap gap-1.5">
                  {SAMPLE_SOS.map((sample) => {
                    const active = sosInput === sample.text;
                    return (
                      <button
                        type="button"
                        key={sample.label}
                        onClick={() => setSosInput(sample.text)}
                        className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                          active
                            ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200 shadow-[0_0_14px_-4px_rgba(34,211,238,0.45)]'
                            : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white'
                        }`}
                      >
                        {sample.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={sosInput}
                    onChange={(e) => setSosInput(e.target.value)}
                    aria-label="Emergency SOS Message"
                    placeholder="Type Hindi/Hinglish/English winter emergency report..."
                    className="flex-1 rounded-xl border border-slate-700/90 bg-[#050912] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 shadow-inner transition focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/25"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_6px_20px_-4px_rgba(34,211,238,0.55)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Triaging...' : 'Dispatch'}
                  </button>
                </div>
              </motion.form>

              {/* Interactive Operations Grid */}
              <WinterMap
                shelters={shelters}
                units={units}
                incidents={incidents}
                selectedIncidentId={selectedIncident?.incidentId ?? null}
                onSelectIncident={setSelectedId}
              />

              {/* Active Incidents & Volunteer Dispatch Controls */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="ws-card rounded-2xl p-4"
              >
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
                    <Truck className="h-4 w-4 text-amber-400" />
                    Dispatch Queue &amp; Volunteer Actions ({incidents.length})
                  </h2>
                  <span className="font-mono text-xs text-slate-400">
                    Idle Units: <strong className="text-emerald-300">{metrics.idleUnits}/{units.length}</strong>
                  </span>
                </div>

                {incidents.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-700/80 bg-slate-950/50 p-6 text-center text-xs text-slate-400">
                    Submit an SOS above (or run the <strong className="text-amber-300">5x Race Lock</strong> test) to trigger AWS Step Functions &amp; Strands triage.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <AnimatePresence initial={false}>
                      {incidents.map((inc) => {
                        const remainingSec = Math.max(
                          0,
                          Math.ceil((new Date(inc.slaDeadlineAt).getTime() - nowMs) / 1000)
                        );
                        const slaPct = Math.min(100, Math.max(0, (remainingSec / Math.max(1, slaDemoSeconds)) * 100));
                        const isSelected = inc.incidentId === selectedIncident?.incidentId;

                        return (
                          <motion.div
                            layout
                            key={inc.incidentId}
                            initial={{ opacity: 0, y: 10, scale: 0.99 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                            onClick={() => setSelectedId(inc.incidentId)}
                            className={`ws-card-interactive cursor-pointer rounded-xl border p-3.5 ${
                              isSelected
                                ? 'border-cyan-400/55 bg-slate-900/95 ring-1 ring-cyan-400/20'
                                : 'border-slate-800/90 bg-slate-950/65 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${badgeClass(
                                    inc.status
                                  )}`}
                                >
                                  {inc.status}
                                </span>
                                <span className="font-display text-sm font-semibold text-white">{inc.cityDisplay}</span>
                                <span className="rounded-md bg-slate-800/90 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                                  Severity {inc.severityScore}/100 ({inc.priorityTier})
                                </span>
                              </div>
                              <span className="font-mono text-[11px] text-slate-400">
                                v{inc.version} · {inc.incidentId}
                              </span>
                            </div>

                            <p className="mt-2 text-xs leading-relaxed text-slate-300">{inc.rawMessage}</p>

                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-xs text-slate-400">
                              <span>
                                Shelter: <strong className="text-slate-200">{inc.shelterName}</strong> (
                                {inc.blanketsReserved} blankets
                                {inc.medicalKits > 0 ? `, ${inc.medicalKits} med kits` : ''})
                              </span>
                              <span>
                                Unit: <strong className="text-emerald-300">{inc.assignedUnitCallSign ?? 'Unassigned'}</strong>
                                {inc.escalationCount > 0 && (
                                  <span className="ml-1.5 rounded bg-orange-500/15 px-1.5 py-0.5 text-[11px] font-medium text-orange-300">
                                    Rerouted ×{inc.escalationCount}
                                  </span>
                                )}
                              </span>
                            </div>

                            {inc.status === 'DISPATCHED' && (
                              <div className="mt-2.5">
                                <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
                                  <span className="text-amber-300">EventBridge SLA: {remainingSec}s</span>
                                  <span className="text-slate-500">Auto-reroute if missed</span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                      remainingSec <= 4 ? 'bg-rose-400' : 'bg-amber-400'
                                    }`}
                                    style={{ width: `${slaPct}%` }}
                                  />
                                </div>
                              </div>
                            )}

                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {inc.status === 'DISPATCHED' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleAck(inc.incidentId);
                                    }}
                                    className="cursor-pointer rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25 active:scale-[0.98]"
                                  >
                                    Acknowledge Dispatch
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleForceTimeout(inc.incidentId);
                                    }}
                                    className="cursor-pointer rounded-lg border border-orange-500/35 bg-orange-500/15 px-3 py-1.5 text-xs font-medium text-orange-200 transition hover:bg-orange-500/25 active:scale-[0.98]"
                                  >
                                    Simulate SLA Timeout (Auto-Reroute)
                                  </button>
                                </>
                              )}
                              {inc.status === 'IN_TRANSIT' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleDeliver(inc.incidentId);
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25 active:scale-[0.98]"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Complete &amp; Upload S3 Proof
                                </button>
                              )}
                              {inc.s3ProofUri && (
                                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
                                  <ShieldCheck className="h-3.5 w-3.5" /> Proof: {inc.s3ProofUri}
                                </span>
                              )}
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                )}
              </motion.div>
            </section>

            {/* Right Column: Concurrency Lock Demo + Step Functions Pipeline + Telemetry */}
            <aside className="space-y-4 lg:col-span-5">
              {/* Race Condition Proof Card */}
              <AnimatePresence>
                {raceResult && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    className="ws-card rounded-2xl border-amber-500/40 bg-gradient-to-b from-amber-950/35 to-slate-950/90 p-4"
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-display text-sm font-semibold text-amber-200">
                        <ShieldAlert className="h-4 w-4 text-amber-400" />
                        DynamoDB Optimistic Locking Result (5 Concurrent Callers)
                      </div>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {raceResult.attempts.map((a, idx) => {
                        const won = a.outcome === 'ACQUIRED_LOCK';
                        return (
                          <motion.div
                            key={a.unitId}
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.04 }}
                            className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                              won
                                ? 'border-emerald-500/45 bg-emerald-500/10'
                                : 'border-slate-800/90 bg-slate-950/80'
                            }`}
                          >
                            <span className="font-medium text-slate-100">{a.callSign}</span>
                            <span
                              className={
                                won ? 'font-mono font-semibold text-emerald-300' : 'font-mono text-rose-300'
                              }
                            >
                              {a.outcome} (v{a.actualVersionAfter})
                            </span>
                          </motion.div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Step Functions + Strands Inspector */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="ws-card rounded-2xl p-4"
              >
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
                    <Activity className="h-4 w-4 text-cyan-400" />
                    AWS Step Functions Execution Inspector
                  </h2>
                  {selectedIncident && (
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                      {selectedIncident.triage.mode}
                    </span>
                  )}
                </div>

                {!selectedIncident ? (
                  <p className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-400">
                    Select or dispatch an incident to inspect state transitions.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {/* Horizontal Stepper Summary */}
                    <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-slate-800/90 bg-[#050912] p-2">
                      {PIPELINE_STAGES.map((stage, i) => {
                        const hit = selectedIncident.execution.transitions.find((t) => t.state === stage.key);
                        const active = selectedIncident.execution.currentState === stage.key;
                        const completed =
                          hit?.status === 'SUCCEEDED' ||
                          selectedIncident.execution.currentState === 'DispatchCompleted';
                        return (
                          <div
                            key={stage.key}
                            className={`rounded-lg px-2 py-1.5 text-center transition ${
                              completed
                                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                                : active
                                  ? 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/40'
                                  : 'bg-slate-900/70 text-slate-500'
                            }`}
                          >
                            <div className="font-mono text-[9px] opacity-75">0{i + 1}</div>
                            <div className="truncate text-[10px] font-semibold">{stage.label}</div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="rounded-xl border border-slate-800/90 bg-[#050912] px-3 py-2 font-mono text-[11px] text-slate-400">
                      <div className="truncate" title={selectedIncident.execution.executionArn}>
                        ARN: {selectedIncident.execution.executionArn}
                      </div>
                      <div className="mt-0.5">
                        State: <span className="text-cyan-300">{selectedIncident.execution.currentState}</span> · Agent:{' '}
                        <span className="text-emerald-300">{selectedIncident.triage.mode}</span>
                      </div>
                    </div>

                    <div className="ws-scroll max-h-60 space-y-1.5 overflow-y-auto pr-1">
                      <AnimatePresence initial={false}>
                        {selectedIncident.execution.transitions.map((tr, idx) => (
                          <motion.div
                            key={`${tr.state}-${idx}`}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2 }}
                            className="rounded-xl border border-slate-800/80 bg-slate-950/75 p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-100">{tr.state}</span>
                              <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${badgeClass(tr.status)}`}>
                                {tr.status} · {tr.durationMs}ms
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] leading-snug text-slate-400">{tr.detail}</p>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                )}
              </motion.div>

              {/* Live Telemetry Stream with Filter Pills */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                className="ws-card rounded-2xl p-4"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
                    <Database className="h-4 w-4 text-emerald-400" />
                    Live AWS Service Event Stream (DynamoDB · EventBridge · SNS · S3)
                  </h2>
                </div>

                <div className="mb-2.5 flex flex-wrap gap-1">
                  {STREAM_FILTERS.map((f) => (
                    <button
                      type="button"
                      key={f}
                      onClick={() => setStreamFilter(f)}
                      className={`cursor-pointer rounded-md px-2 py-0.5 font-mono text-[10px] transition ${
                        streamFilter === f
                          ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/40'
                          : 'bg-slate-900/70 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                <div className="ws-scroll max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {filteredTelemetry.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500">Waiting for AWS workflow telemetry...</p>
                  ) : (
                    <AnimatePresence initial={false}>
                      {filteredTelemetry.map((ev) => (
                        <motion.div
                          key={ev.eventId}
                          initial={{ opacity: 0, x: 8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.2 }}
                          className={`rounded-lg border border-slate-800/80 border-l-2 bg-[#060b16]/90 px-3 py-2 text-xs ${serviceAccent(
                            ev.service
                          )}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">
                              [{ev.service}] {ev.title}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-slate-500">
                              {new Date(ev.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{ev.detail}</p>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  )}
                </div>
              </motion.div>
            </aside>
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
