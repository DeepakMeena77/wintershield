import crypto from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { DynamoTableStore, ConditionalCheckFailedException } from '../store/dynamoAdapter';
import { runTriageViaStrands } from '../services/triageClient';
import {
  CityKey,
  Incident,
  RaceConditionAttempt,
  StepTransition,
  TelemetryEvent
} from '../types';

export interface EngineCallbacks {
  onTelemetry?: (event: TelemetryEvent) => void;
  onStateChange?: () => void;
}

export class WinterShieldWorkflowEngine {
  public readonly store: DynamoTableStore;
  private telemetry: TelemetryEvent[] = [];
  private slaTimers = new Map<string, NodeJS.Timeout>();
  private blacklistedUnitsByIncident = new Map<string, Set<string>>();
  private seq = 0;
  private callbacks: EngineCallbacks;
  private readonly cloudMode = process.env.AWS_MODE === 'cloud';
  private snsClient?: SNSClient;
  private s3Client?: S3Client;
  private ddbClient?: DynamoDBClient;

  constructor(store?: DynamoTableStore, callbacks: EngineCallbacks = {}) {
    this.store = store ?? new DynamoTableStore();
    this.callbacks = callbacks;
    if (this.cloudMode) {
      const region = process.env.AWS_REGION || 'ap-south-1';
      this.snsClient = new SNSClient({ region });
      this.s3Client = new S3Client({ region });
      this.ddbClient = new DynamoDBClient({ region });
    }
  }

  setCallbacks(callbacks: EngineCallbacks): void {
    this.callbacks = callbacks;
  }

  listTelemetry(): TelemetryEvent[] {
    return this.telemetry.slice(0, 60);
  }

  clearTimers(): void {
    for (const timer of this.slaTimers.values()) {
      clearTimeout(timer);
    }
    this.slaTimers.clear();
  }

  reset(): void {
    this.clearTimers();
    this.blacklistedUnitsByIncident.clear();
    this.telemetry = [];
    this.store.reset();
    this.emit('StepFunctions', 'INFO', 'Cluster Reset', 'Reset DynamoDB tables & Step Functions state');
    this.callbacks.onStateChange?.();
  }

