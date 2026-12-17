import { afterEach, describe, expect, test } from 'vitest';
import { WinterShieldWorkflowEngine } from '../src/workflows/stepFunctionsEngine';

describe('WinterShield Step Functions + DynamoDB Dispatch Engine', () => {
  const engines: WinterShieldWorkflowEngine[] = [];

  afterEach(() => {
    for (const e of engines) e.clearTimers();
    engines.length = 0;
  });

  test('triages Hinglish SOS, locks shelter inventory atomically, and dispatches closest unit', async () => {
    const engine = new WinterShieldWorkflowEngine();
    engines.push(engine);

    const beforeShelter = engine.store.getShelter('sh-pilibanga-01')!;
    const incident = await engine.createIncidentAndDispatch(
      'Pilibanga railway station ke bahar 8 log thand me hain, 6 kambal chahiye, dense fog',
      { slaSecondsOverride: 30 }
    );

    expect(incident.cityKey).toBe('pilibanga');
    expect(incident.status).toBe('DISPATCHED');
    expect(incident.assignedUnitId).toBe('unit-pb-01');
    expect(incident.blanketsReserved).toBe(8);
    expect(incident.execution.transitions.map((t) => t.state)).toEqual([
      'ValidateAndTriageSOS',
      'ReserveShelterInventoryAtomic',
      'AssignClosestAvailableUnit',
      'WaitForUnitAcknowledgementSLA'
    ]);

    const afterShelter = engine.store.getShelter('sh-pilibanga-01')!;
    expect(afterShelter.availableBlankets).toBe(beforeShelter.availableBlankets - 8);
    expect(afterShelter.version).toBe(beforeShelter.version + 1);
  });

  test('DynamoDB ConditionExpression rejects 4 of 5 concurrent double-claim attempts', async () => {
    const engine = new WinterShieldWorkflowEngine();
    engines.push(engine);

    const race = await engine.simulateConcurrentRaceCondition();
    const winners = race.attempts.filter((a) => a.outcome === 'ACQUIRED_LOCK');
    const rejected = race.attempts.filter((a) => a.outcome === 'ConditionalCheckFailedException');

    expect(winners).toHaveLength(1);
    expect(rejected).toHaveLength(4);
  });

  test('EventBridge SLA timeout auto-reroutes to backup unit and publishes SNS escalation', async () => {
    const engine = new WinterShieldWorkflowEngine();
    engines.push(engine);

    const incident = await engine.createIncidentAndDispatch(
      'Pilibanga station 5 people need blankets',
      { slaSecondsOverride: 30 }
    );
    expect(incident.assignedUnitId).toBe('unit-pb-01');

    const rerouted = await engine.verifyAcknowledgementOrReroute(incident.incidentId);
    expect(rerouted?.assignedUnitId).toBe('unit-pb-02');
    expect(rerouted?.escalationCount).toBe(1);
    expect(engine.store.getUnit('unit-pb-01')?.status).toBe('OFFLINE_TIMEOUT');

    const snsEvents = engine.listTelemetry().filter((e) => e.service === 'SNS');
    expect(snsEvents.length).toBeGreaterThanOrEqual(1);
  });

  test('Acknowledge and S3 delivery completes Step Functions execution and frees unit', async () => {
    const engine = new WinterShieldWorkflowEngine();
    engines.push(engine);

    const incident = await engine.createIncidentAndDispatch('Bhubaneswar ISBT 4 passengers need blankets', {
      slaSecondsOverride: 30
    });
    const acked = engine.acknowledgeIncident(incident.incidentId);
    expect(acked.status).toBe('IN_TRANSIT');

    const delivered = await engine.deliverIncident(incident.incidentId, 'Handed over at gate 2');
    expect(delivered.status).toBe('DELIVERED');
    expect(delivered.s3ProofUri).toMatch(/^s3:\/\/.+\/proofs\/bhubaneswar\/inc-/);
    expect(delivered.execution.status).toBe('SUCCEEDED');
    expect(engine.store.getUnit(incident.assignedUnitId!)?.status).toBe('IDLE');
  });
});
