import { CityKey, StrandsTriageOutput } from '../types';

const FALLBACK_NODES: Record<
  CityKey,
  { display: string; lat: number; lng: number; tempC: number; fogM: number; shelterId: string; shelterName: string }
> = {
  pilibanga: {
    display: 'Pilibanga, Rajasthan',
    lat: 29.488,
    lng: 74.075,
    tempC: 4.2,
    fogM: 45,
    shelterId: 'sh-pilibanga-01',
    shelterName: 'Pilibanga Railway Shelter Home'
  },
  delhi: {
    display: 'New Delhi NCR',
    lat: 28.644,
    lng: 77.216,
    tempC: 5.4,
    fogM: 65,
    shelterId: 'sh-delhi-01',
    shelterName: 'Kashmere Gate Night Shelter'
  },
  jaipur: {
    display: 'Jaipur, Rajasthan',
    lat: 26.912,
    lng: 75.787,
    tempC: 6.1,
    fogM: 110,
    shelterId: 'sh-jaipur-01',
    shelterName: 'Sindhi Camp Rain Basera'
  },
  lucknow: {
    display: 'Lucknow, UP',
    lat: 26.846,
    lng: 80.946,
    tempC: 4.8,
    fogM: 55,
    shelterId: 'sh-lucknow-01',
    shelterName: 'Charbagh Winter Relief Hub'
  },
  patna: {
    display: 'Patna, Bihar',
    lat: 25.594,
    lng: 85.137,
    tempC: 6.5,
    fogM: 80,
    shelterId: 'sh-patna-01',
    shelterName: 'Patna Junction Shelter Node'
  },
  bhubaneswar: {
    display: 'Bhubaneswar, Odisha',
    lat: 20.296,
    lng: 85.824,
    tempC: 11.4,
    fogM: 220,
    shelterId: 'sh-bbsr-01',
    shelterName: 'Master Canteen Transit Shelter'
  }
};

function detectCity(message: string, overrideCity?: CityKey): CityKey {
  if (overrideCity && overrideCity in FALLBACK_NODES) return overrideCity;
  const low = message.toLowerCase();
  if (low.includes('pilibanga') || low.includes('hanumangarh')) return 'pilibanga';
  if (low.includes('bhubaneswar') || low.includes('bbsr') || low.includes('isbt')) return 'bhubaneswar';
  if (low.includes('jaipur') || low.includes('sindhi')) return 'jaipur';
  if (low.includes('lucknow') || low.includes('charbagh')) return 'lucknow';
  if (low.includes('patna')) return 'patna';
  return 'delhi';
}

export function localTriageFallback(message: string, overrideCity?: CityKey): StrandsTriageOutput {
  const started = performance.now();
  const cityKey = detectCity(message, overrideCity);
  const node = FALLBACK_NODES[cityKey];
  const low = message.toLowerCase();
  const peopleMatch = low.match(/(\d+)\s*(?:\w+\s+){0,2}(?:log|logo|people|persons|passengers|commuters|workers)/);
  const blanketMatch = low.match(/(\d+)\s*(?:\w+\s+){0,2}(?:kambal|blanket|blankets|razai)/);

  const peopleCount = peopleMatch ? Math.max(1, Number(peopleMatch[1])) : 4;
  const blanketsNeeded = Math.max(peopleCount, blanketMatch ? Number(blanketMatch[1]) : peopleCount);
  const medicalNeeded = /(medical|dawai|medicine|doctor|fever|hypothermia|sick|shivering)/.test(low);
  const fogMentioned = /(fog|kohra|dhund|visibility|stranded)/.test(low);
  const fogVisibilityM = fogMentioned ? Math.min(node.fogM, 60) : node.fogM;

  const tempScore = Math.max(0, Math.min(40, (15 - node.tempC) * 3.4));
  const fogScore = fogVisibilityM <= 80 ? 30 : fogVisibilityM <= 200 ? 20 : 8;
  const crowdScore = Math.min(20, peopleCount * 1.8);
  const medScore = medicalNeeded ? 15 : 0;
  const severityScore = Math.min(100, Math.round(tempScore + fogScore + crowdScore + medScore));
  const priorityTier = severityScore >= 75 ? 'CRITICAL' : severityScore >= 50 ? 'HIGH' : 'ELEVATED';

  return {
    agentSdk: 'aws-strands-agents',
    mode: 'strands-ts-fallback',
    latencyMs: Number((performance.now() - started).toFixed(2)),
    cityKey,
    cityDisplay: node.display,
    coordinates: { lat: node.lat, lng: node.lng },
    temperatureC: node.tempC,
    fogVisibilityM,
    landmarkSummary: message.trim().slice(0, 85),
    peopleCount,
    blanketsNeeded,
    bedsNeeded: peopleCount,
    medicalNeeded,
    medicalKits: medicalNeeded ? Math.max(1, Math.ceil(peopleCount / 5)) : 0,
    thermalRationPackets: peopleCount * 2,
    severityScore,
    priorityTier,
    fogHazardLevel: fogVisibilityM <= 80 ? 'CRITICAL_DENSE_FOG' : fogVisibilityM <= 200 ? 'MODERATE_FOG' : 'LOW_FOG',
    recommendedSlaSeconds: priorityTier === 'CRITICAL' ? 18 : 25,
    recommendedShelter: {
      shelterId: node.shelterId,
      shelterName: node.shelterName,
      distanceKm: 0
    },
    dispatchAdvisory:
      fogVisibilityM <= 80
        ? 'Dense fog protocol active: enable amber beacon & step-by-step route telemetry.'
        : 'Standard cold-wave dispatch protocol.',
    toolTrace: [
      { tool: 'lookup_nearest_shelters', cityKey, shelterId: node.shelterId },
      { tool: 'assess_cold_wave_severity', severityScore, fogVisibilityM },
      { tool: 'recommend_relief_kit', blanketsNeeded, medicalNeeded }
    ]
  };
}

export async function runTriageViaStrands(
  message: string,
  overrideCity?: CityKey,
  agentUrl = process.env.STRANDS_AGENT_URL || 'http://127.0.0.1:8001'
): Promise<StrandsTriageOutput> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(`${agentUrl}/triage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, city: overrideCity }),
      signal: controller.signal
    });
    clearTimeout(timer);
    if (res.ok) {
      return (await res.json()) as StrandsTriageOutput;
    }
  } catch {
    // Fall back cleanly if Python Strands service is offline (e.g. isolated backend unit tests)
  }
  return localTriageFallback(message, overrideCity);
}
