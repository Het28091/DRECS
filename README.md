<p align="center"><img src="client/public/drecs-180.png" width="76" alt="DRECS shield"></p>

# DRECS · Disaster Response & Emergency Coordination System

DRECS connects residents who report incidents, volunteers who offer help and management teams who coordinate the response. A single report can lead to a private conversation, an occupancy update or a shipment of supplies. Each has its own record and status.

[Run the demo](#run-the-demo) · [Workflows](#how-coordination-works) · [Architecture](#architecture) · [Technology stack](#technology-stack) · [API](docs/API.md) · [Security](docs/SECURITY_OPERATIONS.md)

![DRECS emergency map showing three simulated incidents, one shelter and nearby services within a two-kilometre search radius](docs/images/map.png)

*The emergency map combines simulated reports and shelter data with mapped services. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).*

> **Scope**
>
> This is a college demonstration for local use with sample records. DRECS does not dispatch emergency services. A map marker cannot confirm that a facility is open, staffed or reachable.

## Run the demo

The quickest way to explore DRECS uses the real application API and a temporary MongoDB replica set. It starts with three flood reports, a help offer, a shelter, a depot and a water shortage. It needs Node.js 24, npm and internet access for the first install. The assistant is optional.

```sh
git clone https://github.com/Het28091/DRECS.git
cd DRECS
npm --prefix server ci
npm --prefix client ci
```

Open two terminals at the repository root and keep both processes running.

| Terminal | Command | Service |
| --- | --- | --- |
| 1 | `npm --prefix server run preview` | API and disposable replica set on port 5000 |
| 2 | `npm --prefix client run dev` | Next.js on port 3000 |

