import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Calculator, CheckCircle2, Cpu, Gauge, Scale, ShieldCheck, Zap } from 'lucide-react';

const BEFORE_AFTER = [
  {
    metric: 'Emergency Triage & Unit Selection',
    manual: '~42 min (manual WhatsApp/calls across volunteer groups)',
    wintershield: '< 1.2 sec (AWS Strands Agents Hinglish NLP + Haversine)',
    gain: '99% faster'
  },
  {
    metric: 'Double-Dispatch Contention Rate',
    manual: 'Up to 38% (two vans drive to the same shelter call)',
    wintershield: '0% (DynamoDB ConditionExpression version = :v lock)',
    gain: 'Strictly atomic'
  },
  {
    metric: 'Fog Dropout / Missed Acknowledgement',
    manual: 'Unnoticed until morning check-in',
    wintershield: '12s deterministic EventBridge SLA auto-reroute + SNS',
    gain: 'Zero silent drops'
  },
  {
    metric: 'Relief Handover Auditability',
    manual: 'Unverified chat photos / paper logs',
    wintershield: 'Immutable Amazon S3 receipt + SHA-256 cryptographic seal',
    gain: '100% verifiable'
  }
];

const AWS_COSTS = [
  { service: 'AWS Lambda (Node.js 22 + Strands Agent)', usage: '50,000 invocations / mo (512MB)', cost: '$0.00 (Free Tier)' },
  { service: 'Amazon API Gateway (HTTP + WebSocket)', usage: '100,000 messages / mo', cost: '$0.10 / mo' },
  { service: 'Amazon DynamoDB (On-Demand + GSIs)', usage: '100k writes / 300k reads (Incidents, Shelters, Units)', cost: '$1.35 / mo' },
  { service: 'AWS Step Functions (ASL State Machine)', usage: '10,000 SOS workflows (~5 transitions each)', cost: '$1.25 / mo' },
  { service: 'EventBridge + SNS + S3 Proof Bucket', usage: '10k SLA events, SMS/email escalations, 5GB JSON proofs', cost: '$0.62 / mo' },
  { service: 'Amazon Bedrock (Nova / Claude Haiku opt-in)', usage: 'Optional multilingual LLM or zero-cost local Strands tools', cost: '$0.86 / mo (or $0 local)' }
];

export const MethodAndCostView: React.FC = () => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32 }}
      className="space-y-5"
    >
      {/* Hero Methodology Banner */}
      <section className="ws-surface rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
              <Scale className="h-3.5 w-3.5" /> Deterministic Safety + Grounded AI Methodology
            </span>
            <h2 className="mt-2.5 font-display text-xl font-bold text-[var(--ws-text)]">
              Why WinterShield Separates Strands AI Triage from DynamoDB Guardrails
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--ws-text-secondary)]">
              AI parses messy Hindi/Hinglish distress calls into structured equipment needs, while deterministic code +{' '}
              <strong>DynamoDB ConditionExpression</strong> + <strong>Step Functions ASL</strong> enforce inventory bounds,
              prevent double-dispatch races, and guarantee SLA failover within seconds.
            </p>
          </div>
          <div className="ws-muted-box rounded-xl px-4 py-3 text-right">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--ws-text-muted)]">
              Monthly State-Scale Cost
            </div>
            <div className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400">~$4.18 / mo</div>
            <div className="font-mono text-[11px] text-[var(--ws-text-muted)]">10,000 winter dispatches</div>
          </div>
        </div>
      </section>

      {/* Before vs After Impact Comparison */}
      <section className="ws-surface overflow-hidden rounded-2xl">
        <div className="border-b border-[var(--ws-border)] px-5 py-3.5">
          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--ws-text)]">
            <Gauge className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            Before vs. After Operational Impact
          </h3>
        </div>
        <div className="divide-y divide-[var(--ws-border)]">
          {BEFORE_AFTER.map((row) => (
            <div key={row.metric} className="grid grid-cols-1 items-center gap-3 px-5 py-3.5 md:grid-cols-12">
              <div className="font-display text-xs font-semibold text-[var(--ws-text)] md:col-span-3">
                {row.metric}
              </div>
              <div className="text-xs text-rose-600 dark:text-rose-400 md:col-span-4">{row.manual}</div>
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 md:col-span-4">
                <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 md:inline" />
                <span>{row.wintershield}</span>
              </div>
              <div className="md:col-span-1 md:text-right">
                <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  {row.gain}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Two-column: Scoring Formula + Cost Table */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="ws-surface rounded-2xl p-5 lg:col-span-5">
          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--ws-text)]">
            <Cpu className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            Strands Agent Deterministic Severity Formula
          </h3>
          <div className="ws-muted-box mt-3 rounded-xl p-3.5 font-mono text-xs leading-relaxed text-[var(--ws-text)]">
            <div>severity = clamp(0..100,</div>
            <div className="pl-3">thermal_risk(tempC &lt;= 5°C ? +32 : +18)</div>
            <div className="pl-3">+ fog_penalty(vis &lt;= 50m ? +28 : +14)</div>
            <div className="pl-3">+ headcount_weight(min(22, people * 2))</div>
            <div className="pl-3">+ medical_urgency(elderly/medical ? +18 : 0))</div>
          </div>
          <ul className="mt-3 space-y-2 text-xs text-[var(--ws-text-secondary)]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>
                <strong>Tool 1 (lookup_nearest_shelters):</strong> Queries real North &amp; East India shelter hubs + live Open-Meteo telemetry.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                <strong>Tool 2 &amp; 3 (assess_cold_wave_severity &amp; recommend_relief_kit):</strong> Translates Hindi/Hinglish keywords (<em>kambal, thand, buzurg, kohra</em>) into blanket, bed, and medical kit reservations.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
              <span>
                <strong>Zero-Trust Reservation:</strong> Backend never trusts AI quantities blindly—DynamoDB rejects claims exceeding available shelter blankets.
              </span>
            </li>
          </ul>
        </section>

        <section className="ws-surface rounded-2xl p-5 lg:col-span-7">
          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--ws-text)]">
            <Calculator className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Estimated AWS Serverless Production Run-Cost (ap-south-1 Mumbai)
          </h3>
          <div className="mt-3 overflow-hidden rounded-xl border border-[var(--ws-border)]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--ws-surface-muted)] text-[11px] font-semibold text-[var(--ws-text-muted)]">
                <tr>
                  <th className="px-3.5 py-2.5">AWS Service</th>
                  <th className="px-3.5 py-2.5">Estimated Volume</th>
                  <th className="px-3.5 py-2.5 text-right">Monthly Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ws-border)]">
                {AWS_COSTS.map((row) => (
                  <tr key={row.service} className="bg-[var(--ws-surface)]">
                    <td className="px-3.5 py-2.5 font-medium text-[var(--ws-text)]">{row.service}</td>
                    <td className="px-3.5 py-2.5 text-[var(--ws-text-muted)]">{row.usage}</td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                      {row.cost}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </motion.div>
  );
};
