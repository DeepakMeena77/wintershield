import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CloudSnow,
  Cpu,
  Database,
  Lock,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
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

function badgeClass(status: string): string {
  switch (status) {
    case 'DELIVERED':
    case 'SUCCEEDED':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    case 'IN_TRANSIT':
      return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40';
    case 'DISPATCHED':
    case 'WAITING':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    case 'REROUTED':
      return 'bg-orange-500/20 text-orange-300 border-orange-500/40';
    default:
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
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
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-slate-800 bg-slate-900/80 px-5 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30">
              <CloudSnow className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                WinterShield <span className="text-xs font-medium text-cyan-400">AWS Serverless + Strands Agents</span>
              </h1>
              <p className="text-xs text-slate-400">
                Autonomous Cold-Wave &amp; Dense-Fog Relief Dispatch Engine · Team SoloByte
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
                wsConnected
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              {wsConnected ? 'API Gateway WS Live' : 'Reconnecting WS'}
            </span>
            <button
              onClick={handleRaceTest}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 font-medium text-amber-200 hover:bg-amber-500/25"
            >
              <Lock className="h-3.5 w-3.5" /> Test DynamoDB Race Lock (5x)
            </button>
            <button
              onClick={handleFogSpike}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 font-medium text-cyan-200 hover:bg-cyan-500/25"
            >
              <Zap className="h-3.5 w-3.5" /> Trigger Fog EventBridge
            </button>
            <button
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-300 hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* Left Column: SOS Intake + Map + Active Dispatches */}
        <section className="space-y-4 lg:col-span-7">
          {/* SOS Form */}
          <form
            onSubmit={handleSubmitSos}
            className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg"
          >
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Cpu className="h-4 w-4 text-cyan-400" />
                Hinglish / English SOS Intake (AWS Strands Agents Triage)
              </div>
              <label className="flex items-center gap-1.5 text-xs text-slate-400">
                SLA Window:
                <select
                  value={slaDemoSeconds}
                  onChange={(e) => setSlaDemoSeconds(Number(e.target.value))}
                  className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-slate-200"
                >
                  <option value={8}>8s (Fast Demo)</option>
                  <option value={12}>12s (Demo)</option>
                  <option value={25}>25s (Standard)</option>
                </select>
              </label>
            </div>

            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {SAMPLE_SOS.map((sample) => (
                <button
                  type="button"
                  key={sample.label}
                  onClick={() => setSosInput(sample.text)}
                  className="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                value={sosInput}
                onChange={(e) => setSosInput(e.target.value)}
                placeholder="Type Hindi/Hinglish/English winter emergency report..."
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Triaging...' : 'Dispatch'}
              </button>
            </div>
          </form>

          {/* Interactive Map */}
          <WinterMap
            shelters={shelters}
            units={units}
            incidents={incidents}
            selectedIncidentId={selectedIncident?.incidentId ?? null}
            onSelectIncident={setSelectedId}
          />

          {/* Active Incidents & Volunteer Dispatch Controls */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Truck className="h-4 w-4 text-amber-400" />
                Dispatch Queue &amp; Volunteer Actions ({incidents.length})
              </h2>
              <span className="text-xs text-slate-400">
                Idle Units: {units.filter((u) => u.status === 'IDLE').length}/{units.length}
              </span>
            </div>

            {incidents.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                Submit an SOS above (or run the 5x Race Lock test) to trigger AWS Step Functions &amp; Strands triage.
              </p>
            ) : (
              <div className="space-y-2.5">
                {incidents.map((inc) => {
                  const remainingSec = Math.max(
                    0,
                    Math.ceil((new Date(inc.slaDeadlineAt).getTime() - nowMs) / 1000)
                  );
                  const isSelected = inc.incidentId === selectedIncident?.incidentId;
                  return (
                    <div
                      key={inc.incidentId}
                      onClick={() => setSelectedId(inc.incidentId)}
                      className={`cursor-pointer rounded-lg border p-3 transition ${
                        isSelected
                          ? 'border-cyan-500/60 bg-slate-800/70'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${badgeClass(inc.status)}`}>
                            {inc.status}
                          </span>
                          <span className="text-xs font-semibold text-white">{inc.cityDisplay}</span>
                          <span className="text-xs text-slate-400">
                            Severity {inc.severityScore}/100 ({inc.priorityTier})
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400">v{inc.version} · {inc.incidentId}</span>
                      </div>

                      <p className="mt-1 text-xs text-slate-300">{inc.rawMessage}</p>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                        <span>
                          Shelter: <strong className="text-slate-200">{inc.shelterName}</strong> ({inc.blanketsReserved}{' '}
                          blankets{inc.medicalKits > 0 ? `, ${inc.medicalKits} med kits` : ''})
                        </span>
                        <span>
                          Unit: <strong className="text-emerald-300">{inc.assignedUnitCallSign ?? 'Unassigned'}</strong>
                          {inc.escalationCount > 0 && (
                            <span className="ml-1.5 text-orange-300">(Rerouted ×{inc.escalationCount})</span>
                          )}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {inc.status === 'DISPATCHED' && (
                          <>
                            <span className="rounded bg-amber-500/10 px-2 py-1 font-mono text-[11px] text-amber-300">
                              EventBridge SLA: {remainingSec}s
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleAck(inc.incidentId);
                              }}
                              className="rounded bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/30"
                            >
                              Acknowledge Dispatch
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleForceTimeout(inc.incidentId);
                              }}
                              className="rounded bg-orange-500/20 px-2.5 py-1 text-xs font-medium text-orange-300 hover:bg-orange-500/30"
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
                            className="inline-flex items-center gap-1 rounded bg-cyan-500/20 px-2.5 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Complete &amp; Upload S3 Proof
                          </button>
                        )}
                        {inc.s3ProofUri && (
                          <span className="font-mono text-[11px] text-emerald-300">Proof: {inc.s3ProofUri}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right Column: AWS Execution Trace + Concurrency Lock Demo + Live Telemetry */}
        <aside className="space-y-4 lg:col-span-5">
          {/* Race Condition Proof Card */}
          {raceResult && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-4">
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-300">
                <ShieldAlert className="h-4 w-4" />
                DynamoDB Optimistic Locking Result (5 Concurrent Callers)
              </div>
              <div className="space-y-1.5 text-xs">
                {raceResult.attempts.map((a) => (
                  <div
                    key={a.unitId}
                    className="flex items-center justify-between rounded border border-slate-800 bg-slate-950/80 px-2.5 py-1.5"
                  >
                    <span className="font-medium text-slate-200">{a.callSign}</span>
                    <span
                      className={
                        a.outcome === 'ACQUIRED_LOCK'
                          ? 'font-mono font-semibold text-emerald-300'
                          : 'font-mono text-rose-300'
                      }
                    >
                      {a.outcome} (v{a.actualVersionAfter})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step Functions + Strands Trace */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
              <Activity className="h-4 w-4 text-cyan-400" />
              AWS Step Functions Execution Inspector
            </h2>
            {!selectedIncident ? (
              <p className="text-xs text-slate-500">Select or dispatch an incident to inspect state transitions.</p>
            ) : (
              <div className="space-y-2.5">
                <div className="rounded border border-slate-800 bg-slate-950 p-2 font-mono text-[11px] text-slate-400">
                  <div>ARN: {selectedIncident.execution.executionArn}</div>
                  <div>
                    State: <span className="text-cyan-300">{selectedIncident.execution.currentState}</span> · Agent:{' '}
                    <span className="text-emerald-300">{selectedIncident.triage.mode}</span>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {selectedIncident.execution.transitions.map((tr, idx) => (
                    <div key={`${tr.state}-${idx}`} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-100">{tr.state}</span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] ${badgeClass(tr.status)}`}>
                          {tr.status} · {tr.durationMs}ms
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">{tr.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Live Telemetry Stream */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
              <Database className="h-4 w-4 text-emerald-400" />
              Live AWS Service Event Stream (DynamoDB · EventBridge · SNS · S3)
            </h2>
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {telemetry.length === 0 ? (
                <p className="text-xs text-slate-500">Waiting for AWS workflow telemetry...</p>
              ) : (
                telemetry.map((ev) => (
                  <div key={ev.eventId} className="rounded border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-cyan-300">[{ev.service}] {ev.title}</span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{ev.detail}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
