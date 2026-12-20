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
git clone https://github.com/virendrarakate1973-maker/hooktrace.git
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

### Buckets Dashboard
![HookTrace Buckets Dashboard](docs/screenshots/buckets-dashboard.png)

### Event Inspector & Replay
![HookTrace Event Inspector](docs/screenshots/event-inspector.png)

### Replay Logs & Latency Metrics
![HookTrace Replay Logs](docs/screenshots/replay-logs.png)

- **Demo Video Link:** `[Add Loom / YouTube unlisted link here]`

---

## AI Development Experience (Code0)

HookTrace was reviewed and improved using the **Code0 VS Code Extension** (`frigga.code0`, powered by GitHub Copilot CLI `1.0.129`). Full prompts, findings, and verification notes are recorded in [`docs/code0-log.md`](docs/code0-log.md).

1. **SSRF Security Audit (`server/src/utils/urlSafety.js` & `urlSafety.test.js`)**
   - **How Code0 helped:** Flagged DNS rebinding (hostname-only syntax validation) as high risk and IPv6 transition prefixes (NAT64 `64:ff9b::/96`, 6to4 `2002::/16`, IPv4-compatible `::/96`) as medium risk, while verifying `redirect: 'manual'` blocks automatic redirect bypasses.
   - **Independent verification & change:** Refactored `urlSafety.js` to classify NAT64, 6to4, and IPv4-compatible IPv6 transition addresses against private IPv4 ranges, kept `allowLocal` restricted to literal loopbacks, and added 5 new regression test cases in `urlSafety.test.js`. Documented DNS rebinding as a known limitation.
   - **Outcome:** Strengthened SSRF guard with all unit and integration tests passing.

2. **MongoDB Aggregations, Indexes & TTL Review (`bucketController.js`, `WebhookEvent.js`, `ReplayAttempt.js`)**
   - **How Code0 helped:** Confirmed `listBuckets` avoids N+1 queries (1 bucket query + 2 parallel `$match`/`$group` aggregations joined via `Map`), mapped each query against compound indexes, and verified both 7-day TTL indexes (`receivedAt` / `replayedAt`).
   - **Independent verification & change:** Verified aggregated counts and average latency live against **MongoDB Atlas** (`4` buckets, `5` events, `6` replays) and confirmed the `{ count: -1 }` sort runs post-`$group`.
   - **Outcome:** Confirmed scalable query and retention design with no unnecessary indexes added.

3. **React Inspector Fetch Lifecycle & Replay UX (`client/src/components/BucketInspector.jsx`)**
   - **How Code0 helped:** Caught potential stale out-of-order responses in `loadEvents` / `loadEventDetail`, recommended optimistic replay list updates, and suggested locking the replay URL input while a request is in flight.
   - **Independent verification & change:** Added `eventsReqRef` and `detailReqRef` request sequence guards, updated `handleReplay` to prepend the returned attempt immediately into `selectedEvent.replays` (capped at 20), and disabled the replay URL input while `replaying` is true. Verified with `vite build`.
   - **Outcome:** Eliminated filter/selection race conditions and delivered instant replay feedback.
