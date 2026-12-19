# WinterShield — Autonomous Cold-Wave & Fog Relief Dispatch Engine

> **Built for WeMakeDevs × AWS Winter Hacks (Dec 17–20, 2026) · Team SoloByte (`Deepak Meena`)**

**WinterShield** solves cold-wave shelter overload and dense-fog relief dispatch failures across North & East India by combining the **AWS Strands Agents SDK** (`strands-agents`) with an event-driven **AWS Serverless** architecture (**Step Functions**, **DynamoDB Conditional Writes**, **EventBridge**, **SNS**, **S3**, **API Gateway WebSockets**, and **AWS CDK**).

---

## Visual Tour

| Dual Split: Bilingual Phone + Live India Map | AWS Engine & Chaos Lab (7-Node Topology) | Impact & AWS Serverless Cost |
| :---: | :---: | :---: |
| ![Dual Split Workspace](docs/images/dual-split.png) | ![AWS Engine and Chaos Lab](docs/images/aws-topology.png) | ![Impact and AWS Cost](docs/images/impact-cost.png) |

---

## Architecture

```text
  Citizen / Volunteer SOS (Hindi / Hinglish / English)
             │
             ▼
  React + Vite Command Center  ◄── WebSockets ──►  API Gateway / Express Backend
                                                          │
                              ┌───────────────────────────┼───────────────────────────┐
                              ▼                           ▼                           ▼
                  AWS Strands Agents SDK       AWS Step Functions ASL         Amazon EventBridge
                  (Python @tool pipeline)     (Validate → Lock → Assign)      (SLA Watch & Fog Sweep)
                  - lookup_nearest_shelters               │                           │
                  - assess_cold_wave_severity             ▼                           ▼
                  - recommend_relief_kit         Amazon DynamoDB                  Amazon SNS
                  (Bedrock or Local Tools)    (Optimistic Version Locks)       (Timeout Escalation)
                                                          │
                                                          ▼
                                                     Amazon S3
                                              (Delivery Proof Archive)
```

---

## Key Features Judges Can Test Live
1. **Dual Split Command View (`EN` ↔ `हिंदी` Phone + Esri/Leaflet India Map):**
   - **Bilingual Citizen & Responder Phone (`MobileCompanion.tsx`):** Switch live between English (`EN`) and Hindi (`हिंदी`), inject SOS alerts, toggle Web Speech voice alerts, inspect field delivery instructions, and download a **`SHA-256` delivery audit seal & JSON receipt**.
   - **Interactive Cold-Wave Map (`LeafletOperationsMap.tsx`):** Built on Leaflet + Esri World Gray Canvas with animated `flyTo` pan transitions across North/East India stations and one-click **Sync Open-Meteo** (`POST /api/weather/sync`) to ingest real-time ambient/visibility telemetry.
2. **Multilingual SOS Triage via AWS Strands Agents (`agent/`):**
   Parses noisy Hindi/Hinglish/English distress messages (e.g., *"Pilibanga railway station ke bahar 8 log thand me hain, 6 kambal chahiye, dense fog"*) using three Strands `@tool` functions (`lookup_nearest_shelters`, `assess_cold_wave_severity`, `recommend_relief_kit`) supporting Amazon Bedrock or zero-cost local Strands tool execution.
3. **AWS Engine & Chaos Lab (Topology + Concurrency + Step Functions):**
   - **Interactive 7-Node AWS Topology Graph (`AwsArchitectureGraph.tsx`):** Visualizes real-time telemetry flow across Citizen SOS, Strands Agent, Step Functions, DynamoDB Atomic Locks, EventBridge SLA Timer, Amazon SNS, and S3 Audit Vault.
   - **Atomic Double-Dispatch Prevention (`DynamoDB ConditionExpression`):** Shelter blanket/bed inventory and relief unit claims use optimistic version locking (`version = :v AND attribute_not_exists(activeIncidentId)`). Click **Test DynamoDB Race Lock (5x)** to fire 5 simultaneous claims against 1 incident and watch **strictly 1 acquire the lock (`ACQUIRED_LOCK`)** while 4 fail with `ConditionalCheckFailedException`.
   - **Auto-Escalation on SLA Miss (`Step Functions` + `EventBridge` + `SNS`) & Live WebSocket Stream:** Inspect live state-machine execution transitions and filterable WebSocket telemetry as stalled units automatically reroute backup responders in dense fog.