Open [localhost:3000](http://localhost:3000/login). Sign in as **`authority@example.test`** with **`Preview123!`**. Open **Shelter supplies**, select the seeded shelter and choose **Find stock / send supplies**. The shelter needs 2,000 bottles. The depot has 100 available. Sending those 100 and recording their receipt demonstrates how the system tracks a partial delivery.

Use [the other preview accounts](docs/DEMO.md#disposable-demonstration) to try both sides of a private conversation. Type `stop` in the API terminal to discard the fixture. It also shuts down after 30 minutes. The first run may take longer while MongoDB downloads.

## How coordination works

### Incident reporting and volunteer assistance

![Management dashboard with incident severity, review state, locations and filters](docs/images/dashboard.png)

1. **Report.** A citizen or volunteer enters the incident details and selects a location by device position, address search or a map pin. The API checks the coordinates and limits each account to five reports per UTC day.
2. **Verify.** Management decides whether to publish the report. Until approval, only management and the reporter can see it. Other members receive a category-based summary and approximate location. Private notes, reporter identity, images and the exact address stay restricted.
3. **Coordinate.** A help offer immediately shares availability, skills and contact details with management. Each participant has a separate conversation. Volunteers can revise or withdraw their offers.
4. **Resolve.** Management records the response decision and a reason. Resolution can proceed without a volunteer marking a task complete. Closed conversations remain readable, and any reopening is recorded.

| Role | Access |
| --- | --- |
| Visitor | Open [emergency contacts](http://localhost:3000/emergency) without signing in, select a country and consult official directories |
| Citizen or volunteer | Report incidents, view approved summaries, offer help and read personal alerts |
| Authority | Verify reports, manage response status, coordinate volunteers and operate shelters and stock |
| Administrator | All authority workflows plus account activation and role management |

### Shelter capacity and supply accounting

A shelter records its capacity and occupancy. An active shelter becomes full when it reaches capacity. The inventory page tracks stock at the source. The shelter supplies page tracks requests, shipments and goods received at a destination. Both reference the same source lot.

![Shelter supplies showing outstanding bottled water demand and a matching depot with 100 bottles available](docs/images/supplies.png)

| Physical event | What changes |
| --- | --- |
| Reserve | Free stock falls while the goods remain at the depot. |
| Dispatch | Goods leave the depot and enter transit. |
| Receive | The shelter gains usable stock. The source has already been debited. |
| Return or damage | Unfulfilled demand reopens. Only a physical return restores source stock. |
| Distribute | The shelter's available balance decreases. |

For example, if 100 bottles leave the depot, 80 arrive and 20 are damaged, the shelter has 80 usable bottles. After distributing 30, it has **50 left**. Transactions, concurrency checks and retry keys protect these quantities when operators work simultaneously or repeat a request. [See the accounting rules and state transitions](docs/WORKFLOWS.md).

### Maps, notifications and guidance

- **Location search** uses Nominatim for explicit place searches. Nearby services can be filtered within 2, 5 or 10 km. The server uses a [bundled regional index](server/data/README.md) in Western India and an Overpass provider elsewhere. Worldwide coverage depends on available data and network access.
- **Emergency contacts** support English, Hindi and Gujarati. Users select their current country explicitly. The directory offers direct calling in 33 countries and links to the ITU directory for other regions.
- **Notifications** persist by recipient. Socket.IO signals changes and the client retrieves authorized records through the API. The notification menu supports unread counts, pop-ups and muting.
- **Disaster assistant** sends a bounded conversation to Gemini through the server. It provides short preparedness and website answers without access to private records, live dispatch or application actions.

<details>
<summary><strong>View response analytics</strong> · Incident severity, shelter occupancy, inventory and help offers</summary>

![Response analytics with shelter occupancy and charts for incident categories, severity, inventory lots and offers](docs/images/analytics.png)

The dashboard counts inventory lots separately from physical units. Adding bottles, beds and medical kits together would give an ambiguous total.

</details>

## Architecture

```mermaid
flowchart LR
  UI["Next.js client"] -->|REST + session cookie| API["Express API"]
  API --> Access["Validation and authorization"]
  Access --> Logic["Workflow and inventory rules"]
  Logic --> DB[("MongoDB replica set")]
  Logic --> Events["Socket.IO"]
  Events -->|Refresh signal| UI
  Logic --> Places["Nominatim"]
  Logic --> Services["Local facility index / Overpass"]
  Logic --> AI["Gemini API"]
  UI --> Tiles["OpenStreetMap tiles"]
```

The client handles interaction and rendering. The API authorizes each request against the current account, validates the input and applies the business rules. MongoDB transactions keep linked stock and shelter records consistent. Each production deployment is bound to a single agency database and client origin.

| Directory | Contents |
| --- | --- |
| [client/src](client/src) | Next.js routes, role-aware layouts, forms, map components, notifications and API clients |
| [server/src](server/src) | Routes, middleware, controllers, models, socket handlers and shared policy functions |
| [server/tests](server/tests) | Unit tests, integration suites and the disposable demonstration |
| [server/data](server/data) · [server/scripts](server/scripts) | Regional service directory, attribution and rebuild tools |
| [docs](docs) | Architecture, API contracts, workflows, security guidance and screenshots |

## Technology stack

| Layer | Technologies and purpose |
| --- | --- |
| Application | TypeScript, Node.js 24, Next.js 15 App Router, React 18, React DOM |
| Interface | Tailwind CSS 3, PostCSS, Autoprefixer, Lucide React, clsx and tailwind-merge |
| Data and events | Axios for HTTP, Socket.IO 4 and socket.io-client for updates, Recharts 2 for analytics |
| Maps | Leaflet 1.9, React Leaflet 4, OpenStreetMap, Nominatim, Overpass and the Geofabrik regional extract |
| API | Express 4, native fetch, dotenv, CORS and Morgan |
| Persistence | MongoDB replica sets, Mongoose 9, indexes, optimistic concurrency and multi-document transactions |
| Validation | Zod 4 and libphonenumber-js for schema and international phone checks |
| Security | Helmet, express-rate-limit, bcryptjs, jsonwebtoken, OTPAuth and Node.js crypto |
| AI | Google Gemini REST API with server-side instructions and response limits |
| Verification | Node.js test runner, strict assertions, mongodb-memory-server, TypeScript compiler and npm audit |
| Tooling | npm lockfiles, tsx, ts-node, rimraf, Git, GitHub Actions, Dependabot and CycloneDX package inventories |
| Optional data preparation | Python 3 and osmium for regenerating the facility snapshot |

Exact dependency versions are pinned in the [client lockfile](client/package-lock.json) and [server lockfile](server/package-lock.json).

## Persistent local development

Use this mode to keep records between sessions. Stop the preview first. A MongoDB replica set is required for transactions. On a fresh checkout, copy [server/.env.example](server/.env.example) to `server/.env` and [client/.env.example](client/.env.example) to `client/.env.local`. Preserve any existing configuration.

| Setting | Purpose |
| --- | --- |
| `MONGODB_URI` | A dedicated development database on a replica set |
| `JWT_SECRET` | A private random session signing key. Use a different key in every environment. |
| `CLIENT_URL` | Exact browser origin, normally `http://localhost:3000` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional server-only assistant configuration |
| `GEOCODER_URL`, `OVERPASS_URL` | Optional compatible provider endpoints |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL` | Public client endpoints. Never place credentials here. |

Run `npm --prefix server run dev` and `npm --prefix client run dev` in separate terminals.

### Local demo accounts

On the first development startup with an empty users collection, the API provisions two accounts. Existing accounts are preserved on restart. These public passwords apply only to the persistent development demo.

| Account | Email | Password |
| --- | --- | --- |
| Administrator | `admin@example.test` | `Admin@Drecs26` |
| Citizen | `test@example.test` | `Citizen@Drecs26` |

Production rejects marked demo accounts and requires invitations, verified operator enrollment and management MFA. See [security operations](docs/SECURITY_OPERATIONS.md) before configuring a separate deployment.

## Verification

Run these commands from the repository root after installing both packages.

```sh
npm --prefix server test
npm --prefix server run test:integration
npm --prefix server run build
npm --prefix client run build
npm --prefix server audit
npm --prefix client audit
```

The test suites cover role and ownership checks, session revocation, one-time codes, incident privacy, stock conservation, concurrent writes, retries and provider failures. The [security workflow](.github/workflows/security.yml) runs checks on pushes and pull requests. Production acceptance also requires independent security review, backup restoration, load testing and monitoring verification.

## Documentation

| For | Guide |
| --- | --- |
| Demonstrating the project | [Sample accounts and walkthrough](docs/DEMO.md) · [Interface](docs/INTERFACE.md) |
| Understanding the design | [Architecture and models](docs/ARCHITECTURE.md) · [Business rules](docs/WORKFLOWS.md) |
| Developing integrations | [API reference](docs/API.md) · [Source guide](docs/SOURCE_GUIDE.md) |
| Reviewing risks | [Security controls](docs/SECURITY.md) · [Operations and remaining risks](docs/SECURITY_OPERATIONS.md) · [Initial assessment](docs/SECURITY_REVIEW.md) |

The included regional facility database is distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [data provenance and refresh instructions](server/data/README.md) for the source, timestamp and limitations.
