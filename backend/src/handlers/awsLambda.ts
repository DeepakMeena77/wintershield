import { WinterShieldWorkflowEngine } from '../workflows/stepFunctionsEngine';
import { CityKey } from '../types';

const sharedEngine = new WinterShieldWorkflowEngine();

export async function apiHandler(event: {
  rawPath?: string;
  requestContext?: { http?: { method?: string } };
  body?: string;
}) {
  const method = event.requestContext?.http?.method || 'GET';
  const path = event.rawPath || '/api/state';
  if (method === 'GET' && path === '/api/state') {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shelters: sharedEngine.store.listShelters(),
        units: sharedEngine.store.listUnits(),
        incidents: sharedEngine.store.listIncidents(),
        telemetry: sharedEngine.listTelemetry()
      })
    };
  }
  if (method === 'POST' && path === '/api/incidents') {
    const parsed = event.body ? (JSON.parse(event.body) as { message: string; city?: CityKey }) : { message: '' };
    const inc = await sharedEngine.createIncidentAndDispatch(parsed.message);
    return { statusCode: 201, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inc) };
  }
  return { statusCode: 404, body: JSON.stringify({ error: 'Not found' }) };
}

export async function triageHandler(input: { message: string; city?: CityKey }) {
  const inc = await sharedEngine.createIncidentAndDispatch(input.message, { city: input.city });
  return inc.triage;
}

export async function reserveHandler(input: { shelterId: string; blankets: number; beds: number; version: number }) {
  return sharedEngine.store.reserveShelterInventoryAtomic(input.shelterId, input.blankets, input.beds, input.version);
}

export async function assignHandler(input: { incidentId: string; unitId: string; version: number }) {
  return sharedEngine.store.claimUnitAtomic(input.unitId, input.incidentId, input.version);
}

export async function verifySlaHandler(input: { incidentId: string }) {
  const updated = await sharedEngine.verifyAcknowledgementOrReroute(input.incidentId);
  return { status: updated?.escalationCount ? 'ESCALATED_REROUTED' : 'ACKNOWLEDGED', incident: updated };
}

export async function escalateHandler(input: { incidentId: string }) {
  return { escalated: true, incidentId: input.incidentId };
}

export async function fogSweepHandler(event: { city?: CityKey }) {
  sharedEngine.triggerFogSpikeEventBridge(event.city ?? 'pilibanga');
  return { swept: true };
}
