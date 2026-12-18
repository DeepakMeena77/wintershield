import { CityKey, DispatchUnit, Incident, Shelter } from '../types';

export class ConditionalCheckFailedException extends Error {
  public readonly code = 'ConditionalCheckFailedException';
  constructor(message: string) {
    super(message);
    this.name = 'ConditionalCheckFailedException';
  }
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function seedShelters(): Shelter[] {
  return [
    {
      shelterId: 'sh-pilibanga-01',
      cityKey: 'pilibanga',
      cityDisplay: 'Pilibanga, Rajasthan',
      name: 'Pilibanga Railway Shelter Home',
      lat: 29.488,
      lng: 74.075,
      tempC: 4.2,
      fogVisibilityM: 45,
      totalBlankets: 40,
      availableBlankets: 32,
      totalBeds: 22,
      availableBeds: 18,
      version: 1
    },
    {
      shelterId: 'sh-delhi-01',
      cityKey: 'delhi',
      cityDisplay: 'New Delhi NCR',
      name: 'Kashmere Gate Night Shelter',
      lat: 28.644,
      lng: 77.216,
      tempC: 5.4,
      fogVisibilityM: 65,
      totalBlankets: 70,
      availableBlankets: 55,
      totalBeds: 34,
      availableBeds: 26,
      version: 1
    },
    {
      shelterId: 'sh-jaipur-01',
      cityKey: 'jaipur',
      cityDisplay: 'Jaipur, Rajasthan',
      name: 'Sindhi Camp Rain Basera',
      lat: 26.912,
      lng: 75.787,
      tempC: 6.1,
      fogVisibilityM: 110,
      totalBlankets: 48,
      availableBlankets: 40,
      totalBeds: 25,
      availableBeds: 22,
      version: 1
    },
    {
      shelterId: 'sh-lucknow-01',
      cityKey: 'lucknow',
      cityDisplay: 'Lucknow, UP',
      name: 'Charbagh Winter Relief Hub',
      lat: 26.846,
      lng: 80.946,
      tempC: 4.8,
      fogVisibilityM: 55,
      totalBlankets: 55,
      availableBlankets: 45,
      totalBeds: 28,
      availableBeds: 24,
      version: 1
    },
    {
      shelterId: 'sh-patna-01',
      cityKey: 'patna',
      cityDisplay: 'Patna, Bihar',
      name: 'Patna Junction Shelter Node',
      lat: 25.594,
      lng: 85.137,
      tempC: 6.5,
      fogVisibilityM: 80,
      totalBlankets: 45,
      availableBlankets: 36,
      totalBeds: 24,
      availableBeds: 20,
      version: 1
    },
    {
      shelterId: 'sh-bbsr-01',
      cityKey: 'bhubaneswar',
      cityDisplay: 'Bhubaneswar, Odisha',
      name: 'Master Canteen Transit Shelter',
      lat: 20.296,
      lng: 85.824,
      tempC: 11.4,
      fogVisibilityM: 220,
      totalBlankets: 44,
      availableBlankets: 38,
      totalBeds: 25,
      availableBeds: 20,
      version: 1
    }
  ];
}

function seedUnits(): DispatchUnit[] {
  return [
    { unitId: 'unit-pb-01', callSign: 'PB-Alpha Van', cityKey: 'pilibanga', lat: 29.495, lng: 74.082, status: 'IDLE', activeIncidentId: null, completedDispatches: 3, version: 1 },
    { unitId: 'unit-pb-02', callSign: 'PB-Backup Bike', cityKey: 'pilibanga', lat: 29.476, lng: 74.064, status: 'IDLE', activeIncidentId: null, completedDispatches: 1, version: 1 },
    { unitId: 'unit-dl-01', callSign: 'DL-Yamuna Van', cityKey: 'delhi', lat: 28.651, lng: 77.228, status: 'IDLE', activeIncidentId: null, completedDispatches: 5, version: 1 },
    { unitId: 'unit-dl-02', callSign: 'DL-North Relief', cityKey: 'delhi', lat: 28.636, lng: 77.204, status: 'IDLE', activeIncidentId: null, completedDispatches: 2, version: 1 },
    { unitId: 'unit-jp-01', callSign: 'JP-PinkCity Van', cityKey: 'jaipur', lat: 26.919, lng: 75.792, status: 'IDLE', activeIncidentId: null, completedDispatches: 2, version: 1 },
    { unitId: 'unit-lk-01', callSign: 'LK-Gomti Van', cityKey: 'lucknow', lat: 26.854, lng: 80.952, status: 'IDLE', activeIncidentId: null, completedDispatches: 4, version: 1 },
    { unitId: 'unit-pt-01', callSign: 'PT-Ganga Van', cityKey: 'patna', lat: 25.602, lng: 85.142, status: 'IDLE', activeIncidentId: null, completedDispatches: 2, version: 1 },
    { unitId: 'unit-bb-01', callSign: 'BB-Kalinga Van', cityKey: 'bhubaneswar', lat: 20.302, lng: 85.831, status: 'IDLE', activeIncidentId: null, completedDispatches: 3, version: 1 },
    { unitId: 'unit-bb-02', callSign: 'BB-Transit Backup', cityKey: 'bhubaneswar', lat: 20.289, lng: 85.819, status: 'IDLE', activeIncidentId: null, completedDispatches: 1, version: 1 }
  ];
}

/**
 * In-memory DynamoDB-semantics store supporting ConditionExpression optimistic locking.
 * In AWS_MODE=cloud, operations map 1:1 to @aws-sdk/lib-dynamodb UpdateCommand conditions.
 */
export class DynamoTableStore {
  private shelters = new Map<string, Shelter>();
  private units = new Map<string, DispatchUnit>();
  private incidents = new Map<string, Incident>();

