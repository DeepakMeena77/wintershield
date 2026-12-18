import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Cpu, Database, GitBranch, HardDrive, Radio, Siren, Timer } from 'lucide-react';
import { Incident } from '../types';

interface AwsArchitectureGraphProps {
  selectedIncident: Incident | null;
}

interface GraphNode {
  id: string;
  label: string;
  service: string;
  x: number;
  y: number;
  role: string;
  icon: React.ReactNode;
}

const NODES: GraphNode[] = [
  { id: 'apigw', label: 'SOS Intake & WS', service: 'API Gateway', x: 95, y: 120, role: 'Ingress + live WebSocket fan-out', icon: <Radio className="h-4 w-4" /> },
  { id: 'strands', label: 'Strands Agents', service: '@tool Triage', x: 265, y: 120, role: 'Hinglish NLP + cold-wave scoring', icon: <Cpu className="h-4 w-4" /> },
  { id: 'ddb', label: 'DynamoDB Lock', service: 'ConditionExpression', x: 445, y: 65, role: 'Optimistic v1->v2 atomic claims', icon: <Database className="h-4 w-4" /> },
  { id: 'sfn', label: 'Step Functions', service: 'ASL State Machine', x: 445, y: 175, role: 'Orchestrates triage -> lock -> SLA', icon: <GitBranch className="h-4 w-4" /> },
  { id: 'eb', label: 'EventBridge', service: 'SLA Watch Rule', x: 630, y: 65, role: 'Auto-reroute on driver timeout', icon: <Timer className="h-4 w-4" /> },
  { id: 'sns', label: 'Amazon SNS', service: 'Escalation Topic', x: 805, y: 65, role: 'Backup volunteer & shelter alert', icon: <Siren className="h-4 w-4" /> },
  { id: 's3', label: 'Amazon S3', service: 'SHA-256 Proof Vault', x: 805, y: 175, role: 'Immutable relief handover receipt', icon: <HardDrive className="h-4 w-4" /> }
];

const EDGES: Array<{ from: string; to: string; id: string; highlightOn?: string[] }> = [
  { id: 'e1', from: 'apigw', to: 'strands' },
  { id: 'e2', from: 'strands', to: 'ddb' },
  { id: 'e3', from: 'strands', to: 'sfn' },
  { id: 'e4', from: 'ddb', to: 'eb' },
  { id: 'e5', from: 'sfn', to: 'eb' },
  { id: 'e6', from: 'eb', to: 'sns', highlightOn: ['ESCALATED_REROUTED', 'UNASSIGNED'] },
  { id: 'e7', from: 'sfn', to: 's3', highlightOn: ['DELIVERED'] }
];

export const AwsArchitectureGraph: React.FC<AwsArchitectureGraphProps> = ({ selectedIncident }) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('strands');

  const nodeState = useMemo(() => {
    const map: Record<string, 'idle' | 'active' | 'done' | 'warn'> = {};
    for (const n of NODES) map[n.id] = 'idle';
    if (!selectedIncident) return map;

    map.apigw = 'done';
    map.strands = 'done';
    map.ddb = 'done';
    map.sfn = selectedIncident.status === 'DELIVERED' ? 'done' : 'active';
    map.eb =
      selectedIncident.escalationCount > 0
        ? 'warn'
        : selectedIncident.status === 'DISPATCHED'
          ? 'active'
          : 'done';
    map.sns = selectedIncident.escalationCount > 0 ? 'warn' : 'idle';
    map.s3 = selectedIncident.status === 'DELIVERED' ? 'done' : 'idle';
    return map;
  }, [selectedIncident]);

  const activeNode = NODES.find((n) => n.id === selectedNodeId) ?? NODES[0];

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="ws-surface overflow-hidden rounded-2xl p-5"
      aria-label="Interactive AWS Workflow Node Graph"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-semibold text-[var(--ws-text)]">
            Live AWS Serverless + Strands Topology Graph
          </h2>
          <p className="text-xs text-[var(--ws-text-muted)]">
            Animated dataflow updates live as an SOS moves through Strands Agents, DynamoDB Locks, Step Functions, and S3
          </p>
        </div>
        <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
          {selectedIncident ? `${selectedIncident.incidentId} (${selectedIncident.status})` : 'Ready for telemetry'}
        </span>
      </div>

      {/* Interactive Node Canvas */}
      <div className="ws-muted-box relative overflow-x-auto rounded-xl p-3">
        <svg viewBox="0 0 900 240" className="h-[220px] min-w-[720px] w-full">
          {EDGES.map((edge) => {
            const a = NODES.find((n) => n.id === edge.from)!;
            const b = NODES.find((n) => n.id === edge.to)!;
            const x1 = a.x + 68;
            const y1 = a.y;
            const x2 = b.x - 68;
            const y2 = b.y;
            const mx = (x1 + x2) / 2;
            const d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;

            const active =
              Boolean(selectedIncident) &&
              (!edge.highlightOn ||
                edge.highlightOn.includes(selectedIncident!.status) ||
                (edge.id === 'e6' && selectedIncident!.escalationCount > 0));
            const color = edge.id === 'e6' && active ? '#ea580c' : active ? '#2563eb' : '#94a3b8';

            return (
              <g key={edge.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={color}
                  strokeOpacity={active ? 0.35 : 0.25}
                  strokeWidth={2}
                />
                {active && (
                  <>
                    <path
                      d={d}
                      fill="none"
                      stroke={color}
                      strokeWidth={2.2}
                      strokeDasharray="6 6"
                      className="route-flow"
                    />
                    <circle r="3.5" fill={color}>
                      <animateMotion dur="1.7s" repeatCount="indefinite" path={d} />
                    </circle>
                  </>
                )}
              </g>
            );
          })}

          {NODES.map((node) => {
            const st = nodeState[node.id];
            const isSel = node.id === selectedNodeId;
            const borderColor =
              st === 'done'
                ? '#10b981'
                : st === 'warn'
                  ? '#f97316'
                  : st === 'active'
                    ? '#2563eb'
                    : isSel
                      ? '#3b82f6'
                      : '#cbd5e1';
            return (
              <g
                key={node.id}
                transform={`translate(${node.x - 68}, ${node.y - 30})`}
                className="cursor-pointer"
                onClick={() => setSelectedNodeId(node.id)}
              >
                <rect
                  width="136"
                  height="60"
                  rx="12"
                  fill="var(--ws-surface)"
                  stroke={borderColor}
                  strokeWidth={isSel || st !== 'idle' ? 2 : 1}
                />
                <text
                  x="12"
                  y="24"
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="Geist, Inter, sans-serif"
                  fill="var(--ws-text)"
                >
                  {node.label}
                </text>
                <text
                  x="12"
                  y="42"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  fill="var(--ws-text-muted)"
                >
                  {node.service}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Node Inspection Bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-blue-600 dark:text-blue-400">{activeNode.icon}</span>
          <span className="font-semibold text-[var(--ws-text)]">{activeNode.label}</span>
          <span className="text-[var(--ws-text-muted)]">· {activeNode.role}</span>
        </div>
        <span className="font-mono text-[11px] uppercase text-[var(--ws-text-muted)]">
          status: <strong className="text-[var(--ws-text)]">{nodeState[activeNode.id]}</strong>
        </span>
      </div>
    </motion.section>
  );
};
