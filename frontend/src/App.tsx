import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  Activity,
  BookOpen,
  CloudSnow,
  Cpu,
  Database,
  Eye,
  GitBranch,
  Lock,
  Moon,
  Package,
  Radio,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Sun,
  Truck,
  Zap
} from 'lucide-react';
import { AwsArchitectureGraph } from './components/AwsArchitectureGraph';
import { LeafletOperationsMap } from './components/LeafletOperationsMap';
import { MethodAndCostView } from './components/MethodAndCostView';
import { MobileCompanion } from './components/MobileCompanion';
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

type WorkspaceTab = 'split' | 'engine' | 'method';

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
  const [syncingWeather, setSyncingWeather] = useState(false);
  const [raceResult, setRaceResult] = useState<RaceConditionResult | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('split');
  const [streamFilter, setStreamFilter] = useState<(typeof STREAM_FILTERS)[number]>('ALL');
  const [isDark, setIsDark] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [phoneLang, setPhoneLang] = useState<'en' | 'hi'>('en');
  const [liveToast, setLiveToast] = useState<{ title: string; service: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const speakAlert = useCallback(
    (text: string, langCode: 'en' | 'hi') => {
      if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = langCode === 'hi' ? 'hi-IN' : 'en-IN';
        utter.rate = 1.04;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speech synthesis failures on restricted environments
      }
    },
    [voiceEnabled]
  );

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
    const timer = setTimeout(() => setLiveToast(null), 3000);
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

  async function handleDispatch() {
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
        speakAlert(
          phoneLang === 'hi'
            ? `${inc.cityDisplay} के लिए ${inc.blanketsReserved} कंबल के साथ ${inc.assignedUnitCallSign ?? 'राहत दल'} रवाना।`
            : `Emergency dispatch confirmed for ${inc.cityDisplay}. Unit ${inc.assignedUnitCallSign ?? ''} assigned with ${inc.blanketsReserved} blankets.`,
          phoneLang
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAck(id: string) {
    await fetch(`/api/incidents/${id}/ack`, { method: 'POST' });
    speakAlert(
      phoneLang === 'hi' ? 'ड्राइवर ने डिस्पैच स्वीकार कर लिया है।' : 'Driver acknowledged dispatch and is in transit.',
      phoneLang
    );
  }

  async function handleDeliver(id: string) {
    await fetch(`/api/incidents/${id}/deliver`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Verified on-site winter kit & blanket handover' })
    });
    speakAlert(
      phoneLang === 'hi' ? 'राहत सामग्री डिलीवर हो गई और रसीद सुरक्षित कर दी गई।' : 'Relief handover complete. Cryptographic S3 receipt archived.',
      phoneLang
    );
  }

  async function handleForceTimeout(id: string) {
    await fetch(`/api/incidents/${id}/force-sla-timeout`, { method: 'POST' });
    speakAlert(
      phoneLang === 'hi' ? 'यूनिट से संपर्क नहीं हुआ। बैकअप टीम रवाना की जा रही है।' : 'SLA timeout detected. EventBridge rerouted request to backup relief unit.',
      phoneLang
    );
  }

  async function handleRaceTest() {
    const res = await fetch('/api/demo/race-condition', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as RaceConditionResult;
      setRaceResult(data);
      setSelectedId(data.incidentId);
      setActiveTab('engine');
    }
  }

  async function handleFogSpike() {
    await fetch('/api/demo/fog-spike', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ city: 'pilibanga' })
    });
  }

  async function handleSyncWeather() {
    setSyncingWeather(true);
    try {
      await fetch('/api/weather/sync', { method: 'POST' });
    } finally {
      setSyncingWeather(false);
    }
  }

  async function handleReset() {
    setRaceResult(null);
    setSelectedId(null);
    setLiveToast(null);
    await fetch('/api/reset', { method: 'POST' });
  }

  function handleToggleVoice() {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    if (next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const u = new SpeechSynthesisUtterance(
          phoneLang === 'hi' ? 'विंटरशील्ड वॉयस अलर्ट सक्रिय' : 'WinterShield voice dispatch alerts enabled'
        );
        u.lang = phoneLang === 'hi' ? 'hi-IN' : 'en-IN';
        window.speechSynthesis.speak(u);
      } catch {
        // Ignore
      }
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="ws-canvas min-h-screen text-[var(--ws-text)]">
        {/* Clean Single-Row Top Bar with Workspace Switcher */}
        <header className="sticky top-0 z-30 border-b border-[var(--ws-border)] bg-[var(--ws-surface)]/92 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6 xl:flex-nowrap">
            {/* Brand */}
            <div className="flex shrink-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                <CloudSnow className="h-5 w-5" />
              </div>
              <div className="flex items-center gap-2">
                <h1 className="whitespace-nowrap font-display text-base font-bold text-[var(--ws-text)] sm:text-lg">
                  WinterShield
                </h1>
                <span className="hidden whitespace-nowrap items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 md:inline-flex dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                  Team SoloByte
                </span>
              </div>
            </div>

            {/* 3-Mode Workspace Segmented Control */}
            <nav
              aria-label="Workspace Views"
              className="flex shrink-0 items-center gap-1 rounded-xl border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] p-1"
            >
              {(
                [
                  { id: 'split', label: 'Dual Split: Phone + Map', icon: Smartphone },
                  { id: 'engine', label: 'AWS Engine & Chaos Lab', icon: GitBranch },
                  { id: 'method', label: 'Impact & AWS Cost', icon: BookOpen }
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      active ? 'text-[var(--ws-text)]' : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="workspaceTabPill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-[var(--ws-surface)] shadow-sm ring-1 ring-[var(--ws-border)]"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right Controls */}
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-xs xl:flex-nowrap">
              <span
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 font-medium ${
                  wsConnected
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300'
                }`}
              >
                <Radio className="h-3 w-3 shrink-0" />
                {wsConnected ? 'WS Live' : 'Offline'}
              </span>

              <button
                type="button"
                onClick={handleRaceTest}
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-medium text-amber-800 transition hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200"
              >
                <Lock className="h-3.5 w-3.5 shrink-0" /> 5x Race Lock
              </button>

              <button
                type="button"
                onClick={handleFogSpike}
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--ws-border-strong)] bg-[var(--ws-surface)] px-2.5 py-1.5 font-medium text-[var(--ws-text)] transition hover:bg-[var(--ws-surface-muted)]"
              >
                <Zap className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" /> Fog Rule
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--ws-border)] bg-[var(--ws-surface)] px-2.5 py-1.5 font-medium text-[var(--ws-text-secondary)] transition hover:text-[var(--ws-text)]"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" /> Reset
              </button>

              <button
                type="button"
                onClick={() => setIsDark((v) => !v)}
                aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-text-secondary)] transition hover:text-[var(--ws-text)]"
              >
                {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Live AWS Event Toast */}
        <AnimatePresence>
          {liveToast && (
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              className="ws-surface fixed right-5 top-16 z-[500] flex max-w-sm items-center gap-2 rounded-xl px-3.5 py-2 text-xs shadow-lg"
            >
              <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${serviceBadge(liveToast.service)}`}>
                {liveToast.service}
              </span>
              <span className="truncate font-medium text-[var(--ws-text)]">{liveToast.title}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
          {/* Compact 4-Tile Telemetry Strip */}
          <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4" aria-label="Live Operational Metrics">
            <div className="ws-surface rounded-2xl px-4 py-3">
              <div className="flex items-center justify-between text-xs text-[var(--ws-text-muted)]">
                <span>Emergency Queue</span>
                <ShieldAlert className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-[var(--ws-text)]">{metrics.activeCount}</span>
                <span className="text-xs text-[var(--ws-text-muted)]">active · {metrics.deliveredCount} delivered</span>
              </div>
            </div>

            <div className="ws-surface rounded-2xl px-4 py-3">
              <div className="flex items-center justify-between text-xs text-[var(--ws-text-muted)]">
                <span>Fleet Readiness</span>
                <Truck className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between">
                <span className="font-display text-2xl font-bold text-[var(--ws-text)]">
                  {metrics.idleUnits}/{units.length || 9}
                </span>
                <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">IDLE</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--ws-surface-muted)]">
                <motion.div
                  className="h-full rounded-full bg-emerald-500"
                  initial={false}
                  animate={{ width: `${units.length ? (metrics.idleUnits / units.length) * 100 : 100}%` }}
                />
              </div>
            </div>

            <div className="ws-surface rounded-2xl px-4 py-3">
              <div className="flex items-center justify-between text-xs text-[var(--ws-text-muted)]">
                <span>Shelter Inventory</span>
                <Package className="h-4 w-4 text-blue-500" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-[var(--ws-text)]">{metrics.totalBlankets}</span>
                <span className="text-xs text-[var(--ws-text-muted)]">blankets · {metrics.totalBeds} beds</span>
              </div>
            </div>

            <div className="ws-surface rounded-2xl px-4 py-3">
              <div className="flex items-center justify-between text-xs text-[var(--ws-text-muted)]">
                <span>Fog Hazard Floor</span>
                <Eye className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-amber-600 dark:text-amber-400">
                  {metrics.minFog}m
                </span>
                <span className="font-mono text-xs font-medium text-blue-600 dark:text-blue-400">
                  min {metrics.minTemp}°C
                </span>
              </div>
            </div>
          </section>

          {/* TAB 1: DUAL SPLIT (Citizen / Responder Mobile Phone + Interactive Leaflet India Map) */}
          {activeTab === 'split' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <MobileCompanion
                  sosInput={sosInput}
                  setSosInput={setSosInput}
                  slaSeconds={slaDemoSeconds}
                  setSlaSeconds={setSlaDemoSeconds}
                  submitting={submitting}
                  onDispatch={handleDispatch}
                  selectedIncident={selectedIncident}
                  onAck={handleAck}
                  onForceTimeout={handleForceTimeout}
                  onDeliver={handleDeliver}
                  voiceEnabled={voiceEnabled}
                  onToggleVoice={handleToggleVoice}
                  lang={phoneLang}
                  onToggleLang={() => setPhoneLang((l) => (l === 'en' ? 'hi' : 'en'))}
                  nowMs={nowMs}
                  samples={SAMPLE_SOS}
                />
              </div>

              <div className="space-y-5 lg:col-span-8">
                <LeafletOperationsMap
                  shelters={shelters}
                  units={units}
                  incidents={incidents}
                  selectedIncidentId={selectedIncident?.incidentId ?? null}
                  onSelectIncident={setSelectedId}
                  onSyncWeather={handleSyncWeather}
                  syncingWeather={syncingWeather}
                  isDark={isDark}
                />

                {/* Compact Live Dispatch Queue Summary */}
                <section className="ws-surface rounded-2xl p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--ws-text)]">
                      <Cpu className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                      Active Incident Ledger ({incidents.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('engine')}
                      className="cursor-pointer text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Inspect AWS Topology &rarr;
                    </button>
                  </div>

                  {incidents.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[var(--ws-border-strong)] p-4 text-center text-xs text-[var(--ws-text-muted)]">
                      Send an SOS from the Citizen Phone on the left to watch live map auto-pan, DynamoDB atomic lock, and Step Functions SLA tracking.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {incidents.map((inc) => {
                        const isSel = inc.incidentId === selectedIncident?.incidentId;
                        const remainingSec = Math.max(
                          0,
                          Math.ceil((new Date(inc.slaDeadlineAt).getTime() - nowMs) / 1000)
                        );
                        return (
                          <div
                            key={inc.incidentId}
                            onClick={() => setSelectedId(inc.incidentId)}
                            className={`ws-surface-interactive cursor-pointer rounded-xl p-3.5 ${
                              isSel ? 'ring-2 ring-blue-500/70' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className={`rounded border px-2 py-0.5 text-[10.5px] font-semibold ${badgeClass(inc.status)}`}>
                                {inc.status}
                              </span>
                              <span className="font-mono text-[10.5px] text-[var(--ws-text-muted)]">
                                v{inc.version} · {inc.assignedUnitCallSign ?? 'Unassigned'}
                              </span>
                            </div>
                            <div className="mt-1.5 font-display text-sm font-semibold text-[var(--ws-text)]">
                              {inc.cityDisplay} · {inc.severityScore}/100 ({inc.priorityTier})
                            </div>
                            <div className="mt-0.5 truncate text-xs text-[var(--ws-text-secondary)]">
                              {inc.shelterName} ({inc.blanketsReserved} blankets)
                            </div>
                            {inc.status === 'DISPATCHED' && (
                              <div className="mt-2 font-mono text-[10.5px] text-amber-600 dark:text-amber-400">
                                EventBridge SLA: {remainingSec}s remaining
                              </div>
                            )}
                            {inc.sha256Seal && (
                              <div className="mt-2 truncate font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                                SHA-256: {inc.sha256Seal.slice(0, 20)}...
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* TAB 2: AWS ENGINE & CHAOS LAB */}
          {activeTab === 'engine' && (
            <div className="space-y-5">
              <AwsArchitectureGraph selectedIncident={selectedIncident} />

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Left: 5x DynamoDB Concurrency Proof + Step Functions Inspector */}
                <div className="space-y-5 lg:col-span-7">
                  <AnimatePresence>
                    {raceResult && (
                      <motion.section
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="ws-surface rounded-2xl border-amber-300 p-5 dark:border-amber-500/40"
                      >
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-amber-800 dark:text-amber-300">
                            <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                            DynamoDB Optimistic Locking Result (5 Concurrent Callers)
                          </h3>
                          <span className="font-mono text-[11px] text-[var(--ws-text-muted)]">
                            {raceResult.incidentId}
                          </span>
                        </div>
                        <div className="space-y-2 text-xs">
                          {raceResult.attempts.map((a) => {
                            const won = a.outcome === 'ACQUIRED_LOCK';
                            return (
                              <div
                                key={a.unitId}
                                className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                                  won
                                    ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/35 dark:bg-emerald-500/15'
                                    : 'border-[var(--ws-border)] bg-[var(--ws-surface-muted)]'
                                }`}
                              >
                                <span className="font-semibold text-[var(--ws-text)]">{a.callSign}</span>
                                <span
                                  className={
                                    won
                                      ? 'font-mono font-semibold text-emerald-700 dark:text-emerald-300'
                                      : 'font-mono text-rose-600 dark:text-rose-400'
                                  }
                                >
                                  {a.outcome} (v{a.actualVersionAfter}) · {a.latencyMs}ms
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </motion.section>
                    )}
                  </AnimatePresence>

                  <section className="ws-surface rounded-2xl p-5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--ws-text)]">
                        <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        AWS Step Functions Execution Inspector
                      </h3>
                      {selectedIncident && (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                          {selectedIncident.triage.mode}
                        </span>
                      )}
                    </div>
                    {!selectedIncident ? (
                      <p className="rounded-xl border border-dashed border-[var(--ws-border-strong)] p-5 text-center text-xs text-[var(--ws-text-muted)]">
                        Dispatch an incident in Dual Split or run 5x Race Lock above to inspect Step Functions state transitions.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="ws-muted-box rounded-xl px-3 py-2 font-mono text-[11px] text-[var(--ws-text-secondary)]">
                          <div className="truncate">ARN: {selectedIncident.execution.executionArn}</div>
                          <div>
                            State:{' '}
                            <strong className="text-blue-600 dark:text-blue-400">
                              {selectedIncident.execution.currentState}
                            </strong>{' '}
                            · Latency: {selectedIncident.triage.latencyMs}ms
                          </div>
                        </div>
                        <div className="ws-scroll max-h-72 space-y-2 overflow-y-auto pr-1">
                          {selectedIncident.execution.transitions.map((tr, idx) => (
                            <div key={`${tr.state}-${idx}`} className="ws-muted-box rounded-xl p-3">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-[var(--ws-text)]">{tr.state}</span>
                                <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${badgeClass(tr.status)}`}>
                                  {tr.status} · {tr.durationMs}ms
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] text-[var(--ws-text-muted)]">{tr.detail}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                </div>

                {/* Right: Live AWS Event Stream */}
                <section className="ws-surface rounded-2xl p-5 lg:col-span-5">
                  <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-semibold text-[var(--ws-text)]">
                    <Database className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    Live AWS Service Event Stream
                  </h3>
                  <div className="mb-3 flex flex-wrap gap-1 rounded-xl bg-[var(--ws-surface-muted)] p-1">
                    {STREAM_FILTERS.map((f) => {
                      const active = streamFilter === f;
                      return (
                        <button
                          type="button"
                          key={f}
                          onClick={() => setStreamFilter(f)}
                          className={`relative cursor-pointer rounded-lg px-2 py-1 font-mono text-[10px] font-medium ${
                            active ? 'text-[var(--ws-text)]' : 'text-[var(--ws-text-muted)]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="engineStreamPill"
                              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                              className="absolute inset-0 rounded-lg bg-[var(--ws-surface)] shadow-sm ring-1 ring-[var(--ws-border)]"
                            />
                          )}
                          <span className="relative z-10">{f}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="ws-scroll max-h-96 space-y-2 overflow-y-auto pr-1">
                    {filteredTelemetry.map((ev) => (
                      <div key={ev.eventId} className="ws-muted-box rounded-xl px-3 py-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${serviceBadge(ev.service)}`}>
                            {ev.service}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--ws-text-muted)]">
                            {new Date(ev.timestamp).toLocaleTimeString()}
                          </span>
                        </div>
                        <div className="mt-1 font-semibold text-[var(--ws-text)]">{ev.title}</div>
                        <p className="mt-0.5 text-[11px] text-[var(--ws-text-secondary)]">{ev.detail}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* TAB 3: IMPACT, METHOD & AWS COST */}
          {activeTab === 'method' && <MethodAndCostView />}
        </main>
      </div>
    </MotionConfig>
  );
}