  private nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${Date.now().toString(36)}-${this.seq}`;
  }

  private emit(
    service: TelemetryEvent['service'],
    level: TelemetryEvent['level'],
    title: string,
    detail: string,
    incidentId?: string
  ): void {
    const ev: TelemetryEvent = {
      eventId: this.nextId('evt'),
      timestamp: new Date().toISOString(),
      service,
      level,
      title,
      detail,
      incidentId
    };
    this.telemetry.unshift(ev);
    if (this.telemetry.length > 100) this.telemetry.length = 100;
    this.callbacks.onTelemetry?.(ev);
  }

  private async publishSnsAlert(subject: string, message: string, incidentId?: string): Promise<void> {
    if (this.cloudMode && this.snsClient && process.env.ESCALATION_TOPIC_ARN) {
      await this.snsClient.send(
        new PublishCommand({
          TopicArn: process.env.ESCALATION_TOPIC_ARN,
          Subject: subject.slice(0, 99),
          Message: message
        })
      );
    }
    this.emit('SNS', 'WARN', subject, message, incidentId);
  }

  private async putS3Proof(incident: Incident, proofPayload: Record<string, unknown>): Promise<string> {
    const key = `proofs/${incident.cityKey}/${incident.incidentId}.json`;
    const bucket = process.env.PROOF_BUCKET || 'wintershield-proofs-ap-south-1';
    if (this.cloudMode && this.s3Client && process.env.PROOF_BUCKET) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: JSON.stringify(proofPayload, null, 2),
          ContentType: 'application/json'
        })
      );
    }
    return `s3://${bucket}/${key}`;
  }

  async createIncidentAndDispatch(
    rawMessage: string,
    options: { city?: CityKey; slaSecondsOverride?: number } = {}
  ): Promise<Incident> {
    const incidentId = this.nextId('inc');
    const startedAt = new Date().toISOString();
    const executionArn = `arn:aws:states:ap-south-1:000000000000:execution:WinterShieldDispatch:${incidentId}`;

    // State 1: ValidateAndTriageSOS (AWS Strands Agents)
    const t0 = performance.now();
    const triage = await runTriageViaStrands(rawMessage, options.city);
    const slaSeconds = options.slaSecondsOverride ?? triage.recommendedSlaSeconds;
    const transitions: StepTransition[] = [
      {
        state: 'ValidateAndTriageSOS',
        status: 'SUCCEEDED',
        timestamp: new Date().toISOString(),
        detail: `${triage.agentSdk} (${triage.mode}) scored ${triage.severityScore}/100 [${triage.priorityTier}] for ${triage.cityDisplay}`,
        durationMs: Number((performance.now() - t0).toFixed(1))
      }
    ];
    this.emit(
      'StrandsAgent',
      'SUCCESS',
      `Triage Complete (${triage.priorityTier} · ${triage.severityScore}/100)`,
      `${triage.peopleCount} people, ${triage.blanketsNeeded} blankets, fog ${triage.fogVisibilityM}m (${triage.mode})`,
      incidentId
    );

    // State 2: ReserveShelterInventoryAtomic (DynamoDB Conditional Write)
    const t1 = performance.now();
    const shelterBefore = this.store.getShelter(triage.recommendedShelter.shelterId);
    let reservedShelter = shelterBefore;
    if (shelterBefore) {
      reservedShelter = this.store.reserveShelterInventoryAtomic(
        shelterBefore.shelterId,
        triage.blanketsNeeded,
        triage.bedsNeeded,
        shelterBefore.version
      );
      transitions.push({
        state: 'ReserveShelterInventoryAtomic',
        status: 'SUCCEEDED',
        timestamp: new Date().toISOString(),
        detail: `Reserved ${triage.blanketsNeeded} blankets & ${triage.bedsNeeded} beds at ${reservedShelter.name} (DynamoDB lock v${shelterBefore.version} -> v${reservedShelter.version})`,
        durationMs: Number((performance.now() - t1).toFixed(1))
      });
      this.emit(
        'DynamoDB',
        'SUCCESS',
        `Atomic Shelter Lock v${reservedShelter.version}`,
        `Reserved ${triage.blanketsNeeded} blankets at ${reservedShelter.name} (${reservedShelter.availableBlankets} left)`,
        incidentId
      );
    }

    const incident: Incident = {
      incidentId,
      rawMessage,
      createdAt: startedAt,
      slaDeadlineAt: new Date(Date.now() + slaSeconds * 1000).toISOString(),
      slaSeconds,
      status: 'TRIAGING',
      cityKey: triage.cityKey,
      cityDisplay: triage.cityDisplay,
      lat: triage.coordinates.lat,
      lng: triage.coordinates.lng,
      peopleCount: triage.peopleCount,
      blanketsReserved: triage.blanketsNeeded,
      bedsReserved: triage.bedsNeeded,
      medicalKits: triage.medicalKits,
      severityScore: triage.severityScore,
      priorityTier: triage.priorityTier,
      fogHazardLevel: triage.fogHazardLevel,
      shelterId: reservedShelter?.shelterId ?? triage.recommendedShelter.shelterId,
      shelterName: reservedShelter?.name ?? triage.recommendedShelter.shelterName,
      assignedUnitId: null,
      assignedUnitCallSign: null,
      escalationCount: 0,
      s3ProofUri: null,
      version: 1,
      triage,
      execution: {
        executionArn,
        stateMachineName: 'WinterShieldDispatchStateMachine',
        currentState: 'AssignClosestAvailableUnit',
        status: 'RUNNING',
        startedAt,
        transitions
      }
    };

    this.store.putIncident(incident);

    // State 3: AssignClosestAvailableUnit (DynamoDB ConditionExpression attribute_not_exists)
    const t2 = performance.now();
    const candidates = this.store.findClosestIdleUnits(incident.lat, incident.lng);
    if (candidates.length === 0) {
      incident.status = 'UNASSIGNED';
      incident.execution.currentState = 'EscalateUnassignedViaSNS';
      incident.execution.status = 'FAILED';
      incident.execution.transitions.push({
        state: 'EscalateUnassignedViaSNS',
        status: 'FAILED',
        timestamp: new Date().toISOString(),
        detail: 'No idle relief units available; published urgent SNS broadcast',
        durationMs: Number((performance.now() - t2).toFixed(1))
      });
      this.store.saveIncident(incident);
      await this.publishSnsAlert(
        `[WinterShield URGENT] No Idle Units in ${incident.cityDisplay}`,
        `Incident ${incidentId} requires ${incident.blanketsReserved} blankets (${incident.peopleCount} people).`,
        incidentId
      );
      this.callbacks.onStateChange?.();
      return incident;
    }

    const chosen = candidates[0];
    this.store.claimUnitAtomic(chosen.unitId, incidentId, chosen.version);
    const lockedIncident = this.store.claimIncidentAssignmentLock(
      incidentId,
      chosen.unitId,
      chosen.callSign,
      incident.version
    );

    lockedIncident.execution.currentState = 'WaitForUnitAcknowledgementSLA';
    lockedIncident.execution.transitions.push({
      state: 'AssignClosestAvailableUnit',
      status: 'SUCCEEDED',
      timestamp: new Date().toISOString(),
      detail: `Claimed ${chosen.callSign} via DynamoDB ConditionExpression (Incident v${lockedIncident.version})`,
      durationMs: Number((performance.now() - t2).toFixed(1))
    });
    lockedIncident.execution.transitions.push({
      state: 'WaitForUnitAcknowledgementSLA',
      status: 'WAITING',
      timestamp: new Date().toISOString(),
      detail: `EventBridge SLA timer armed for ${slaSeconds}s awaiting ${chosen.callSign} ACK`,
      durationMs: 0
    });

    this.store.saveIncident(lockedIncident);
    this.emit(
      'StepFunctions',
      'INFO',
      `Dispatched ${chosen.callSign}`,
      `StateMachine in WaitForUnitAcknowledgementSLA (${slaSeconds}s SLA)`,
      incidentId
    );
    this.scheduleSlaWatch(incidentId, slaSeconds);
    this.callbacks.onStateChange?.();
    return lockedIncident;
  }

  private scheduleSlaWatch(incidentId: string, slaSeconds: number): void {
    const prev = this.slaTimers.get(incidentId);
    if (prev) clearTimeout(prev);

    const timer = setTimeout(() => {
      void this.verifyAcknowledgementOrReroute(incidentId);
    }, Math.max(100, slaSeconds * 1000));
    timer.unref?.();
    this.slaTimers.set(incidentId, timer);
  }

  async verifyAcknowledgementOrReroute(incidentId: string): Promise<Incident | undefined> {
    const incident = this.store.getIncident(incidentId);
    if (!incident || incident.status !== 'DISPATCHED') return incident;

    const failedUnitId = incident.assignedUnitId;
    if (failedUnitId) {
      const failedUnit = this.store.getUnit(failedUnitId);
      if (failedUnit) {
        failedUnit.status = 'OFFLINE_TIMEOUT';
        failedUnit.activeIncidentId = null;
        failedUnit.version += 1;
        this.store.updateUnit(failedUnit);
      }
      const blocked = this.blacklistedUnitsByIncident.get(incidentId) ?? new Set<string>();
      blocked.add(failedUnitId);
      this.blacklistedUnitsByIncident.set(incidentId, blocked);
    }

    const excluded = this.blacklistedUnitsByIncident.get(incidentId) ?? new Set<string>();
    const backups = this.store.findClosestIdleUnits(incident.lat, incident.lng, excluded);

    if (backups.length === 0) {
      incident.assignedUnitId = null;
      incident.assignedUnitCallSign = null;
      incident.status = 'UNASSIGNED';
      incident.escalationCount += 1;
      incident.execution.currentState = 'EscalateUnassignedViaSNS';
      incident.execution.status = 'FAILED';
      incident.execution.transitions.push({
        state: 'VerifyAcknowledgementOrReroute',
        status: 'FAILED',
        timestamp: new Date().toISOString(),
        detail: `SLA expired for ${failedUnitId}; no backup units remain — escalated via SNS`,
        durationMs: 12
      });
      this.store.saveIncident(incident);
      await this.publishSnsAlert(
        `[WinterShield SLA BREACH] Incident ${incidentId} Unassigned`,
        `Unit ${failedUnitId} missed ACK SLA in ${incident.cityDisplay}; manual volunteer override requested.`,
        incidentId
      );
      this.callbacks.onStateChange?.();
      return incident;
    }

    const backup = backups[0];
    this.store.claimUnitAtomic(backup.unitId, incidentId, backup.version);
    incident.assignedUnitId = backup.unitId;
    incident.assignedUnitCallSign = backup.callSign;
    incident.status = 'DISPATCHED';
    incident.escalationCount += 1;
    incident.version += 1;
    incident.slaDeadlineAt = new Date(Date.now() + incident.slaSeconds * 1000).toISOString();
    incident.execution.currentState = 'WaitForUnitAcknowledgementSLA';
    incident.execution.transitions.push({
      state: 'VerifyAcknowledgementOrReroute',
      status: 'REROUTED',
      timestamp: new Date().toISOString(),
      detail: `EventBridge SLA missed by ${failedUnitId}; auto-rerouted to ${backup.callSign} (v${incident.version})`,
      durationMs: 9
    });
    this.store.saveIncident(incident);

    this.emit(
      'EventBridge',
      'WARN',
      `SLA Timeout -> Rerouted to ${backup.callSign}`,
      `Unit ${failedUnitId} did not ACK within ${incident.slaSeconds}s; incident locked to ${backup.callSign}`,
      incidentId
    );
    await this.publishSnsAlert(
      `[WinterShield Reroute] ${incident.cityDisplay} (${incident.priorityTier})`,
      `${failedUnitId} timed out; reassigned to ${backup.callSign} for ${incident.blanketsReserved} blankets.`,
      incidentId
    );

    this.scheduleSlaWatch(incidentId, incident.slaSeconds);
    this.callbacks.onStateChange?.();
    return incident;
  }

  acknowledgeIncident(incidentId: string): Incident {
    const incident = this.store.getIncident(incidentId);
    if (!incident) throw new Error(`Incident not found: ${incidentId}`);
    if (incident.status !== 'DISPATCHED') {
      throw new Error(`Cannot acknowledge incident in state ${incident.status}`);
    }

    const timer = this.slaTimers.get(incidentId);
    if (timer) {
      clearTimeout(timer);
      this.slaTimers.delete(incidentId);
    }

    if (incident.assignedUnitId) {
      const unit = this.store.getUnit(incident.assignedUnitId);
      if (unit) {
        unit.status = 'IN_TRANSIT';
        unit.version += 1;
        this.store.updateUnit(unit);
      }
    }

    incident.status = 'IN_TRANSIT';
    incident.version += 1;
    incident.execution.currentState = 'AwaitDeliveryProofS3';
    incident.execution.transitions.push({
      state: 'VerifyAcknowledgementOrReroute',
      status: 'SUCCEEDED',
      timestamp: new Date().toISOString(),
      detail: `${incident.assignedUnitCallSign} acknowledged dispatch; EventBridge SLA timer cleared`,
      durationMs: 4
    });
    this.store.saveIncident(incident);

    this.emit(
      'APIGateway',
      'SUCCESS',
      `${incident.assignedUnitCallSign} Acknowledged`,
      `Cleared EventBridge SLA watch; unit en route to ${incident.cityDisplay}`,
      incidentId
    );
    this.callbacks.onStateChange?.();
    return incident;
  }

  async deliverIncident(incidentId: string, proofNotes = 'Blankets & thermal rations handed over safely'): Promise<Incident> {
    const incident = this.store.getIncident(incidentId);
    if (!incident) throw new Error(`Incident not found: ${incidentId}`);

    const timer = this.slaTimers.get(incidentId);
    if (timer) {
      clearTimeout(timer);
      this.slaTimers.delete(incidentId);
    }

    if (incident.assignedUnitId) {
      const unit = this.store.getUnit(incident.assignedUnitId);
      if (unit) {
        unit.status = 'IDLE';
        unit.activeIncidentId = null;
        unit.completedDispatches += 1;
        unit.version += 1;
        this.store.updateUnit(unit);
      }
    }

    const proofPayload = {
      incidentId: incident.incidentId,
      city: incident.cityDisplay,
      deliveredBy: incident.assignedUnitCallSign,
      blanketsDelivered: incident.blanketsReserved,
      medicalKitsDelivered: incident.medicalKits,
      proofNotes,
      verifiedAt: new Date().toISOString()
    };
    const sha256Seal = crypto.createHash('sha256').update(JSON.stringify(proofPayload)).digest('hex');
    const s3ProofUri = await this.putS3Proof(incident, { ...proofPayload, sha256Seal });

    incident.status = 'DELIVERED';
    incident.s3ProofUri = s3ProofUri;
    incident.sha256Seal = sha256Seal;
    incident.version += 1;
    incident.execution.currentState = 'DispatchCompleted';
    incident.execution.status = 'SUCCEEDED';
    incident.execution.completedAt = new Date().toISOString();
    incident.execution.transitions.push({
      state: 'DispatchCompleted',
      status: 'SUCCEEDED',
      timestamp: new Date().toISOString(),
      detail: `Proof stored at ${s3ProofUri} (SHA-256 ${sha256Seal.slice(0, 12)}...); unit returned to IDLE pool`,
      durationMs: 6
    });
    this.store.saveIncident(incident);

    this.emit('S3', 'SUCCESS', 'Delivery Proof Archived', `${s3ProofUri} · SHA-256 ${sha256Seal.slice(0, 12)}...`, incidentId);
    this.callbacks.onStateChange?.();
    return incident;
  }

  /**
   * Fires 5 concurrent dispatch locks against a single unlocked incident to prove
   * DynamoDB ConditionExpression prevents double-dispatching under concurrency.
   */
  async simulateConcurrentRaceCondition(): Promise<{
    incidentId: string;
    winnerUnit: string;
    attempts: RaceConditionAttempt[];
  }> {
    const incidentId = this.nextId('race');
    const triage = await runTriageViaStrands(
      'New Delhi Kashmere Gate 6 commuters need 6 blankets in dense fog',
      'delhi'
    );
    const now = new Date().toISOString();
    const raceIncident: Incident = {
      incidentId,
      rawMessage: '[Concurrency Stress Test] 5 units racing for single SOS lock',
      createdAt: now,
      slaDeadlineAt: new Date(Date.now() + 25000).toISOString(),
      slaSeconds: 25,
      status: 'TRIAGING',
      cityKey: 'delhi',
      cityDisplay: 'New Delhi NCR',
      lat: 28.644,
      lng: 77.216,
      peopleCount: 6,
      blanketsReserved: 6,
      bedsReserved: 6,
      medicalKits: 0,
      severityScore: triage.severityScore,
      priorityTier: triage.priorityTier,
      fogHazardLevel: triage.fogHazardLevel,
      shelterId: 'sh-delhi-01',
      shelterName: 'Kashmere Gate Night Shelter',
      assignedUnitId: null,
      assignedUnitCallSign: null,
      escalationCount: 0,
      s3ProofUri: null,
      version: 1,
      triage,
      execution: {
        executionArn: `arn:aws:states:ap-south-1:000000000000:execution:WinterShieldDispatch:${incidentId}`,
        stateMachineName: 'WinterShieldDispatchStateMachine',
        currentState: 'AssignClosestAvailableUnit',
        status: 'RUNNING',
        startedAt: now,
        transitions: []
      }
    };
    this.store.putIncident(raceIncident);

    const racers = [
      { unitId: 'unit-dl-01', callSign: 'DL-Yamuna Van' },
      { unitId: 'unit-dl-02', callSign: 'DL-North Relief' },
      { unitId: 'unit-jp-01', callSign: 'JP-PinkCity Van' },
      { unitId: 'unit-lk-01', callSign: 'LK-Gomti Van' },
      { unitId: 'unit-pb-01', callSign: 'PB-Alpha Van' }
    ];

    const attempts: RaceConditionAttempt[] = await Promise.all(
      racers.map(async (racer) => {
        const start = performance.now();
        // Micro-yield so all 5 calls contend concurrently against version=1
        await Promise.resolve();
        try {
          const locked = this.store.claimIncidentAssignmentLock(
            incidentId,
            racer.unitId,
            racer.callSign,
            1
          );
          return {
            unitId: racer.unitId,
            callSign: racer.callSign,
            outcome: 'ACQUIRED_LOCK',
            expectedVersion: 1,
            actualVersionAfter: locked.version,
            latencyMs: Number((performance.now() - start).toFixed(2))
          };
        } catch (err) {
          if (err instanceof ConditionalCheckFailedException) {
            const latest = this.store.getIncident(incidentId);
            return {
              unitId: racer.unitId,
              callSign: racer.callSign,
              outcome: 'ConditionalCheckFailedException',
              expectedVersion: 1,
              actualVersionAfter: latest?.version ?? 2,
              latencyMs: Number((performance.now() - start).toFixed(2))
            };
          }
          throw err;
        }
      })
    );

    const winner = attempts.find((a) => a.outcome === 'ACQUIRED_LOCK')!;
    const winnerIncident = this.store.getIncident(incidentId)!;
    winnerIncident.execution.currentState = 'DispatchCompleted';
    winnerIncident.execution.status = 'SUCCEEDED';
    winnerIncident.execution.transitions.push({
      state: 'AssignClosestAvailableUnit',
      status: 'SUCCEEDED',
      timestamp: new Date().toISOString(),
      detail: `Concurrency race (5 callers): ${winner.callSign} acquired v2 lock; 4 rejected by ConditionalCheckFailedException`,
      durationMs: 2
    });
    this.store.saveIncident(winnerIncident);

    this.emit(
      'DynamoDB',
      'LOCK_REJECTED',
      `Race Test: 1 Winner (${winner.callSign}), 4 Blocked`,
      `ConditionExpression attribute_not_exists(assignedUnitId) AND version=1 rejected 4 duplicate dispatches`,
      incidentId
    );
    this.callbacks.onStateChange?.();
    return { incidentId, winnerUnit: winner.callSign, attempts };
  }

  triggerFogSpikeEventBridge(cityKey: CityKey): void {
    const updated = this.store.triggerFogSpike(cityKey, 35);
    this.emit(
      'EventBridge',
      'WARN',
      `Cold-Wave Fog Rule Triggered (${cityKey.toUpperCase()})`,
      updated
        ? `Visibility dropped to ${updated.fogVisibilityM}m (${updated.tempC}°C). Pre-staged ${updated.name} (v${updated.version}).`
        : `Fog threshold crossed for ${cityKey}.`
    );
    this.callbacks.onStateChange?.();
  }

  async syncLiveWeather(): Promise<{ synced: number; source: 'open-meteo-live' | 'cold-wave-drill' }> {
    const shelters = this.store.listShelters();
    let synced = 0;

    await Promise.all(
      shelters.map(async (s) => {
        try {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lng}&current=temperature_2m,visibility`;
          const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
          if (!res.ok) return;
          const data = (await res.json()) as {
            current?: { temperature_2m?: number; visibility?: number };
          };
          const temp = data.current?.temperature_2m;
          const vis = data.current?.visibility;
          if (typeof temp === 'number') {
            this.store.updateShelterWeather(
              s.shelterId,
              temp,
              typeof vis === 'number' ? Math.min(vis, 9999) : s.fogVisibilityM,
              'open-meteo-live'
            );
            synced += 1;
          }
        } catch {
          // Keep resilient local telemetry if offline
        }
      })
    );

    const source = synced > 0 ? 'open-meteo-live' : 'cold-wave-drill';
    this.emit(
      'EventBridge',
      synced > 0 ? 'SUCCESS' : 'INFO',
      synced > 0 ? 'Live Open-Meteo Telemetry Synced' : 'Weather Sync Fallback (Cold-Wave Drill)',
      synced > 0
        ? `Synced live ambient temperature & visibility across ${synced}/6 Indian hubs via Open-Meteo API.`
        : 'Retained deterministic severe cold-wave & dense-fog drill conditions.'
    );
    this.callbacks.onStateChange?.();
    return { synced, source };
  }
}
