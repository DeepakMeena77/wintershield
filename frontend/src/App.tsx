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
  Moon,
  Package,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sun,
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

const PIPELINE_STAGES = [
  { key: 'ValidateAndTriageSOS', label: 'Strands Triage' },
  { key: 'ReserveShelterInventoryAtomic', label: 'DynamoDB Lock' },
  { key: 'AssignClosestAvailableUnit', label: 'Assign Unit' },
  { key: 'WaitForUnitAcknowledgementSLA', label: 'SLA / Proof' }
] as const;

function badgeClass(status: string): string {
  switch (status) {
    case 'DELIVERED':
    case 'SUCCEEDED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    case 'IN_TRANSIT':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30';
    case 'DISPATCHED':
    case 'WAITING':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
    case 'REROUTED':
      return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30';
    default:
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
  }
}

function serviceBadge(service: string): string {
  switch (service) {
    case 'StrandsAgent':
      return 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30';
    case 'DynamoDB':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
    case 'StepFunctions':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30';
    case 'EventBridge':
      return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30';
    case 'SNS':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
    case 'S3':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700';
  }
}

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
  const [isDark, setIsDark] = useState(false);
  const [liveToast, setLiveToast] = useState<{ title: string; service: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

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
        const ev = payload.event as TelemetryEvent;
        setTelemetry((prev) => [ev, ...prev].slice(0, 60));
        setLiveToast({ title: ev.title, service: ev.service });
      }
    };
    return () => ws.close();
  }, []);

  useEffect(() => {
    if (!liveToast) return;
    const timer = setTimeout(() => setLiveToast(null), 3200);
    return () => clearTimeout(timer);
  }, [liveToast]);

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

  const pipelineProgress = useMemo(() => {
    if (!selectedIncident) return 0;
    if (selectedIncident.execution.currentState === 'DispatchCompleted') return 1;
    const completed = PIPELINE_STAGES.filter((s) =>
      selectedIncident.execution.transitions.some((t) => t.state === s.key && t.status === 'SUCCEEDED')
    ).length;
    return Math.min(1, Math.max(0.25, completed / PIPELINE_STAGES.length));
  }, [selectedIncident]);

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
    setLiveToast(null);
    await fetch('/api/reset', { method: 'POST' });
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="ws-canvas min-h-screen text-[var(--ws-text)]">
        {/* Clean Daylight Sticky Command Header */}
        <header className="sticky top-0 z-30 border-b border-[var(--ws-border)] bg-[var(--ws-surface)]/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6 xl:flex-nowrap">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                <CloudSnow className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-base font-bold text-[var(--ws-text)] sm:text-lg">WinterShield</h1>
                  <span className="hidden items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 sm:inline-flex dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                    AWS Serverless + Strands
                  </span>
                </div>
                <p className="truncate text-[11px] text-[var(--ws-text-muted)]">
                  Cold-Wave &amp; Fog Relief Dispatch · Team SoloByte
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs xl:flex-nowrap">
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 font-medium ${
                  wsConnected
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300'
                }`}
              >
                <span className="relative flex h-2 w-2">
                  {wsConnected && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      wsConnected ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                </span>
                <Radio className="h-3.5 w-3.5" />
                {wsConnected ? 'API Gateway WS Live' : 'Reconnecting WS'}
              </span>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={handleRaceTest}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 font-medium text-amber-800 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
              >
                <Lock className="h-3.5 w-3.5" /> Test DynamoDB Race Lock (5x)
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={handleFogSpike}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--ws-border-strong)] bg-[var(--ws-surface)] px-3 py-1.5 font-medium text-[var(--ws-text)] transition hover:bg-[var(--ws-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <Zap className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" /> Trigger Fog EventBridge
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 py-1.5 font-medium text-[var(--ws-text-secondary)] transition hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() => setIsDark((v) => !v)}
                aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-text-secondary)] transition hover:bg-[var(--ws-surface-muted)] hover:text-[var(--ws-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
              </motion.button>
            </div>
          </div>
        </header>

        {/* Live AWS Event Toast */}
        <AnimatePresence>
          {liveToast && (
            <motion.div
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className="ws-surface fixed right-5 top-20 z-40 flex max-w-sm items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs shadow-lg"
            >
              <span className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${serviceBadge(liveToast.service)}`}>
                {liveToast.service}
              </span>
              <span className="truncate font-medium text-[var(--ws-text)]">{liveToast.title}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
          {/* 4-Tile Bento KPI Strip */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-2 gap-4 lg:grid-cols-4"
            aria-label="Live Operational Metrics"
          >
            <div className="ws-surface rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--ws-text-muted)]">
                <span>Emergency Queue</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <ShieldAlert className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-[var(--ws-text)]">{metrics.activeCount}</span>
                <span className="text-xs text-[var(--ws-text-muted)]">active · {metrics.deliveredCount} delivered</span>
              </div>
            </div>

            <div className="ws-surface rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--ws-text-muted)]">
                <span>Fleet Readiness</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Truck className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="font-display text-2xl font-bold text-[var(--ws-text)]">
                  {metrics.idleUnits}/{units.length || 9}
                </span>
                <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">IDLE</span>
              </div>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--ws-surface-muted)]">
                <motion.div
                  className="h-full rounded-full bg-emerald-500"
                  initial={false}
                  animate={{ width: `${units.length ? (metrics.idleUnits / units.length) * 100 : 100}%` }}
                  transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            </div>

            <div className="ws-surface rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--ws-text-muted)]">
                <span>Shelter Inventory</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <Package className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-[var(--ws-text)]">{metrics.totalBlankets}</span>
                <span className="text-xs text-[var(--ws-text-muted)]">blankets · {metrics.totalBeds} beds</span>
              </div>
            </div>

            <div className="ws-surface rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--ws-text-muted)]">
                <span>Fog Hazard Floor</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Eye className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-amber-600 dark:text-amber-400">
                  {metrics.minFog}m
                </span>
                <span className="font-mono text-xs font-medium text-blue-600 dark:text-blue-400">
                  min {metrics.minTemp}°C
                </span>
              </div>
            </div>
          </motion.section>

          <main className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Column: SOS Intake + Cartographic Map + Dispatch Queue */}
            <section className="space-y-5 lg:col-span-7">
              {/* SOS Intake Card */}
              <motion.form
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.34, delay: 0.03, ease: [0.22, 1, 0.36, 1] }}
                onSubmit={handleSubmitSos}
                className="ws-surface rounded-2xl p-5"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
                      <Cpu className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="font-display text-sm font-semibold text-[var(--ws-text)]">
                        Hinglish / English SOS Intake (AWS Strands Agents Triage)
                      </h2>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[var(--ws-text-muted)]">
                    <Timer className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>SLA Window:</span>
                    <select
                      value={slaDemoSeconds}
                      onChange={(e) => setSlaDemoSeconds(Number(e.target.value))}
                      className="rounded-lg border border-[var(--ws-border-strong)] bg-[var(--ws-surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--ws-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      <option value={8}>8s (Fast Demo)</option>
                      <option value={12}>12s (Demo)</option>
                      <option value={25}>25s (Standard)</option>
                    </select>
                  </label>
                </div>

                <div className="mb-3 flex flex-wrap gap-2">
                  {SAMPLE_SOS.map((sample) => {
                    const active = sosInput === sample.text;
                    return (
                      <button
                        type="button"
                        key={sample.label}
                        onClick={() => setSosInput(sample.text)}
                        className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                          active
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-500/20 dark:text-blue-200'
                            : 'border-[var(--ws-border)] bg-[var(--ws-surface-muted)] text-[var(--ws-text-secondary)] hover:border-[var(--ws-border-strong)] hover:text-[var(--ws-text)]'
                        }`}
                      >
                        {sample.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <input
                    value={sosInput}
                    onChange={(e) => setSosInput(e.target.value)}
                    aria-label="Emergency SOS Message"
                    placeholder="Type Hindi/Hinglish/English winter emergency report..."
                    className="flex-1 rounded-xl border border-[var(--ws-border-strong)] bg-[var(--ws-surface-muted)] px-3.5 py-2.5 text-sm text-[var(--ws-text)] placeholder-[var(--ws-text-muted)] transition focus:border-blue-600 focus:bg-[var(--ws-surface)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Triaging...' : 'Dispatch'}
                  </motion.button>
                </div>
              </motion.form>

              {/* Map Grid */}
              <WinterMap
                shelters={shelters}
                units={units}
                incidents={incidents}
                selectedIncidentId={selectedIncident?.incidentId ?? null}
                onSelectIncident={setSelectedId}
                isDark={isDark}
              />

              {/* Active Incidents & Volunteer Actions */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="ws-surface rounded-2xl p-5"
              >
                <div className="mb-3.5 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--ws-text)]">
                    <Truck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    Dispatch Queue &amp; Volunteer Actions ({incidents.length})
                  </h2>
                  <span className="font-mono text-xs text-[var(--ws-text-muted)]">
                    Idle Units:{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {metrics.idleUnits}/{units.length}
                    </strong>
                  </span>
                </div>

                {incidents.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--ws-border-strong)] bg-[var(--ws-surface-muted)]/60 p-6 text-center text-xs text-[var(--ws-text-muted)]">
                    Submit an SOS above (or run the <strong>5x Race Lock</strong> test) to trigger AWS Step Functions &amp; Strands triage.
                  </div>
                ) : (
                  <div className="space-y-3">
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
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                            onClick={() => setSelectedId(inc.incidentId)}
                            className={`ws-surface-interactive cursor-pointer rounded-xl p-4 ${
                              isSelected ? 'ring-2 ring-blue-500/70' : ''
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badgeClass(
                                    inc.status
                                  )}`}
                                >
                                  {inc.status}
                                </span>
                                <span className="font-display text-sm font-semibold text-[var(--ws-text)]">
                                  {inc.cityDisplay}
                                </span>
                                <span className="rounded-md bg-[var(--ws-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--ws-text-secondary)]">
                                  Severity {inc.severityScore}/100 ({inc.priorityTier})
                                </span>
                              </div>
                              <span className="font-mono text-[11px] text-[var(--ws-text-muted)]">
                                v{inc.version} · {inc.incidentId}
                              </span>
                            </div>

                            <p className="mt-2 text-xs leading-relaxed text-[var(--ws-text-secondary)]">
                              {inc.rawMessage}
                            </p>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ws-border)] pt-2.5 text-xs text-[var(--ws-text-muted)]">
                              <span>
                                Shelter: <strong className="text-[var(--ws-text)]">{inc.shelterName}</strong> (
                                {inc.blanketsReserved} blankets
                                {inc.medicalKits > 0 ? `, ${inc.medicalKits} med kits` : ''})
                              </span>
                              <span>
                                Unit:{' '}
                                <strong className="text-emerald-600 dark:text-emerald-400">
                                  {inc.assignedUnitCallSign ?? 'Unassigned'}
                                </strong>
                                {inc.escalationCount > 0 && (
                                  <span className="ml-1.5 rounded bg-orange-50 px-1.5 py-0.5 text-[11px] font-medium text-orange-700 dark:bg-orange-500/15 dark:text-orange-300">
                                    Rerouted ×{inc.escalationCount}
                                  </span>
                                )}
                              </span>
                            </div>

                            {inc.status === 'DISPATCHED' && (
                              <div className="mt-3">
                                <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
                                  <span className="font-medium text-amber-700 dark:text-amber-300">
                                    EventBridge SLA: {remainingSec}s
                                  </span>
                                  <span className="text-[var(--ws-text-muted)]">Auto-reroute if missed</span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--ws-surface-muted)]">
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                      remainingSec <= 4 ? 'bg-rose-500' : 'bg-amber-500'
                                    }`}
                                    style={{ width: `${slaPct}%` }}
                                  />
                                </div>
                              </div>
                            )}

                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {inc.status === 'DISPATCHED' && (
                                <>
                                  <motion.button
                                    whileTap={{ scale: 0.97 }}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleAck(inc.incidentId);
                                    }}
                                    className="cursor-pointer rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                                  >
                                    Acknowledge Dispatch
                                  </motion.button>
                                  <motion.button
                                    whileTap={{ scale: 0.97 }}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleForceTimeout(inc.incidentId);
                                    }}
                                    className="cursor-pointer rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-medium text-orange-700 transition hover:bg-orange-100 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:bg-orange-500/25"
                                  >
                                    Simulate SLA Timeout (Auto-Reroute)
                                  </motion.button>
                                </>
                              )}
                              {inc.status === 'IN_TRANSIT' && (
                                <motion.button
                                  whileTap={{ scale: 0.97 }}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleDeliver(inc.incidentId);
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-blue-700 dark:border-blue-500/40"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Complete &amp; Upload S3 Proof
                                </motion.button>
                              )}
                              {inc.s3ProofUri && (
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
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

            {/* Right Column: Race Lock + Step Functions + Telemetry Stream */}
            <aside className="space-y-5 lg:col-span-5">
              {/* DynamoDB Concurrency Proof */}
              <AnimatePresence>
                {raceResult && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="ws-surface rounded-2xl border-amber-300 p-5 dark:border-amber-500/40"
                  >
                    <div className="mb-3 flex items-center gap-2 font-display text-sm font-semibold text-amber-800 dark:text-amber-300">
                      <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      DynamoDB Optimistic Locking Result (5 Concurrent Callers)
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {raceResult.attempts.map((a, idx) => {
                        const won = a.outcome === 'ACQUIRED_LOCK';
                        return (
                          <motion.div
                            key={a.unitId}
                            initial={{ opacity: 0, x: -6 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.04 }}
                            className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                              won
                                ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/35 dark:bg-emerald-500/15'
                                : 'border-[var(--ws-border)] bg-[var(--ws-surface-muted)]'
                            }`}
                          >
                            <span className="font-medium text-[var(--ws-text)]">{a.callSign}</span>
                            <span
                              className={
                                won
                                  ? 'font-mono font-semibold text-emerald-700 dark:text-emerald-300'
                                  : 'font-mono text-rose-600 dark:text-rose-400'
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

              {/* AWS Step Functions Inspector */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                className="ws-surface rounded-2xl p-5"
              >
                <div className="mb-3.5 flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--ws-text)]">
                    <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    AWS Step Functions Execution Inspector
                  </h2>
                  {selectedIncident && (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                      {selectedIncident.triage.mode}
                    </span>
                  )}
                </div>

                {!selectedIncident ? (
                  <p className="rounded-xl border border-dashed border-[var(--ws-border-strong)] p-5 text-center text-xs text-[var(--ws-text-muted)]">
                    Select or dispatch an incident to inspect state transitions.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {/* Animated Horizontal Stage Progress */}
                    <div className="ws-muted-box rounded-xl p-2.5">
                      <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                        <motion.div
                          className="h-full origin-left rounded-full bg-blue-600 dark:bg-blue-400"
                          initial={false}
                          animate={{ scaleX: pipelineProgress }}
                          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                        />
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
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
                                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30'
                                  : active
                                    ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30'
                                    : 'bg-[var(--ws-surface)] text-[var(--ws-text-muted)]'
                              }`}
                            >
                              <div className="font-mono text-[9px] opacity-75">0{i + 1}</div>
                              <div className="truncate text-[10px] font-semibold">{stage.label}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="ws-muted-box rounded-xl px-3 py-2 font-mono text-[11px] text-[var(--ws-text-secondary)]">
                      <div className="truncate" title={selectedIncident.execution.executionArn}>
                        ARN: {selectedIncident.execution.executionArn}
                      </div>
                      <div className="mt-0.5">
                        State:{' '}
                        <span className="font-semibold text-blue-600 dark:text-blue-400">
                          {selectedIncident.execution.currentState}
                        </span>{' '}
                        · Agent:{' '}
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {selectedIncident.triage.mode}
                        </span>
                      </div>
                    </div>

                    <div className="ws-scroll max-h-60 space-y-2 overflow-y-auto pr-1">
                      <AnimatePresence initial={false}>
                        {selectedIncident.execution.transitions.map((tr, idx) => (
                          <motion.div
                            key={`${tr.state}-${idx}`}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2 }}
                            className="ws-muted-box rounded-xl p-3"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-[var(--ws-text)]">{tr.state}</span>
                              <span
                                className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${badgeClass(
                                  tr.status
                                )}`}
                              >
                                {tr.status} · {tr.durationMs}ms
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] leading-snug text-[var(--ws-text-muted)]">{tr.detail}</p>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                )}
              </motion.div>

              {/* Live AWS Service Event Stream */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="ws-surface rounded-2xl p-5"
              >
                <h2 className="mb-3 flex items-center gap-2 font-display text-sm font-semibold text-[var(--ws-text)]">
                  <Database className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Live AWS Service Event Stream (DynamoDB · EventBridge · SNS · S3)
                </h2>

                <div className="mb-3 flex flex-wrap gap-1 rounded-xl bg-[var(--ws-surface-muted)] p-1">
                  {STREAM_FILTERS.map((f) => {
                    const active = streamFilter === f;
                    return (
                      <button
                        type="button"
                        key={f}
                        onClick={() => setStreamFilter(f)}
                        className={`relative cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[10px] font-medium transition ${
                          active
                            ? 'text-[var(--ws-text)]'
                            : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="streamFilterPill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-lg bg-[var(--ws-surface)] shadow-sm ring-1 ring-[var(--ws-border)]"
                          />
                        )}
                        <span className="relative z-10">{f}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="ws-scroll max-h-72 space-y-2 overflow-y-auto pr-1">
                  {filteredTelemetry.length === 0 ? (
                    <p className="py-5 text-center text-xs text-[var(--ws-text-muted)]">
                      Waiting for AWS workflow telemetry...
                    </p>
                  ) : (
                    <AnimatePresence initial={false}>
                      {filteredTelemetry.map((ev) => (
                        <motion.div
                          key={ev.eventId}
                          initial={{ opacity: 0, x: 8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.2 }}
                          className="ws-muted-box rounded-xl px-3 py-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 overflow-hidden">
                              <span
                                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${serviceBadge(
                                  ev.service
                                )}`}
                              >
                                {ev.service}
                              </span>
                              <span className="truncate font-semibold text-[var(--ws-text)]">{ev.title}</span>
                            </div>
                            <span className="shrink-0 font-mono text-[10px] text-[var(--ws-text-muted)]">
                              {new Date(ev.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-snug text-[var(--ws-text-secondary)]">
                            {ev.detail}
                          </p>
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
