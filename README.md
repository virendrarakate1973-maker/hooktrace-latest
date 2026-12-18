# HookTrace — Webhook Inspector & Replay Workbench

**HookTrace** is a lightweight MERN-stack developer tool that solves a common backend debugging problem: when external services (payments, GitHub, forms) send webhooks to your app, it is hard to inspect the exact incoming payload or re-send a failed request without triggering the real event again.

With HookTrace, you can create a unique capture endpoint, receive and inspect incoming HTTP requests in MongoDB, search/filter payloads, generate sample webhooks in one click, and safely **replay** saved requests to a target URL while tracking HTTP status codes and response latency.

---

## Key Features

- **Webhook Buckets Management** — Create, edit, pause/resume, and delete webhook buckets with server-computed event/replay metrics using MongoDB aggregation pipelines.
- **Dynamic Request Capture** — Capture any HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`) sent to `/api/hooks/:slug` (including subpaths), storing headers, query params, parsed JSON, raw payload, byte size, and source IP.
- **Sensitive Header Redaction** — Automatically redacts `cookie` and `proxy-authorization` headers before storing or replaying.
- **Event Inspector** — Search payloads/IPs, filter by HTTP method, toggle 5-second auto-refresh, copy endpoint URL or ready-to-run `curl` command, and inspect **Body / Headers / Query** tabs.
- **Built-In Sample Generator** — Send realistic sample events (`Payment Succeeded`, `GitHub Push`, `Contact Form`) directly from the UI to test the workflow instantly.
- **Safe Outbound Replay Engine** — Replay any saved event using Node's `fetch` + `AbortController` timeout (default 8s), hop-by-hop header stripping, `X-HookTrace-Replay: true` header tagging, and basic **SSRF protection** (blocks non-HTTP(S) schemes, embedded credentials, loopback, private IPv4/IPv6, and cloud metadata IPs).
- **Replay Logs & Latency Tracking** — View replay outcomes (`HTTP 2xx`, `StatusError`, `Timeout`, `NetworkError`), filter by success/failure, and monitor average response latency.
- **Automatic Data Retention** — MongoDB **TTL indexes** automatically expire captured events and replay logs after `EVENT_TTL_DAYS` (default: 7 days).
- **Centralized Validation & Error Handling** — Consistent `{ success, data }` / `{ success: false, message, errors }` JSON contract with proper status codes (`400`, `404`, `409`, `413`, `500`, `503`).

---

## Technologies Used

| Layer | Technology |
| :--- | :--- |
| Frontend | React 18, Vite 6, Lucide Icons, Custom CSS |
| Backend | Node.js (>= 18.17), Express.js 4, Zod |
| Database | MongoDB, Mongoose 8 (Aggregation + Compound & TTL Indexes) |
| Testing | Node.js built-in test runner (`node:test` + `node:assert/strict`) |

---

## Application Architecture

```mermaid
flowchart LR
    Sender["External App / Postman / curl"] -->|"ALL /api/hooks/:slug"| API["Express.js API"]
    UI["React + Vite Client"] <-->|"REST JSON /api/*"| API
    API <-->|"Mongoose Models & Aggregations"| DB[("MongoDB")]
    API -->|"Replay (fetch + AbortController + SSRF check)"| Target["Target HTTP(S) Endpoint"]
    Target -->|"Status + Latency (ms)"| API
