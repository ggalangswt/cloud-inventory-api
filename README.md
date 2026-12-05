# Cloud Inventory Management System

An equipment inventory dashboard for a student organization. React and the
Express REST API share one origin, backed by MySQL. This individual Cloud
Computing final project follows Track A: Amazon EC2 and Amazon RDS for MySQL.

**Deployment verified on 5 December 2026:** application revision
[`e56a81640be2f23f5c7b9558a86d4be263d72dc2`](https://github.com/ggalangswt/cloud-inventory-api/tree/e56a81640be2f23f5c7b9558a86d4be263d72dc2).
This is the application tested on EC2. Later documentation-only revisions are
not additional deployed/tested application releases. Availability depends on the
foreground process, SSH tunnel and lab resources; no permanent live URL is promised.

## Features and stack

- Add, list, edit and delete equipment, with validation and delete confirmation.
- Name search, category/condition filters and deterministic server-side sorting.
- Duplicate identity protection: normalized name + category + condition, with
  HTTP 409 instead of automatic stock merging.
- Five global summaries: inventory records, total units and units per condition,
  calculated from the unfiltered inventory, including zero-quantity records.
- Loading, empty, error and stale-data states; safe handling of unconfirmed writes.
- API liveness, database readiness and Swagger UI.

Node.js 22 ESM, Express, mysql2/promise, dotenv, React, Vite and MySQL.
Automated tests use the Node test runner and Supertest. There is no ORM,
authentication, pagination, stock history or separate category management.

## As-built AWS architecture

![Final-project AWS as-built architecture](docs/architecture.png)

[Editable draw.io diagram](docs/architecture.drawio) ·
[Deployment, verification and cleanup guide](docs/deployment-plan.md)

IAM restricted creation of a new EC2 instance, private subnets and DB subnet
group. The approved Plan B reused lab compute/network while creating a dedicated
private RDS instance, without using the cafe database.

| Component | Actual deployment |
|---|---|
| Region/network | us-east-1, existing LabVPC and LabIGW |
| Compute | Reused MonolithicAppServer, t2.micro, Ubuntu 20.04 x86_64, us-east-1a |
| Runtime | Node 22.15.0/npm 10.9.2 in a home-directory runtime; system Node retained |
| Frontend/API | Compiled React, Express and Swagger on 127.0.0.1:3000 |
| Browser access | Laptop localhost:3000 through authenticated SSH local forwarding |
| Database | Own inventory-mysql, MySQL 8.4.11, db.t3.micro, private, Single-AZ us-east-1a |
| Storage | 20 GiB gp3, encryption at rest with AWS-managed RDS key |
| DB subnet group | Reused lab group across AZ a/b; no inventory standby in AZ b |
| DB network rule | Own RDS SG permits TCP 3306 from the EC2 private IPv4 /32 only |
| DB account | Host-restricted inventory_app, REQUIRE SSL, table-level CRUD only |
| Process management | Foreground npm start; manual stop/restart, no supervisor |

EC2 provides control over the existing host and isolated application runtime.
RDS stores relational data independently of the application process. Reusing lab
resources respected IAM restrictions and preserved baseline services. GitHub is
a manual deployment source, not a runtime dependency or automatic pipeline.
No ALB, NAT gateway, reverse proxy, separate frontend service or Vite server is
used by this application in AWS.

## Local setup and build

Use Node 22.12 or later within the Node 22 release line. The tested runtime was
Node 22.15.0/npm 10.9.2; this pins reproducibility, not the latest security patch.

```bash
npm ci
npm ci --prefix client --ignore-scripts
npm run build
npm test
```

Build before testing so production static-serving checks run rather than skip.
Both lockfiles are tracked; node_modules and client/dist are ignored. Express
serves the exact root and /assets without an HTML catch-all for API errors.
Without a build, the API still starts but the dashboard root returns JSON 404.

### Preview without a database

```bash
npm run dev:mock
```

Open http://127.0.0.1:3000. This loopback-only in-memory entrypoint reads neither
.env nor the MySQL pool. Its MOCK ONLY switch offers demo, worst-case, empty,
one-row and 1,000-row fixtures. Switching fixtures/restarting resets the shared
store. Mock matching cannot prove MySQL collation, constraints or persistence.
**Never deploy the mock entrypoint.**

For hot reload, keep the mock API running and use a second terminal:

```bash
npm run dev --prefix client
```

Vite binds loopback and proxies /items, /health and /docs to port 3000. Fixture
controls are on the mock Express preview, not the Vite page. No CORS setup or
external runtime CDN is required. Never put secrets in client code or VITE_*.

### Use an authorized local MySQL database

Use MySQL 8.0.16 or later for enforced CHECK constraints. On a new empty database,
an administrator initializes [db/schema.sql](db/schema.sql) and grants the app
account SELECT, INSERT, UPDATE and DELETE on inventory_db.items. Existing tables
need the separately reviewed [migration procedure](docs/database-migration.md);
CREATE TABLE IF NOT EXISTS is not an upgrade mechanism. AWS used a fresh schema,
not migration.

Create private configuration only if absent:

```bash
if [ ! -e .env ]; then cp .env.example .env; fi
```

PowerShell equivalent:

```powershell
if (-not (Test-Path -LiteralPath .env)) {
  Copy-Item -LiteralPath .env.example -Destination .env
}
```

Use [.env.example](.env.example) for field names. Set credentials privately and
retain existing configuration. An empty DB_SSL_CA is appropriate only for an
authorized local MySQL connection without TLS. AWS requires the trusted CA path
and verified identity described in the deployment guide. Never use an admin
account as the runtime user or publish .env, passwords or keys.

```bash
npm start
```

Open http://127.0.0.1:3000 and /docs. The server can start without a working DB:
/health stays live while /health/db returns 503. On Windows, use curl.exe or
Invoke-RestMethod rather than assuming the curl alias is cURL.

## API contract

| Method | Path | Success |
|---|---|---|
| POST | /items | 201, ID and editable fields |
| GET | /items | 200, array with database timestamps, default ID order |
| PUT | /items/{id} | 200, replacement fields and ID, including unchanged updates |
| DELETE | /items/{id} | 204, empty body |
| GET | /health | 200, liveness independent of the database |
| GET | /health/db | 200 connectivity; 503 if database unavailable |
| GET | /docs | Swagger UI; redirect to /docs/ allowed |

POST/PUT require name, category, quantity and item_condition. Names/categories
are trimmed and internal whitespace collapsed, preserving display case. Limits
are 100/50 Unicode code points after normalization. Quantity is a JSON integer
0..2147483647; condition is exactly good, damaged or maintenance. IDs are canonical
positive signed integers. IDs/timestamps are server managed; write responses omit
timestamps, so the UI refreshes GET after writes.

The unique key uq_items_identity covers name/category/condition. Name/category
collation utf8mb4_0900_as_ci is case-insensitive and accent-sensitive (Cafe and
Café are distinct). Different categories or conditions are valid identities.
Direct SQL writers must normalize their input too.

```text
/items?search=projector&category=Electronics&condition=good&sort=name&order=asc
```

Search is a literal name substring, at most 100 normalized characters; empty
means no search. Category is exact, 1..50 normalized characters. Filters combine
with AND. Sort accepts name, quantity or updated_at; order is asc/desc and requires
sort. Explicit sorts break ties by ID ascending; otherwise ID order remains.
Unknown, repeated, bracket-style or invalid query parameters return 400. Values
are bound SQL parameters and sort identifiers are allowlisted. !, % and _ are
literal search characters.

Errors use `{ "error": "..." }`: 400 invalid input, 404 missing update/delete,
409 duplicate, 413 oversized body, 415 unsupported JSON encoding and generic 500
for unexpected CRUD errors. Unconfirmed writes are never retried automatically.
See [OpenAPI](docs/openapi.yaml) for schemas and contracts. Listing a status here
does not mean every status was independently captured on AWS.

## Verification recorded on 5 December 2026

Results apply to the pinned application revision. Cloud observations were
recorded during deployment, not rerun by this documentation update.

| Verification | Recorded result and scope |
|---|---|
| EC2 install/build | Locked installs and actual Vite production build passed |
| Automated suite on EC2 | 36 passed, 0 failed/skipped/cancelled; injected/mock DB pool |
| Real MySQL setup | Fresh seven-column items table and unique key verified |
| Real application functionality | UI CRUD/API reads, statistics, search/filter/sort, duplicate rejection and negative-quantity validation passed |
| Real duplicate race | Two simultaneous creates: one 201, one 409, one stored test row; not load testing |
| TLS | MySQL client VERIFY_IDENTITY succeeded; TLS 1.3/cipher also observed from a separate mysql2 process using the app module/config |
| Least privilege | App SELECT succeeded; CREATE TABLE denied with error 1142 |
| Persistence/manual recovery | Stopped foreground Express, observed inventory unavailable, manually restarted; same five records/47 units and timestamps retained |
| Database network failure/recovery | Intentionally skipped; no real database-outage pass claimed |

The 36 automated tests do not establish database behavior. UI CRUD was observed,
but not every live HTTP status/edge case was captured separately. Cropped filter
screenshots do not establish every global-statistics invariance case. Accent
variants, a complete SQL injection suite, negative TLS/external-connectivity
tests, reboot persistence, backup restore and automatic recovery were not
established by the cloud checks.

The optional [Bash smoke script](scripts/smoke-test.sh) uses a UUID, returned ID
and targeted cleanup. It was **not run** for this final AWS deployment. Run only
in an authorized environment; a lost POST response may need manual targeted cleanup.

## Security and limitations

Inventory binds loopback only; no inbound TCP 3000 rule was added. Local browser
HTTP is carried through encrypted SSH, not public HTTPS. The inherited EC2 SG
still exposes SSH 22 and cafe HTTP 80 to 0.0.0.0/0, unchanged. SSH uses an authorized
key and verified host fingerprint. RDS is private with a host /32 rule, verified
TLS and CRUD-only credentials in an ignored mode-600 .env.

This is a constrained lab deployment: shared compute/user privileges, inherited
IMDSv2 Optional, no EC2 IAM role, host-level rather than process-level DB control,
no application authentication, one EC2 and Single-AZ RDS. No HA or process
supervisor is claimed. The cafe port-80 listener remained; full cafe functionality
was not tested. Session loss/reboot can require manual startup. DB connectTimeout
5000ms bounds connection establishment, not every query or pool wait. Final backup
retention was not reverified and no restore demonstrated. No permanent free-tier
entitlement or current cost total is claimed.

## Cleanup

Save demo/evidence first. Cleanup has not been confirmed. Delete only owned
inventory resources after explicit approval, preserving reused EC2, cafe,
baseline database and network. Follow the
[cleanup procedure](docs/deployment-plan.md#cleanup-after-demo-and-evidence).
End Lab does not itself delete persistent resources or stop all charges.
No Reset Lab operation is part of the procedure.
