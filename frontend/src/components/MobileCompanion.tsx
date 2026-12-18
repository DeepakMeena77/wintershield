import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Languages,
  Mic,
  Navigation,
  PhoneCall,
  Send,
  ShieldCheck,
  Smartphone,
  Volume2,
  VolumeX
} from 'lucide-react';
import { Incident } from '../types';

interface MobileCompanionProps {
  sosInput: string;
  setSosInput: (val: string) => void;
  slaSeconds: number;
  setSlaSeconds: (s: number) => void;
  submitting: boolean;
  onDispatch: () => Promise<void>;
  selectedIncident: Incident | null;
  onAck: (id: string) => Promise<void>;
  onForceTimeout: (id: string) => Promise<void>;
  onDeliver: (id: string) => Promise<void>;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  lang: 'en' | 'hi';
  onToggleLang: () => void;
  nowMs: number;
  samples: Array<{ label: string; text: string }>;
}

const COPY = {
  en: {
    citizenTab: 'Citizen SOS',
    responderTab: 'Field Unit',
    phoneTitle: 'WinterShield Citizen Assist',
    placeholder: 'Report location, people needing warmth & fog condition...',
    sendBtn: 'Send SOS',
    ticketTitle: 'Live Shelter Ticket',
    blankets: 'Blankets',
    beds: 'Warm Beds',
    assignedUnit: 'Relief Unit',
    etaText: 'En Route · Fog Corridor Active',
    waitAck: 'Waiting for Driver ACK',
    ackBtn: 'Acknowledge Dispatch',
    delayBtn: 'Simulate Delay (Auto-Reroute)',
    deliverBtn: 'Confirm Handover + S3 Seal',
    deliveredBadge: 'Verified Delivered (SHA-256 Sealed)',
    downloadReceipt: 'Download Audit JSON',
    noIncident: 'Tap a scenario below or use Voice SOS to dispatch an ambulance/relief van in under 2 seconds.'
  },
  hi: {
    citizenTab: 'नागरिक SOS',
    responderTab: 'फील्ड टीम',
    phoneTitle: 'विंटरशील्ड आपात सहायता',
    placeholder: 'स्थान, कितने लोग ठंड में हैं और कोहरे की जानकारी लिखें...',
    sendBtn: 'SOS भेजें',
    ticketTitle: 'लाइव आश्रय टिकट',
    blankets: 'कंबल आरक्षित',
    beds: 'गर्म बिस्तर',
    assignedUnit: 'राहत वाहन',
    etaText: 'रास्ते में · कोहरा सहायता सक्रिय',
    waitAck: 'ड्राइवर की पुष्टि प्रतीक्षित',
    ackBtn: 'डिस्पैच स्वीकार करें',
    delayBtn: 'देरी दिखाएं (ऑटो-रिरूट)',
    deliverBtn: 'डिलीवरी पूर्ण · S3 सील अपलोड',
    deliveredBadge: 'सत्यापित डिलीवरी (SHA-256 सुरक्षित)',
    downloadReceipt: 'ऑडिट रसीद डाउनलोड करें',
    noIncident: 'नीचे दिए गए बटन से तुरंत हिंदी/अंग्रेजी SOS भेजें और लाइव ट्रैकिंग देखें।'
  }
} as const;

