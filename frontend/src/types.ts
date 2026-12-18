export type CityKey = 'pilibanga' | 'delhi' | 'jaipur' | 'lucknow' | 'patna' | 'bhubaneswar';

export interface Shelter {
  shelterId: string;
  cityKey: CityKey;
  cityDisplay: string;
  name: string;
  lat: number;
  lng: number;
  tempC: number;
  fogVisibilityM: number;
  totalBlankets: number;
  availableBlankets: number;
  totalBeds: number;
  availableBeds: number;
  version: number;
  weatherSource?: 'open-meteo-live' | 'cold-wave-drill';
  weatherUpdatedAt?: string;
}

export interface DispatchUnit {
  unitId: string;
  callSign: string;
  cityKey: CityKey;
  lat: number;
  lng: number;
  status: 'IDLE' | 'DISPATCHED' | 'IN_TRANSIT' | 'OFFLINE_TIMEOUT';
  activeIncidentId: string | null;
  completedDispatches: number;
  version: number;
}

export interface StepTransition {
  state: string;
  status: 'SUCCEEDED' | 'WAITING' | 'FAILED' | 'REROUTED';
  timestamp: string;
  detail: string;
  durationMs: number;
}

export interface Incident {
  incidentId: string;
  rawMessage: string;
  createdAt: string;
  slaDeadlineAt: string;
  slaSeconds: number;
  status: 'TRIAGING' | 'DISPATCHED' | 'IN_TRANSIT' | 'ESCALATED_REROUTED' | 'DELIVERED' | 'UNASSIGNED';
  cityKey: CityKey;
  cityDisplay: string;
  lat: number;
  lng: number;
  peopleCount: number;
  blanketsReserved: number;
  bedsReserved: number;
  medicalKits: number;
  severityScore: number;
  priorityTier: 'CRITICAL' | 'HIGH' | 'ELEVATED';
  fogHazardLevel: string;
  shelterId: string;
  shelterName: string;
  assignedUnitId: string | null;
  assignedUnitCallSign: string | null;
  escalationCount: number;
  s3ProofUri: string | null;
  sha256Seal?: string | null;
  version: number;
  triage: {
    agentSdk: string;
    mode: string;
    latencyMs: number;
    dispatchAdvisory: string;
    toolTrace: Array<Record<string, unknown>>;
  };
  execution: {
    executionArn: string;
    stateMachineName: string;
    currentState: string;
    status: 'RUNNING' | 'SUCCEEDED' | 'FAILED';
    transitions: StepTransition[];
  };
}

export interface TelemetryEvent {
  eventId: string;
  timestamp: string;
  service: 'StrandsAgent' | 'StepFunctions' | 'DynamoDB' | 'EventBridge' | 'SNS' | 'S3' | 'APIGateway';
  level: 'INFO' | 'SUCCESS' | 'WARN' | 'LOCK_REJECTED';
  title: string;
  detail: string;
  incidentId?: string;
}

export interface RaceConditionResult {
  incidentId: string;
  winnerUnit: string;
  attempts: Array<{
    unitId: string;
    callSign: string;
    outcome: 'ACQUIRED_LOCK' | 'ConditionalCheckFailedException';
    expectedVersion: number;
    actualVersionAfter: number;
    latencyMs: number;
  }>;
}