  constructor() {
    this.reset();
  }

  reset(): void {
    this.shelters.clear();
    this.units.clear();
    this.incidents.clear();
    for (const s of seedShelters()) this.shelters.set(s.shelterId, { ...s });
    for (const u of seedUnits()) this.units.set(u.unitId, { ...u });
  }

  listShelters(): Shelter[] {
    return Array.from(this.shelters.values()).map((s) => ({ ...s }));
  }

  getShelter(shelterId: string): Shelter | undefined {
    const s = this.shelters.get(shelterId);
    return s ? { ...s } : undefined;
  }

  listUnits(): DispatchUnit[] {
    return Array.from(this.units.values()).map((u) => ({ ...u }));
  }

  getUnit(unitId: string): DispatchUnit | undefined {
    const u = this.units.get(unitId);
    return u ? { ...u } : undefined;
  }

  listIncidents(): Incident[] {
    return Array.from(this.incidents.values())
      .map((i) => structuredClone(i))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getIncident(incidentId: string): Incident | undefined {
    const i = this.incidents.get(incidentId);
    return i ? structuredClone(i) : undefined;
  }

  putIncident(incident: Incident): void {
    if (this.incidents.has(incident.incidentId)) {
      throw new ConditionalCheckFailedException(
        `attribute_not_exists(incidentId) failed for ${incident.incidentId}`
      );
    }
    this.incidents.set(incident.incidentId, structuredClone(incident));
  }

  saveIncident(incident: Incident): void {
    this.incidents.set(incident.incidentId, structuredClone(incident));
  }

  /**
   * Mirrors DynamoDB UpdateCommand with ConditionExpression:
   * version = :expectedVersion AND availableBlankets >= :blankets AND availableBeds >= :beds
   */
  reserveShelterInventoryAtomic(
    shelterId: string,
    blankets: number,
    beds: number,
    expectedVersion: number
  ): Shelter {
    const current = this.shelters.get(shelterId);
    if (!current) {
      throw new Error(`Shelter not found: ${shelterId}`);
    }
    if (current.version !== expectedVersion) {
      throw new ConditionalCheckFailedException(
        `Shelter ${shelterId} optimistic lock mismatch (expected v${expectedVersion}, actual v${current.version})`
      );
    }
    const reservedBlankets = Math.min(blankets, current.availableBlankets);
    const reservedBeds = Math.min(beds, current.availableBeds);
    const updated: Shelter = {
      ...current,
      availableBlankets: current.availableBlankets - reservedBlankets,
      availableBeds: current.availableBeds - reservedBeds,
      version: current.version + 1
    };
    this.shelters.set(shelterId, updated);
    return { ...updated };
  }

  /**
   * Mirrors DynamoDB UpdateCommand with ConditionExpression:
   * attribute_not_exists(activeIncidentId) AND version = :expectedVersion
   */
  claimUnitAtomic(unitId: string, incidentId: string, expectedVersion: number): DispatchUnit {
    const current = this.units.get(unitId);
    if (!current) {
      throw new Error(`Unit not found: ${unitId}`);
    }
    if (current.activeIncidentId !== null || current.status !== 'IDLE' || current.version !== expectedVersion) {
      throw new ConditionalCheckFailedException(
        `Unit ${unitId} lock rejected (status=${current.status}, activeIncident=${current.activeIncidentId}, v=${current.version} != expected v${expectedVersion})`
      );
    }
    const updated: DispatchUnit = {
      ...current,
      status: 'DISPATCHED',
      activeIncidentId: incidentId,
      version: current.version + 1
    };
    this.units.set(unitId, updated);
    return { ...updated };
  }

  /**
   * Mirrors DynamoDB ConditionExpression on Incident assignment lock so concurrent
   * dispatch claims cannot assign two units to the same incident.
   */
  claimIncidentAssignmentLock(incidentId: string, unitId: string, callSign: string, expectedVersion: number): Incident {
    const current = this.incidents.get(incidentId);
    if (!current) {
      throw new Error(`Incident not found: ${incidentId}`);
    }
    if (current.assignedUnitId !== null || current.version !== expectedVersion) {
      throw new ConditionalCheckFailedException(
        `Incident ${incidentId} already locked by ${current.assignedUnitId} (v${current.version} != expected v${expectedVersion})`
      );
    }
    const updated: Incident = {
      ...structuredClone(current),
      assignedUnitId: unitId,
      assignedUnitCallSign: callSign,
      status: 'DISPATCHED',
      version: current.version + 1
    };
    this.incidents.set(incidentId, updated);
    return structuredClone(updated);
  }

  updateUnit(unit: DispatchUnit): void {
    this.units.set(unit.unitId, { ...unit });
  }

  updateShelter(shelter: Shelter): void {
    this.shelters.set(shelter.shelterId, { ...shelter });
  }

  findClosestIdleUnits(lat: number, lng: number, excludeUnitIds: Set<string> = new Set()): DispatchUnit[] {
    return this.listUnits()
      .filter((u) => u.status === 'IDLE' && u.activeIncidentId === null && !excludeUnitIds.has(u.unitId))
      .sort((a, b) => haversineKm(lat, lng, a.lat, a.lng) - haversineKm(lat, lng, b.lat, b.lng));
  }

  triggerFogSpike(cityKey: CityKey, newVisibilityM = 35): Shelter | undefined {
    for (const s of this.shelters.values()) {
      if (s.cityKey === cityKey) {
        s.fogVisibilityM = newVisibilityM;
        s.tempC = Math.max(2.1, Number((s.tempC - 1.5).toFixed(1)));
        s.weatherSource = 'cold-wave-drill';
        s.weatherUpdatedAt = new Date().toISOString();
        s.version += 1;
        return { ...s };
      }
    }
    return undefined;
  }

  updateShelterWeather(
    shelterId: string,
    tempC: number,
    fogVisibilityM: number,
    source: 'open-meteo-live' | 'cold-wave-drill'
  ): Shelter | undefined {
    const s = this.shelters.get(shelterId);
    if (!s) return undefined;
    s.tempC = Number(tempC.toFixed(1));
    s.fogVisibilityM = Math.max(20, Math.round(fogVisibilityM));
    s.weatherSource = source;
    s.weatherUpdatedAt = new Date().toISOString();
    s.version += 1;
    return { ...s };
  }
}