```

### Project Structure

```text
hooktrace/
├── client/                     # React + Vite frontend
│   ├── src/
│   │   ├── api/client.js       # Centralized fetch wrapper & error handling
│   │   ├── components/         # Header, BucketList, BucketModal, BucketInspector, ReplayLogView, Toast, EmptyState
│   │   ├── utils/format.js     # Relative times, bytes, JSON formatting, method badges
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── vite.config.js          # Dev proxy (/api -> http://localhost:5000)
│   └── .env.example
├── server/                     # Node.js + Express + Mongoose backend
│   ├── src/
│   │   ├── config/db.js        # MongoDB connection & status helper
│   │   ├── models/             # Bucket, WebhookEvent (TTL), ReplayAttempt (TTL)
│   │   ├── controllers/        # health, bucket (aggregations), capture, event (replay/logs)
│   │   ├── routes/             # healthRoutes, bucketRoutes, hookCaptureRoutes, eventRoutes
│   │   ├── middleware/         # validate (Zod), notFound (404), errorHandler
│   │   ├── utils/              # ApiError, asyncHandler, slug, urlSafety (SSRF guard), validators
│   │   ├── app.js              # Express app factory
│   │   └── server.js           # Entry point & graceful shutdown
│   ├── tests/                  # Unit tests (no DB) + API integration tests
│   └── .env.example
├── docs/
│   ├── code0-log.md            # Code0 AI development activity log
│   └── screenshots/            # Add app screenshots here before submitting
└── README.md
```

---

## REST API Overview

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server & MongoDB connection health check |
| `GET` | `/api/buckets` | List buckets with aggregated event/replay counts |
| `POST` | `/api/buckets` | Create a new webhook bucket (`201`) |
| `GET` | `/api/buckets/:id` | Get bucket details + HTTP method breakdown |
| `PATCH` | `/api/buckets/:id` | Update bucket details or pause/resume (`isActive`) |
| `DELETE` | `/api/buckets/:id` | Delete bucket and cascade-delete its events & replays |
| `ALL` | `/api/hooks/:slug` | Capture any incoming webhook (`409` if paused, `413` if > 1 MB) |
| `GET` | `/api/buckets/:bucketId/events` | List events (`?method=POST&search=...&limit=50`) |
| `POST` | `/api/buckets/:bucketId/sample` | Generate a sample webhook (`payment_succeeded`, `github_push`, `contact_form`) |
| `GET` | `/api/events/:eventId` | Get full event payload + recent replay history |
| `DELETE` | `/api/events/:eventId` | Delete an event and its replay history |
| `POST` | `/api/events/:eventId/replay` | Replay event safely to a target URL (`AbortController` timeout) |
| `GET` | `/api/replays` | List global replay attempts (`?status=success\|failed&bucketId=...`) |

---

## Setup & Installation Instructions

### Prerequisites
- **Node.js** `>= 18.17` (includes `fetch`, `AbortController`, and `node --test`)
- **npm** `>= 9`
- **MongoDB** (local MongoDB Community Server or free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster)

### 1. Clone the Repository
```bash
git clone https://github.com/<your-username>/hooktrace.git
cd hooktrace
```

### 2. Configure & Install Backend
```bash
cd server
cp .env.example .env    # On Windows PowerShell: Copy-Item .env.example .env
# Edit .env and set MONGO_URI (local or Atlas URI)
npm install
```

### 3. Configure & Install Frontend
```bash
cd ../client
cp .env.example .env    # On Windows PowerShell: Copy-Item .env.example .env
npm install
```

---

## Running the Application

Open two terminals:

**Terminal 1 — Backend API (`http://localhost:5000`):**
```bash
cd server
npm run dev
```

**Terminal 2 — React Frontend (`http://localhost:5173`):**
```bash
cd client
npm run dev
```

Open `http://localhost:5173` in your browser. Click **New Bucket → Inspect → Send Sample** to capture and inspect your first webhook right away!

### Send a Real Test Webhook via `curl`
```bash
curl -X POST "http://localhost:5000/api/hooks/<your-bucket-slug>" \
  -H "Content-Type: application/json" \
  -H "X-Source: curl-test" \
  -d '{"event":"payment.succeeded","amount":2499,"currency":"INR"}'
```

---

## Testing & Verification

### Unit Tests (No database required)
Tests SSRF URL blocking (`urlSafety.js`), Zod validation rules (`validators.js`), and slug generation (`slug.js`):
```bash
cd server
npm run test:unit
```

### API Integration Tests (Requires MongoDB)
Tests health check, validation errors (`400`), webhook capture & query filtering, malformed ObjectId (`400`), missing bucket (`404`), SSRF replay blocking (`400`), paused bucket (`409`), and cascade deletion:
```bash
cd server
# PowerShell:
$env:TEST_MONGO_URI="mongodb://127.0.0.1:27017/hooktrace_test"; npm test
# macOS / Linux:
TEST_MONGO_URI="mongodb://127.0.0.1:27017/hooktrace_test" npm test
```

### Frontend Production Build Check
```bash
cd client
npm run build
```

---

## Known Limitations & Future Improvements

- **No authentication / multi-user workspaces** — Scoped as a single-developer workbench for this assessment.
- **Polling instead of WebSockets** — Live mode polls every 5 seconds; future versions could use Server-Sent Events (SSE) or WebSockets.
- **Basic SSRF check (no DNS pre-resolution)** — Validates URL scheme, hostnames, and literal private/metadata IPs; production deployments should also resolve DNS prior to connecting to prevent DNS rebinding attacks.
- **Payload size cap** — Requests larger than `1 MB` are rejected with HTTP `413`.
- **Single-page event cap** — Inspector lists up to the 100 most recent matching events; cursor-based pagination can be added for higher volumes.

---

## Screenshots & Demo

> Add 3–4 screenshots under `docs/screenshots/` and link them here before final submission:
> - `docs/screenshots/buckets-dashboard.png` — Buckets dashboard & KPIs
> - `docs/screenshots/event-inspector.png` — Event inspector & JSON payload view
> - `docs/screenshots/replay-logs.png` — Replay logs & latency metrics
> - Demo Video Link: `[Add Loom / YouTube unlisted link here]`

---

## AI Development Experience (Code0)

> Fill this section using your **real** Code0 VS Code Extension (`frigga.code0`) sessions recorded in [`docs/code0-log.md`](docs/code0-log.md).

Document **3–5 specific tasks** covering:
1. **Task / Prompt**
2. **How Code0 helped**
3. **What I independently verified & changed**
4. **Final outcome**