export const MobileCompanion: React.FC<MobileCompanionProps> = ({
  sosInput,
  setSosInput,
  slaSeconds,
  setSlaSeconds,
  submitting,
  onDispatch,
  selectedIncident,
  onAck,
  onForceTimeout,
  onDeliver,
  voiceEnabled,
  onToggleVoice,
  lang,
  onToggleLang,
  nowMs,
  samples
}) => {
  const [phoneRole, setPhoneRole] = useState<'citizen' | 'responder'>('citizen');
  const [micSimulating, setMicSimulating] = useState(false);
  const t = COPY[lang];

  const remainingSec = selectedIncident
    ? Math.max(0, Math.ceil((new Date(selectedIncident.slaDeadlineAt).getTime() - nowMs) / 1000))
    : 0;
  const slaPct = selectedIncident
    ? Math.min(100, Math.max(0, (remainingSec / Math.max(1, selectedIncident.slaSeconds || slaSeconds)) * 100))
    : 0;

  function handleVoiceSample() {
    setMicSimulating(true);
    setSosInput(samples[0].text);
    setTimeout(() => setMicSimulating(false), 700);
  }

  function handleDownloadAudit() {
    if (!selectedIncident) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            incidentId: selectedIncident.incidentId,
            city: selectedIncident.cityDisplay,
            shelter: selectedIncident.shelterName,
            blanketsDelivered: selectedIncident.blanketsReserved,
            unit: selectedIncident.assignedUnitCallSign,
            s3ProofUri: selectedIncident.s3ProofUri,
            sha256Seal: selectedIncident.sha256Seal ?? 'verified-local',
            severityScore: selectedIncident.severityScore,
            triageMode: selectedIncident.triage.mode
          },
          null,
          2
        )
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedIncident.incidentId}-audit-seal.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <motion.aside
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="ws-surface flex flex-col overflow-hidden rounded-[28px] border-2 border-slate-200 dark:border-zinc-800"
      aria-label="Citizen & Field Responder Mobile Companion"
    >
      {/* Realistic Smartphone Top Notch Bar */}
      <div className="flex items-center justify-between border-b border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <span className="font-display text-xs font-semibold text-[var(--ws-text)]">{t.phoneTitle}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLang}
            title="Switch Citizen Language (English / Hindi)"
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--ws-border-strong)] bg-[var(--ws-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ws-text)] transition hover:border-blue-500"
          >
            <Languages className="h-3 w-3 text-blue-600 dark:text-blue-400" />
            {lang === 'en' ? 'EN' : 'हिंदी'}
          </button>
          <button
            type="button"
            onClick={onToggleVoice}
            title="Toggle Spoken Voice Alerts (Amazon Polly / Speech)"
            className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
              voiceEnabled
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-[var(--ws-border)] bg-[var(--ws-surface)] text-[var(--ws-text-muted)]'
            }`}
          >
            {voiceEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
            {voiceEnabled ? 'Voice ON' : 'Mute'}
          </button>
        </div>
      </div>

      {/* Role Switcher inside Phone */}
      <div className="border-b border-[var(--ws-border)] px-4 py-2">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--ws-surface-muted)] p-1">
          {(['citizen', 'responder'] as const).map((role) => {
            const active = phoneRole === role;
            return (
              <button
                key={role}
                type="button"
                onClick={() => setPhoneRole(role)}
                className={`relative cursor-pointer rounded-lg py-1.5 text-xs font-semibold transition ${
                  active ? 'text-[var(--ws-text)]' : 'text-[var(--ws-text-muted)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="phoneRolePill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-lg bg-[var(--ws-surface)] shadow-sm ring-1 ring-[var(--ws-border)]"
                  />
                )}
                <span className="relative z-10">{role === 'citizen' ? t.citizenTab : t.responderTab}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Phone Screen Body */}
      <div className="flex-1 space-y-3.5 p-4">
        {phoneRole === 'citizen' && (
          <div className="space-y-3">
            {/* Sample SOS Chips */}
            <div className="flex flex-wrap gap-1.5">
              {samples.map((s) => (
                <button
                  type="button"
                  key={s.label}
                  onClick={() => setSosInput(s.text)}
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition ${
                    sosInput === s.text
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-500/20 dark:text-blue-200'
                      : 'border-[var(--ws-border)] bg-[var(--ws-surface-muted)] text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Citizen Input Box */}
            <div className="space-y-2">
              <textarea
                rows={2}
                value={sosInput}
                onChange={(e) => setSosInput(e.target.value)}
                placeholder={t.placeholder}
                aria-label="Emergency SOS Message"
                className="w-full resize-none rounded-xl border border-[var(--ws-border-strong)] bg-[var(--ws-surface-muted)] p-2.5 text-xs text-[var(--ws-text)] placeholder-[var(--ws-text-muted)] focus:border-blue-600 focus:bg-[var(--ws-surface)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleVoiceSample}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                      micSimulating
                        ? 'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200'
                        : 'border-[var(--ws-border)] bg-[var(--ws-surface-muted)] text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]'
                    }`}
                  >
                    <Mic className={`h-3.5 w-3.5 ${micSimulating ? 'animate-pulse text-rose-500' : ''}`} />
                    Hinglish Voice
                  </button>
                  <select
                    aria-label="SLA Window"
                    value={slaSeconds}
                    onChange={(e) => setSlaSeconds(Number(e.target.value))}
                    className="rounded-lg border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-2 py-1.5 font-mono text-[10.5px] text-[var(--ws-text)]"
                  >
                    <option value={8}>8s SLA</option>
                    <option value={12}>12s SLA</option>
                    <option value={25}>25s SLA</option>
                  </select>
                </div>

                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  disabled={submitting}
                  onClick={() => void onDispatch()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submitting ? 'Triaging...' : t.sendBtn}
                </motion.button>
              </div>
            </div>
          </div>
        )}

        {/* Active Live Shelter / Unit Ticket inside Phone */}
        <AnimatePresence mode="wait">
          {!selectedIncident ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-2xl border border-dashed border-[var(--ws-border-strong)] bg-[var(--ws-surface-muted)]/60 p-4 text-center text-xs leading-relaxed text-[var(--ws-text-muted)]"
            >
              {t.noIncident}
            </motion.div>
          ) : (
            <motion.div
              key={selectedIncident.incidentId}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3 rounded-2xl border border-[var(--ws-border)] bg-[var(--ws-surface-muted)]/70 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  {t.ticketTitle}
                </span>
                <span className="rounded-full bg-[var(--ws-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ws-text)] ring-1 ring-[var(--ws-border)]">
                  {selectedIncident.status}
                </span>
              </div>

              <div>
                <div className="font-display text-sm font-bold text-[var(--ws-text)]">
                  {selectedIncident.shelterName}
                </div>
                <div className="text-[11px] text-[var(--ws-text-muted)]">
                  {selectedIncident.cityDisplay} · Severity {selectedIncident.severityScore}/100 (
                  {selectedIncident.priorityTier})
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-xl bg-[var(--ws-surface)] p-2 ring-1 ring-[var(--ws-border)]">
                  <div className="font-display text-sm font-bold text-[var(--ws-text)]">
                    {selectedIncident.blanketsReserved}
                  </div>
                  <div className="text-[10px] text-[var(--ws-text-muted)]">{t.blankets}</div>
                </div>
                <div className="rounded-xl bg-[var(--ws-surface)] p-2 ring-1 ring-[var(--ws-border)]">
                  <div className="font-display text-sm font-bold text-[var(--ws-text)]">
                    {selectedIncident.bedsReserved}
                  </div>
                  <div className="text-[10px] text-[var(--ws-text-muted)]">{t.beds}</div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-[var(--ws-surface)] px-3 py-2 text-xs ring-1 ring-[var(--ws-border)]">
                <span className="text-[var(--ws-text-muted)]">{t.assignedUnit}</span>
                <span className="font-display font-bold text-emerald-600 dark:text-emerald-400">
                  {selectedIncident.assignedUnitCallSign ?? '—'}
                </span>
              </div>

              {/* SLA Progress inside Phone */}
              {selectedIncident.status === 'DISPATCHED' && (
                <div>
                  <div className="mb-1 flex items-center justify-between font-mono text-[10.5px]">
                    <span className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="h-3 w-3" /> {t.waitAck}: {remainingSec}s
                    </span>
                    {selectedIncident.escalationCount > 0 && (
                      <span className="text-orange-600 dark:text-orange-400">
                        Rerouted ×{selectedIncident.escalationCount}
                      </span>
                    )}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        remainingSec <= 4 ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${slaPct}%` }}
                    />
                  </div>
                </div>
              )}

              {selectedIncident.status === 'IN_TRANSIT' && (
                <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-200">
                  <Navigation className="h-3.5 w-3.5 animate-pulse" />
                  {t.etaText} ({selectedIncident.assignedUnitCallSign})
                </div>
              )}

              {/* Action Buttons (available directly on phone!) */}
              <div className="flex flex-col gap-1.5 pt-1">
                {selectedIncident.status === 'DISPATCHED' && (
                  <>
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={() => void onAck(selectedIncident.incidentId)}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                    >
                      <PhoneCall className="h-3.5 w-3.5" /> {t.ackBtn}
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={() => void onForceTimeout(selectedIncident.incidentId)}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 py-1.5 text-xs font-semibold text-orange-700 transition hover:bg-orange-100 dark:border-orange-500/35 dark:bg-orange-500/15 dark:text-orange-300"
                    >
                      {t.delayBtn}
                    </motion.button>
                  </>
                )}

                {selectedIncident.status === 'IN_TRANSIT' && (
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => void onDeliver(selectedIncident.incidentId)}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> {t.deliverBtn}
                  </motion.button>
                )}

                {selectedIncident.status === 'DELIVERED' && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>{t.deliveredBadge}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadAudit}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--ws-border-strong)] bg-[var(--ws-surface)] py-1.5 text-xs font-semibold text-[var(--ws-text)] transition hover:border-blue-500"
                    >
                      <Download className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      {t.downloadReceipt}
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.aside>
  );
};
