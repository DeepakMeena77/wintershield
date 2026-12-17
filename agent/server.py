from __future__ import annotations

import os
from typing import Optional
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from tools import CITY_WEATHER_AND_NODES
from triage_agent import run_strands_triage

app = FastAPI(title="WinterShield AWS Strands Triage Agent", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class TriageRequest(BaseModel):
    message: str
    city: Optional[str] = None


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "sdk": "strands-agents"}


@app.get("/shelters")
def shelters() -> dict[str, object]:
    return {"nodes": CITY_WEATHER_AND_NODES}


@app.post("/triage")
def triage(req: TriageRequest) -> dict[str, object]:
    return run_strands_triage(req.message, req.city)


if __name__ == "__main__":
    port = int(os.getenv("AGENT_PORT", "8001"))
    uvicorn.run(app, host="127.0.0.1", port=port)
