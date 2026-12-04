# Cloud Inventory Management System

A REST API for tracking equipment in a student organization, using Node.js 22,
Express, React and MySQL. The responsive dashboard and API share one Express
origin in production. Deployment of this revision and real database verification
are pending.

## Dashboard setup and build

Use Node 22.12 or later within the Node 22 release line. Install each locked
package set and build the client before starting Express:

```bash
npm ci
npm ci --prefix client --ignore-scripts
npm run build
npm test
npm start
```

`npm run build` runs the Vite production build in `client/`. Express serves
`client/dist/index.html` at `/` and hashed assets under `/assets`. No Vite server
runs in production. API/Swagger/health and unknown-route JSON responses remain
separate; there is no catch-all HTML fallback. Without a build the API still
starts, but `/` returns JSON 404. Build paths resolve from the source module.
Generated dist and node_modules are ignored; both package lockfiles are retained.

The dashboard provides CRUD dialogs, search/category/condition filters, server
sorting, and five global summary cards. Statistics use the unfiltered inventory,
include zero-quantity records and sum units by condition. Failed reads show
unknown or explicitly stale data. A successful write followed by failed refresh
stays successful; Retry only reloads data. Duplicate 409 preserves form input.
An unconfirmed network write is never retried automatically.

## Preview without database access

```bash
npm run build
npm run dev:mock
```

Open `http://127.0.0.1:3000`. This loopback-only development entrypoint imports
neither dotenv nor the MySQL pool and uses in-memory fixtures. Its clearly marked
fixture switch offers Demo data, Worst case, Empty, One and 1,000 rows. Data resets
when switching fixtures/restarting; multiple tabs share this one mock store.
Mock matching approximates string semantics and cannot prove MySQL collation,
constraints, persistence or recovery. Never deploy this entrypoint.

For hot reload, keep the mock API running and start a second terminal:

```bash
npm run dev --prefix client
```

Vite binds loopback and proxies `/items`, `/health` and `/docs` to loopback port
3000. Fixture controls are on the mock Express preview, not the Vite page. For
an authorized real database, use the normal API startup below instead. Never put
DB credentials or other secrets in client code or `VITE_*` variables.

Client versions: React/React DOM 19.3.1, Vite 8.4.1, React plugin 6.3.1.
The interface uses system fonts, native controls/dialogs, CSS and relative fetch
URLs; it requires no runtime CDN, custom font, router or animation dependency.

## Run locally

Use Node.js 22 LTS and npm. The project was tested with Node.js 22.15.0 and npm 10.9.2. From the repository root, install the locked dependencies and create your local configuration.

```bash
npm ci
if [ ! -e .env ]; then cp .env.example .env; fi
```

In PowerShell, create the file only if it is absent:

```powershell
if (-not (Test-Path -LiteralPath .env)) {
  Copy-Item -LiteralPath .env.example -Destination .env
}
```

Keep existing configuration and review database settings privately before changing
them. The defaults bind the API to `127.0.0.1:3000`. Leave `DB_SSL_CA` empty when
your local database uses an unencrypted loopback connection.

For CRUD with a real database, use an available MySQL 8.0.16 or later instance. As a database administrator, run `db/schema.sql` to create `inventory_db.items`. Grant the application user `SELECT`, `INSERT`, `UPDATE`, and `DELETE` on that table. Set the MySQL host, port, user, and password privately in `.env`. The schema command prompts for the administrator password.

```bash
mysql --host 127.0.0.1 --port 3306 --user YOUR_MYSQL_ADMIN --password --execute "SOURCE db/schema.sql"
npm start
```

Open `http://127.0.0.1:3000/docs` to try the API, or run these commands in a second terminal. The server can start while MySQL is unavailable. In that case, liveness and Swagger are still available and database health returns 503. On Windows, use `curl.exe` if `curl` resolves to a PowerShell alias.

```bash
curl -i http://127.0.0.1:3000/health
curl -i http://127.0.0.1:3000/health/db
```

## API

| Method | Path | Success |
| --- | --- | --- |
| POST | `/items` | 201, item ID and editable fields |
| GET | `/items` | 200, item array in ID order with database timestamps |
| PUT | `/items/{id}` | 200, item ID and replacement fields |
| DELETE | `/items/{id}` | 204, empty body |
| GET | `/health` | 200, API liveness |
| GET | `/health/db` | 200, MySQL connectivity |

Send JSON with `name`, `category`, `quantity`, and `item_condition` for both POST
and PUT. Condition is exactly `good`, `damaged`, or `maintenance`. Quantity is an
integer from 0 to 2147483647. Names/categories are trimmed and internal whitespace
collapsed, preserving display case. Limits are 100/50 Unicode code points after
normalization. Invalid requests return 400, missing update/delete records 404,
and duplicate normalized name/category/condition 409. Edit the existing quantity
instead of creating a duplicate. Different categories or conditions are valid.
Unchanged PUT succeeds. Errors use `{ "error": "..." }`; unexpected CRUD database
failures return generic 500. DB health returns 503 during an outage while liveness
remains 200. Large bodies return 413 and unsupported JSON encodings return 415.

`GET /items` accepts `search`, `category`, `condition`, `sort` and `order`:

```text
/items?search=projector&category=Electronics&condition=good&sort=name&order=asc
```

Search is a name substring (max 100 normalized characters, empty means no search).
Category is exact (1..50 normalized characters). Both use case-insensitive,
accent-sensitive MySQL comparison. `%`, `_` and `!` in search are literal.
Sort accepts `name`, `quantity`, `updated_at`; order accepts `asc` (default) or
`desc` and requires sort. Explicit sorts break ties by ID ascending. Without sort,
ID order remains, including filtered queries. Unknown/repeated parameters,
arrays/objects and invalid values return 400. Values are bound SQL parameters and
sorting uses an allowlist. See [OpenAPI](docs/openapi.yaml) for the contract.

Fresh installs use the updated schema. Existing tables need a separately approved
[preflight and migration](docs/database-migration.md). `CREATE TABLE IF NOT EXISTS`
does not upgrade a table. The identity key uses `utf8mb4_0900_as_ci` for name and
category. No application-start migration is performed.

## Tests

```bash
npm test
```

The automated test suite exercises the Express application through Supertest with an injected database substitute. It requires neither MySQL nor an AWS account.

Mocks cover HTTP contracts and SQL construction, not MySQL collation, constraint
enforcement or persistence. Real database checks remain required, including
concurrent duplicate writes. Dashboard totals can later use unfiltered GET data;
no statistics endpoint is added.

With a running API and initialized MySQL database, run the cURL smoke test in Bash (Git Bash on Windows). It makes both health checks, creates one test item, checks that the list contains it, updates it, and deletes it.

Each run uses a UUID name and the returned ID. Cleanup only targets that ID and
failures exit nonzero. Run only against an explicitly authorized test environment.
If a POST succeeds but its response is lost or lacks a valid ID, automatic cleanup
cannot safely identify the record. Inspect the unique smoke name privately.

```bash
bash scripts/smoke-test.sh http://127.0.0.1:3000
```

## AWS deployment

Final-project AWS deployment, as-built architecture, cloud tests and cleanup are
pending. Existing architecture assets and the deployment guide are historical
references and do not describe a deployment of this revision. Update them only
from verified final-project facts. No cloud result is claimed by local mock tests.

The pool retains a 5-second connection timeout and verified TLS when `DB_SSL_CA`
is set. This connection timeout does not bound every query or pool wait. Recovery
with a real network/database outage still needs cloud verification. No authentication
is implemented, so deployment must restrict application access to approved IPs.
