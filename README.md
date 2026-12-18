# WinterShield — Autonomous Cold-Wave & Fog Relief Dispatch Engine

> **Built for WeMakeDevs × AWS Winter Hacks (Dec 17–20, 2026) · Team SoloByte (`Deepak Meena`)**

**WinterShield** solves cold-wave shelter overload and dense-fog relief dispatch failures across North & East India by combining the **AWS Strands Agents SDK** (`strands-agents`) with an event-driven **AWS Serverless** architecture (**Step Functions**, **DynamoDB Conditional Writes**, **EventBridge**, **SNS**, **S3**, **API Gateway WebSockets**, and **AWS CDK**).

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
1. **Multilingual SOS Triage via AWS Strands Agents (`agent/`):**
   Parses noisy Hindi/Hinglish/English distress messages (e.g., *"Pilibanga railway station ke bahar 8 log thand me hain, 6 kambal chahiye, dense fog"*) using three Strands `@tool` functions (`lookup_nearest_shelters`, `assess_cold_wave_severity`, `recommend_relief_kit`) supporting Amazon Bedrock or zero-cost local Strands tool execution.
2. **Atomic Double-Dispatch Prevention (`DynamoDB ConditionExpression`):**
   Shelter blanket/bed inventory and relief unit claims use optimistic version locking (`version = :v AND attribute_not_exists(activeIncidentId)`). Click **Test DynamoDB Race Lock (5x)** in the dashboard to fire 5 simultaneous claims against 1 incident and watch **strictly 1 acquire the lock** while 4 fail with `ConditionalCheckFailedException`.
3. **Auto-Escalation on SLA Miss (`Step Functions` + `EventBridge` + `SNS`):**
   If an assigned unit misses its acknowledgement window in dense fog, EventBridge triggers `VerifyAcknowledgementOrReroute`, frees the stalled unit, locks the closest backup unit, and fires an Amazon SNS alert.
4. **Live AWS Cloud Deployment Ready (`infra/`):**
   Full AWS CDK TypeScript stack (`WinterShieldStack`) + Amazon States Language state machine (`infra/statemachine.asl.json`) provisioning DynamoDB tables with GSIs, Lambdas, Step Functions, EventBridge rules, SNS topic, S3 proof bucket, and HTTP API Gateway.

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
- **Open-Source Packages & AWS Tools:** AWS Strands Agents SDK (`strands-agents`), AWS CDK (`aws-cdk-lib`), AWS SDK for JavaScript v3 (`@aws-sdk/client-dynamodb`, `@aws-sdk/client-sfn`, `@aws-sdk/client-eventbridge`, `@aws-sdk/client-sns`, `@aws-sdk/client-s3`), React, Vite, Tailwind CSS, Framer Motion (`framer-motion`), Leaflet (`leaflet` + OpenStreetMap/CARTO basemaps), Open-Meteo live weather API, Express, `ws`, FastAPI, Uvicorn, Vitest, Pytest, Lucide React.
- **Design System & AI Disclosure:** UI structure, typography (`Geist` + `Inter` + `JetBrains Mono`), daylight/dark elevation tokens, and accessible motion patterns follow [TypeUI](https://github.com/bergside/typeui) (`Sleek` / `Shadcn` systems) and [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) principles. Built using Google Antigravity coding assistant for scaffolding, TypeScript/Python implementation, test generation, and documentation review (per Winter Hacks Section 03 disclosure guidelines).
