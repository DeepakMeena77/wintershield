from __future__ import annotations

import math
from typing import Any
from strands import tool

CITY_WEATHER_AND_NODES: dict[str, dict[str, Any]] = {
    "pilibanga": {
        "display": "Pilibanga, Rajasthan",
        "lat": 29.488,
        "lng": 74.075,
        "temp_c": 4.2,
        "fog_visibility_m": 45,
        "shelter_id": "sh-pilibanga-01",
        "shelter_name": "Pilibanga Railway Shelter Home",
        "blankets": 32,
        "beds": 18,
    },
    "delhi": {
        "display": "New Delhi NCR",
        "lat": 28.644,
        "lng": 77.216,
        "temp_c": 5.4,
        "fog_visibility_m": 65,
        "shelter_id": "sh-delhi-01",
        "shelter_name": "Kashmere Gate Night Shelter",
        "blankets": 55,
        "beds": 26,
    },
    "jaipur": {
        "display": "Jaipur, Rajasthan",
        "lat": 26.912,
        "lng": 75.787,
        "temp_c": 6.1,
        "fog_visibility_m": 110,
        "shelter_id": "sh-jaipur-01",
        "shelter_name": "Sindhi Camp Rain Basera",
        "blankets": 40,
        "beds": 22,
    },
    "lucknow": {
        "display": "Lucknow, Uttar Pradesh",
        "lat": 26.846,
        "lng": 80.946,
        "temp_c": 4.8,
        "fog_visibility_m": 55,
        "shelter_id": "sh-lucknow-01",
        "shelter_name": "Charbagh Winter Relief Hub",
        "blankets": 45,
        "beds": 24,
    },
    "patna": {
        "display": "Patna, Bihar",
        "lat": 25.594,
        "lng": 85.137,
        "temp_c": 6.5,
        "fog_visibility_m": 80,
        "shelter_id": "sh-patna-01",
        "shelter_name": "Patna Junction Shelter Node",
        "blankets": 36,
        "beds": 20,
    },
    "bhubaneswar": {
        "display": "Bhubaneswar, Odisha",
        "lat": 20.296,
        "lng": 85.824,
        "temp_c": 11.4,
        "fog_visibility_m": 220,
        "shelter_id": "sh-bbsr-01",
        "shelter_name": "Master Canteen Transit Shelter",
        "blankets": 38,
        "beds": 20,
    },
}


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


@tool
def assess_cold_wave_severity(
    temperature_c: float,
    fog_visibility_m: int,
    people_count: int,
    medical_needed: bool,
) -> dict[str, Any]:
    """Assess cold-wave & dense fog emergency severity score (0-100) and hazard tier."""
    temp_score = max(0.0, min(40.0, (15.0 - temperature_c) * 3.4))
    fog_score = 30.0 if fog_visibility_m <= 80 else (20.0 if fog_visibility_m <= 200 else 8.0)
    crowd_score = min(20.0, people_count * 1.8)
    med_score = 15.0 if medical_needed else 0.0
    total = int(min(100, round(temp_score + fog_score + crowd_score + med_score)))

    if fog_visibility_m <= 80:
        fog_hazard = "CRITICAL_DENSE_FOG"
    elif fog_visibility_m <= 200:
        fog_hazard = "MODERATE_FOG"
    else:
        fog_hazard = "LOW_FOG"

    tier = "CRITICAL" if total >= 75 else ("HIGH" if total >= 50 else "ELEVATED")
    return {
        "severityScore": total,
        "priorityTier": tier,
        "fogHazardLevel": fog_hazard,
        "slaSeconds": 18 if tier == "CRITICAL" else 25,
    }


@tool
def lookup_nearest_shelters(
    city_key: str,
    required_blankets: int,
    required_beds: int,
) -> dict[str, Any]:
    """Look up the best matching nearby winter night shelter and backup hub."""
    key = city_key.lower() if city_key.lower() in CITY_WEATHER_AND_NODES else "delhi"
    primary = CITY_WEATHER_AND_NODES[key]

    ranked = []
    for k, node in CITY_WEATHER_AND_NODES.items():
        dist = _haversine_km(primary["lat"], primary["lng"], node["lat"], node["lng"])
        ranked.append(
            {
                "cityKey": k,
                "shelterId": node["shelter_id"],
                "shelterName": node["shelter_name"],
                "distanceKm": dist,
                "availableBlankets": node["blankets"],
                "availableBeds": node["beds"],
                "canFulfill": node["blankets"] >= required_blankets and node["beds"] >= required_beds,
            }
        )
    ranked.sort(key=lambda item: item["distanceKm"])
    return {
        "primaryShelter": ranked[0],
        "backupShelter": ranked[1],
        "cityContext": {
            "display": primary["display"],
            "lat": primary["lat"],
            "lng": primary["lng"],
            "tempC": primary["temp_c"],
            "fogVisibilityM": primary["fog_visibility_m"],
        },
    }


@tool
def recommend_relief_kit(
    people_count: int,
    blankets_needed: int,
    medical_needed: bool,
    fog_hazard: str,
) -> dict[str, Any]:
    """Compute recommended winter relief payload and safety routing advice."""
    blankets = max(blankets_needed, people_count)
    thermal_packets = people_count * 2
    medical_kits = max(1, math.ceil(people_count / 5)) if medical_needed else 0
    advisory = (
        "Dense fog protocol active: enable amber beacon & step-by-step route telemetry."
        if "CRITICAL" in fog_hazard
        else "Standard cold-wave dispatch protocol."
    )
    return {
        "blanketsToDispatch": blankets,
        "bedsToReserve": people_count,
        "thermalRationPackets": thermal_packets,
        "medicalKits": medical_kits,
        "dispatchAdvisory": advisory,
    }
