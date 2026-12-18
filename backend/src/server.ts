import http from 'http';
import cors from 'cors';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { WinterShieldWorkflowEngine } from './workflows/stepFunctionsEngine';
import { CityKey } from './types';

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const engine = new WinterShieldWorkflowEngine();

function getSnapshot() {
  return {
    type: 'SNAPSHOT',
    shelters: engine.store.listShelters(),
    units: engine.store.listUnits(),
    incidents: engine.store.listIncidents(),
    telemetry: engine.listTelemetry()
  };
}

function broadcast(payload: unknown) {
  const raw = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(raw);
    }
  }
}

engine.setCallbacks({
  onTelemetry: (ev) => broadcast({ type: 'TELEMETRY', event: ev }),
  onStateChange: () => broadcast(getSnapshot())
});

wss.on('connection', (socket) => {
  socket.send(JSON.stringify(getSnapshot()));
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'wintershield-backend' });
});

app.get('/api/state', (_req, res) => {
  res.json(getSnapshot());
});

app.post('/api/incidents', async (req, res) => {
  try {
    const { message, city, slaSeconds } = req.body as {
      message?: string;
      city?: CityKey;
      slaSeconds?: number;
    };
    if (!message || !message.trim()) {
      res.status(400).json({ error: 'SOS message is required' });
      return;
    }
    const incident = await engine.createIncidentAndDispatch(message, {
      city,
      slaSecondsOverride: typeof slaSeconds === 'number' ? slaSeconds : undefined
    });
    res.status(201).json(incident);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create incident' });
  }
});

app.post('/api/incidents/:id/ack', (req, res) => {
  try {
    const updated = engine.acknowledgeIncident(req.params.id);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to acknowledge' });
  }
});

app.post('/api/incidents/:id/deliver', async (req, res) => {
  try {
    const { notes } = (req.body || {}) as { notes?: string };
    const updated = await engine.deliverIncident(req.params.id, notes);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to complete delivery' });
  }
});

app.post('/api/incidents/:id/force-sla-timeout', async (req, res) => {
  try {
    const updated = await engine.verifyAcknowledgementOrReroute(req.params.id);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'SLA verification error' });
  }
});

app.post('/api/demo/race-condition', async (_req, res) => {
  try {
    const result = await engine.simulateConcurrentRaceCondition();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Race test failed' });
  }
});

app.post('/api/demo/fog-spike', (req, res) => {
  const { city } = (req.body || {}) as { city?: CityKey };
  engine.triggerFogSpikeEventBridge(city ?? 'pilibanga');
  res.json(getSnapshot());
});

app.post('/api/weather/sync', async (_req, res) => {
  const summary = await engine.syncLiveWeather();
  res.json({ ...summary, snapshot: getSnapshot() });
});

app.post('/api/reset', (_req, res) => {
  engine.reset();
  res.json(getSnapshot());
});

const port = Number(process.env.PORT || 4000);
server.listen(port, '127.0.0.1', () => {
  console.log(`WinterShield backend listening on http://127.0.0.1:${port}`);
});