4. **Impact & AWS Cost (`MethodAndCostView.tsx`):**
   Side-by-side **Before-vs-After** operational SLA matrix, deterministic Strands `@tool` severity formula, and a itemized **~$4.18 / mo** AWS Serverless cost model.
5. **Live AWS Cloud Deployment Ready (`infra/`):**
   Full AWS CDK TypeScript stack (`WinterShieldStack`) + Amazon States Language state machine (`infra/statemachine.asl.json`) provisioning DynamoDB tables with GSIs, Lambdas, Step Functions, EventBridge rules, SNS topic, S3 proof bucket, and HTTP API Gateway.

---

## 3-Minute Judge Demo Flow
1. **Live Telemetry & Bilingual Dispatch (`Dual Split: Phone + Map`):** Click **Sync Open-Meteo** to pull real North India winter telemetry, toggle `EN` / `हिंदी`, submit a cold-wave SOS from the mobile companion, watch Leaflet `flyTo` focus the station, and inspect/download the **`SHA-256` delivery audit JSON receipt**.
2. **AWS Architecture & Concurrency Proof (`AWS Engine & Chaos Lab`):** Show the 7-node AWS Topology Graph, fire **Test DynamoDB Race Lock (5x)** (`1 ACQUIRED_LOCK` + `4 ConditionalCheckFailedException`), and trigger an SLA miss to observe Step Functions + EventBridge rerouting in the execution inspector & WebSocket log.
3. **Engineering Impact & Serverless Economics (`Impact & AWS Cost`):** Review the Before-vs-After response SLA improvements, deterministic Strands `@tool` scoring formula, and `~$4.18 / mo` AWS bill breakdown.

---

## Quick Start (Local Demo — Zero Docker or Paid Tokens Needed)

### 1. Start the AWS Strands Agents Microservice (`:8001`)
```powershell
cd agent
.\.venv\Scripts\python.exe server.py
```

### 2. Start the AWS Backend & WebSocket Engine (`:4000`)
```powershell
cd backend
npm run dev
```

### 3. Start the React Command Center (`:5173`)
```powershell
cd frontend
npm run dev
```

Or run the included PowerShell launcher from the repo root:
```powershell
.\start-dev.ps1
```

---

## Verification & Tests
- **Strands Agent (`pytest`):** `cd agent && .\.venv\Scripts\pytest.exe -v`
- **Backend TypeScript + Step Functions / DynamoDB Concurrency (`vitest`):** `cd backend && npm run build && npm test`
- **Frontend Build (`tsc` + `vite build`):** `cd frontend && npm run build`
- **Infrastructure TypeScript (`tsc`):** `cd infra && npm run build`

---

## AWS Cloud Deployment (Optional via AWS CDK)
```powershell
cd backend && npm run build
cd ..\infra
npx cdk synth
npx cdk deploy
```

---

## Third-Party Credits & AI Disclosure
- **Open-Source Packages & AWS Tools:** AWS Strands Agents SDK (`strands-agents`), AWS CDK (`aws-cdk-lib`), AWS SDK for JavaScript v3 (`@aws-sdk/client-dynamodb`, `@aws-sdk/client-sfn`, `@aws-sdk/client-eventbridge`, `@aws-sdk/client-sns`, `@aws-sdk/client-s3`), React, Vite, Tailwind CSS, Framer Motion (`framer-motion`), Leaflet (`leaflet` + Esri World Gray Canvas / OpenStreetMap basemaps), Open-Meteo live weather API, Express, `ws`, FastAPI, Uvicorn, Vitest, Pytest, Lucide React.
- **Design System & AI Disclosure:** UI structure, typography (`Geist` + `Inter` + `JetBrains Mono`), daylight/dark elevation tokens, and accessible motion patterns follow [TypeUI](https://github.com/bergside/typeui) (`Sleek` / `Shadcn` systems) and [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) principles. Built using Google Antigravity coding assistant for scaffolding, TypeScript/Python implementation, test generation, and documentation review (per Winter Hacks Section 03 disclosure guidelines).
