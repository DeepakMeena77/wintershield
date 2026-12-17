from __future__ import annotations

import json
import os
import re
import time
from typing import Any

from strands import Agent
from strands.models.bedrock import BedrockModel

from tools import (
    CITY_WEATHER_AND_NODES,
    assess_cold_wave_severity,
    lookup_nearest_shelters,
    recommend_relief_kit,
)

SYSTEM_PROMPT = """You are WinterShield Triage Agent, built on the AWS Strands Agents SDK.
Given an incoming Hindi/Hinglish/English winter emergency SOS report, always call your tools
to look up the nearest shelter, assess cold-wave severity, and recommend a relief kit.
Return concise JSON only."""


def _detect_city(text: str, override_city: str | None = None) -> str:
    if override_city and override_city.lower() in CITY_WEATHER_AND_NODES:
        return override_city.lower()
    lowered = text.lower()
    aliases = {
        "pilibanga": ["pilibanga", "hanumangarh"],
        "bhubaneswar": ["bhubaneswar", "bbsr", "master canteen", "isbt", "baramunda", "iiit"],
        "delhi": ["delhi", "kashmere", "anand vihar", "new delhi", "ncr"],
        "jaipur": ["jaipur", "sindhi camp"],
        "lucknow": ["lucknow", "charbagh"],
        "patna": ["patna", "junction"],
    }
    for key, terms in aliases.items():
        if any(term in lowered for term in terms):
            return key
    return "delhi"


def _extract_entities(text: str) -> dict[str, Any]:
    lowered = text.lower()

    people_match = re.search(
        r"(\d+)\s*(?:\w+\s+){0,2}(?:log|logo|people|persons|passengers|commuters|elderly|workers|bachhe|family)",
        lowered,
    )
    blanket_match = re.search(r"(\d+)\s*(?:\w+\s+){0,2}(?:kambal|blanket|blankets|razai)", lowered)

    people_count = int(people_match.group(1)) if people_match else 4
    blankets_needed = int(blanket_match.group(1)) if blanket_match else people_count

    medical_keywords = ["medical", "dawai", "medicine", "doctor", "fever", "hypothermia", "sick", "shivering", "behosh", "ambu"]
    medical_needed = any(kw in lowered for kw in medical_keywords)

    fog_keywords = ["fog", "kohra", "dhund", "visibility", "stranded"]
    explicit_fog = any(kw in lowered for kw in fog_keywords)

    landmark = text.strip()
    if len(landmark) > 85:
        landmark = landmark[:82] + "..."

    return {
        "peopleCount": max(1, min(60, people_count)),
        "blanketsNeeded": max(1, min(80, blankets_needed)),
        "medicalNeeded": medical_needed,
        "explicitFog": explicit_fog,
        "landmarkSummary": landmark,
    }


def create_bedrock_strands_agent() -> Agent:
    model_id = os.getenv("BEDROCK_MODEL_ID", "apac.anthropic.claude-3-5-sonnet-20241022-v2:0")
    region = os.getenv("AWS_REGION", "ap-south-1")
    bedrock_model = BedrockModel(model_id=model_id, region_name=region)
    return Agent(
        model=bedrock_model,
        system_prompt=SYSTEM_PROMPT,
        tools=[lookup_nearest_shelters, assess_cold_wave_severity, recommend_relief_kit],
    )


def run_strands_triage(raw_message: str, override_city: str | None = None) -> dict[str, Any]:
    """Run triage via Strands Agents SDK (Bedrock when enabled, deterministic @tool pipeline locally)."""
    started = time.perf_counter()
    tool_trace: list[dict[str, Any]] = []

    use_bedrock = os.getenv("WINTERSHIELD_USE_BEDROCK", "0") == "1"
    bedrock_output: str | None = None
    mode = "strands-local-tools"

    if use_bedrock:
        try:
            agent = create_bedrock_strands_agent()
            result = agent(f"Triage this winter SOS and call all three tools: {raw_message}")
            bedrock_output = str(result)
            mode = "strands-bedrock"
        except Exception as exc:  # fallback cleanly if AWS Bedrock permissions/creds are unavailable
            tool_trace.append({"tool": "BedrockModel", "status": "fallback_to_local_tools", "reason": str(exc)})

    city_key = _detect_city(raw_message, override_city)
    entities = _extract_entities(raw_message)

    shelter_res = lookup_nearest_shelters(
        city_key=city_key,
        required_blankets=entities["blanketsNeeded"],
        required_beds=entities["peopleCount"],
    )
    tool_trace.append({"tool": "lookup_nearest_shelters", "input": {"city_key": city_key}, "output": shelter_res})

    city_ctx = shelter_res["cityContext"]
    vis_m = min(city_ctx["fogVisibilityM"], 60) if entities["explicitFog"] else city_ctx["fogVisibilityM"]

    severity_res = assess_cold_wave_severity(
        temperature_c=city_ctx["tempC"],
        fog_visibility_m=vis_m,
        people_count=entities["peopleCount"],
        medical_needed=entities["medicalNeeded"],
    )
    tool_trace.append({"tool": "assess_cold_wave_severity", "input": {"temp_c": city_ctx["tempC"], "fog_m": vis_m}, "output": severity_res})

    kit_res = recommend_relief_kit(
        people_count=entities["peopleCount"],
        blankets_needed=entities["blanketsNeeded"],
        medical_needed=entities["medicalNeeded"],
        fog_hazard=severity_res["fogHazardLevel"],
    )
    tool_trace.append({"tool": "recommend_relief_kit", "output": kit_res})

    latency_ms = round((time.perf_counter() - started) * 1000, 2)
    return {
        "agentSdk": "aws-strands-agents",
        "mode": mode,
        "latencyMs": latency_ms,
        "cityKey": city_key,
        "cityDisplay": city_ctx["display"],
        "coordinates": {"lat": city_ctx["lat"], "lng": city_ctx["lng"]},
        "temperatureC": city_ctx["tempC"],
        "fogVisibilityM": vis_m,
        "landmarkSummary": entities["landmarkSummary"],
        "peopleCount": entities["peopleCount"],
        "blanketsNeeded": kit_res["blanketsToDispatch"],
        "bedsNeeded": kit_res["bedsToReserve"],
        "medicalNeeded": entities["medicalNeeded"],
        "medicalKits": kit_res["medicalKits"],
        "thermalRationPackets": kit_res["thermalRationPackets"],
        "severityScore": severity_res["severityScore"],
        "priorityTier": severity_res["priorityTier"],
        "fogHazardLevel": severity_res["fogHazardLevel"],
        "recommendedSlaSeconds": severity_res["slaSeconds"],
        "recommendedShelter": shelter_res["primaryShelter"],
        "backupShelter": shelter_res["backupShelter"],
        "dispatchAdvisory": kit_res["dispatchAdvisory"],
        "toolTrace": tool_trace,
        "bedrockNarrative": json.loads(bedrock_output) if bedrock_output and bedrock_output.strip().startswith("{") else bedrock_output,
    }
