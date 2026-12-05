# AWS deployment and cleanup guide

This records **Plan B, verified on 5 December 2026** in the persistent Building
Microservices and a CI/CD Pipeline with AWS lab, us-east-1. Tested application:
[`e56a81640be2f23f5c7b9558a86d4be263d72dc2`](https://github.com/ggalangswt/cloud-inventory-api/tree/e56a81640be2f23f5c7b9558a86d4be263d72dc2).
Later documentation revisions do not imply redeployment or new live tests.

![As-built architecture](architecture.png)

[Editable diagram](architecture.drawio) · [Project README](../README.md) ·
[API definition](openapi.yaml)

## Actual topology and decision

IAM denied creation of new private subnets, a DB subnet group and a project EC2
instance. The approved fallback reused lab compute/network and created dedicated
inventory RDS and project security groups. It did not bypass IAM or use the cafe DB.

| Component | Actual configuration |
|---|---|
| LabVPC | Existing 10.16.0.0/16, LabIGW and public default route unchanged |
| Public Subnet1 | Existing 10.16.10.0/24, us-east-1a, reused EC2 |
| Private Subnet1 | Existing 10.16.30.0/24, us-east-1a, active inventory RDS |
| Private Subnet2 | Existing 10.16.40.0/24, us-east-1b, DB subnet group member only |
| DB subnet group | Existing lab group spanning both private subnets; no standby |
| EC2 | MonolithicAppServer, t2.micro, Ubuntu 20.04 x86_64; public address may change |
| EC2 SG | Existing TCP 22/80 from 0.0.0.0/0, no TCP 3000; unchanged |
| Inventory process | Separate project directory/runtime, 127.0.0.1:3000, foreground |
| RDS | Own inventory-mysql, MySQL 8.4.11, db.t3.micro, Single-AZ us-east-1a |
| Storage | 20 GiB gp3, 3000 IOPS, 125 MiB/s, autoscaling disabled, encrypted at rest |
| RDS network | Public access No; inventory-rds-sg allows 3306 from EC2 private IPv4 /32 |
| CA | rds-ca-rsa2048-g1; clients verify certificate and hostname |
| DB account | inventory_app restricted to EC2 private host, REQUIRE SSL, table CRUD only |
| Other controls | No IAM DB authentication; Enhanced Monitoring and deletion protection disabled |

Public Subnet2 is baseline infrastructure, not used by inventory. No new EC2,
subnet, route table, IGW, NAT or DB subnet group was created. The project-owned
inventory-ec2-sg is unused, not an active traffic control. Baseline supplierdb was
not used. The cafe port-80 listener was retained, without a full cafe regression test.

## Reproduction boundaries

The following is a sanitized reference for an authorized deployment, not approval
to rerun commands on existing resources. Recheck permissions, current addresses,
routes and budget. Preserve baseline services and system runtime. Replace
placeholders privately; do not publish live endpoints, account/resource IDs,
key paths, host fingerprints or credentials. No always-online URL is promised.

### 1. Verify SSH access and host identity

EC2 Instance Connect provided initial console access. SSM was unavailable;
subsequent SSH used the authorized lab key as ubuntu. Verify the ED25519 host
fingerprint through a trusted console session and compare with the SSH prompt.
Never disable host-key checking. If Windows OpenSSH reports an unprotected key,
restrict its ACL to the authorized user; do not share the key or its contents.

Example PowerShell login after replacing placeholders:

```powershell
ssh -o IdentitiesOnly=yes -i "<PATH_TO_LAB_PEM>" ubuntu@REPLACE_WITH_CURRENT_EC2_PUBLIC_DNS
```

Confirm user, Ubuntu/x86_64 platform, disk/RAM, system Node and listeners first.
Do not replace /usr/bin/node, upgrade/reboot the host or alter shared services.

### 2. Use an isolated Node runtime

Node 22.15.0/npm 10.9.2 was installed under $HOME/inventory-runtime. System
/usr/bin/node remained 10.19.0. No sudo package upgrade, swap setup or global shell
configuration was used. This version pins reproduction, not the latest security patch.

For a new approved reproduction, download the official matching archive and
published checksums into the project-owned runtime directory:

```bash
mkdir -p "$HOME/inventory-runtime"
cd "$HOME/inventory-runtime"
NODE_VERSION=v22.15.0
NODE_ARCHIVE="node-${NODE_VERSION}-linux-x64.tar.xz"
curl -fLO "https://nodejs.org/dist/${NODE_VERSION}/${NODE_ARCHIVE}"
curl -fLO "https://nodejs.org/dist/${NODE_VERSION}/SHASUMS256.txt"
sha256sum --check --ignore-missing SHASUMS256.txt && tar -xJf "$NODE_ARCHIVE"
```

Continue only after the checksum check succeeds. The deployment setup included
verification, but separate checksum-output evidence was not retained and is not
claimed as a recorded test result. Do not overwrite an existing runtime without review.

```bash
export PATH="$HOME/inventory-runtime/node-v22.15.0-linux-x64/bin:$PATH"
node -v
npm -v
/usr/bin/node -v
```

Repeat PATH export in each new session used to build/start inventory. Check the
active binary instead of assuming the system runtime changed.

### 3. Retrieve the approved revision and build

Clone only into an absent directory. If a checkout exists, inspect its status and
revision, preserving local changes instead of cloning over or resetting it.

```bash
cd "$HOME"
git clone https://github.com/ggalangswt/cloud-inventory-api.git
cd cloud-inventory-api
git checkout --detach e56a81640be2f23f5c7b9558a86d4be263d72dc2
git rev-parse HEAD
git status --short
npm ci
npm ci --prefix client --ignore-scripts
npm run build
npm test
```

On EC2, root installation added 100 packages and client installation added 21;
zero vulnerabilities were reported then. Counts can differ by platform. The actual
Vite 8.4.1 build processed 30 modules in 174ms. All 36 automated tests passed,
with zero failures/skips/cancellations, using an injected/mock DB pool. Build
output was ignored and Git stayed clean. This is not real MySQL integration
evidence. Build before testing so static-serving checks run. Never run dev:mock
or a Vite server as the production application.

### 4. Verify database TLS and initialize only the fresh project schema

Download the AWS regional CA outside the repository:

```bash
mkdir -p "$HOME/inventory-runtime/certs"
curl -fL https://truststore.pki.rds.amazonaws.com/us-east-1/us-east-1-bundle.pem \
  -o "$HOME/inventory-runtime/certs/us-east-1-bundle.pem"
```

Use the copied RDS DNS endpoint and actual administrator username privately.
The deployed MySQL client was 8.0.42. Passwords are prompted, never arguments.
Do not disable CA/hostname verification to resolve a connection failure.

```bash
RDS_ENDPOINT='REPLACE_WITH_RDS_ENDPOINT'
DB_ADMIN='REPLACE_WITH_ADMIN_USERNAME'
MYSQL_HISTFILE=/dev/null mysql --host="$RDS_ENDPOINT" --port=3306 \
  --user="$DB_ADMIN" --password --ssl-mode=VERIFY_IDENTITY \
  --ssl-ca="$HOME/inventory-runtime/certs/us-east-1-bundle.pem" --connect-timeout=10
```

After confirming this is the project's new empty target, use the MySQL client
from the repository working directory:

```sql
SELECT VERSION();
SHOW SESSION STATUS LIKE 'Ssl_version';
SHOW SESSION STATUS LIKE 'Ssl_cipher';
SOURCE db/schema.sql
SHOW TABLES;
DESCRIBE items;
SHOW INDEX FROM items;
SELECT COUNT(*) FROM items;
```

The fresh import exited successfully: one seven-column items table, PRIMARY(id),
uq_items_identity(name,category,item_condition) and zero initial records. Server
version was 8.4.11. No existing-data migration was applied. The
[migration procedure](database-migration.md) needs separate approval, backup,
preflight and conflict review; CREATE TABLE IF NOT EXISTS does not upgrade tables.
Never silently delete or merge conflicting records.

For a new approved account, substitute the current private host:

```sql
CREATE USER 'inventory_app'@'<EC2_PRIVATE_IP>' IDENTIFIED BY RANDOM PASSWORD REQUIRE SSL;
GRANT SELECT, INSERT, UPDATE, DELETE ON inventory_db.items TO 'inventory_app'@'<EC2_PRIVATE_IP>';
SHOW GRANTS FOR 'inventory_app'@'<EC2_PRIVATE_IP>';
```

Generated passwords appear in the terminal. Save them privately and clear output
before screenshots; never paste them into chat or repository files. For an
existing account, inspect it and obtain approval before changing credentials or
grants. Avoid broad host wildcards; do not run the app as administrator. Reconnect
as inventory_app with the same VERIFY_IDENTITY/CA flags and prompted password.

### 5. Configure the foreground application privately

Preserve an existing .env. Create it only if absent in the project directory:

```bash
umask 077
if [ ! -e .env ]; then cp .env.example .env; fi
chmod 600 .env
```

Populate it using a private editor or hidden prompt, without exposing values in
history, command arguments, logs or screenshots. This template is placeholders:

```dotenv
HOST=127.0.0.1
PORT=3000
DB_HOST=REPLACE_WITH_RDS_ENDPOINT
DB_PORT=3306
DB_NAME=inventory_db
DB_USER=inventory_app
DB_PASSWORD=SET_PRIVATELY
DB_SSL_CA=/home/ubuntu/inventory-runtime/certs/us-east-1-bundle.pem
```

Use the actual absolute CA path if the user differs. Represent special characters
correctly for dotenv, including quotes/backslashes and #. Do not cat .env to
shared output. Permissions were verified as 600 and git check-ignore .env
confirmed exclusion. The pool uses rejectUnauthorized and verifyIdentity when
CA is provided; never omit the CA for this deployment.

```bash
npm start
```

Observed startup: `Inventory API listening on 127.0.0.1:3000`. Keep this foreground
process running. No systemd, PM2, nohup or other supervisor was installed.

### 6. Access through an SSH tunnel

In a separate laptop PowerShell terminal, replace the key path/current DNS and
confirm local port 3000 is free:

```powershell
ssh -N -o ExitOnForwardFailure=yes -o IdentitiesOnly=yes -i "<PATH_TO_LAB_PEM>" -L 127.0.0.1:3000:127.0.0.1:3000 ubuntu@REPLACE_WITH_CURRENT_EC2_PUBLIC_DNS
```

Keep app and tunnel open. Browse http://localhost:3000, /items, /health,
/health/db and /docs. If needed, change only the local forwarding port/browser
URL; remote inventory stays on loopback 3000. No inbound TCP 3000 rule is needed.
Local HTTP travels through encrypted SSH, not Internet-facing HTTPS.

## Recorded verification and limits

Results apply to the pinned application revision and 5 December deployment.
Raw evidence and credentials are kept outside this repository.

| Check | Recorded outcome |
|---|---|
| Automated suite on EC2 | 36/36 pass with injected/mock DB, not RDS enforcement evidence |
| Real RDS setup | Private Available instance, fresh schema and expected unique key |
| Functionality | UI CRUD/API reads, statistics, search/category/condition/sort observed |
| Validation/duplicates | Negative quantity HTTP 400 and duplicate identity HTTP 409; inventory unchanged |
| Concurrent creates | Two requests, one 201 and one 409, one stored test row; test row later removed |
| MySQL TLS | VERIFY_IDENTITY succeeded; TLSv1.3 and TLS_AES_256_GCM_SHA384 observed |
| mysql2 TLS | Separate Node process using app pool/config confirmed TLSv1.3 and same cipher, not direct instrumentation of the live Express pool |
| Least privilege | SELECT succeeded, CREATE TABLE denied with error 1142; no probe table created |
| App failure/manual recovery | Ctrl+C stopped inventory; connection refused/no 3000 listener, port 80 retained. Manual npm start restored DB health HTTP 200 |
| Persistence | Same five records/47 units and all timestamps before/after manual app restart |
| Database network outage/recovery | Intentionally skipped; no SG removal/restore test or actual RDS failure pass |

UI CRUD success does not prove every live HTTP status was captured. Contracts
remain supported by source/mock tests. Swagger is implemented and automated-tested,
but its live browser page was not separately captured. Totals were observed after
mutations; cropped filter images do not prove every statistics-invariance case.
No live smoke script, complete SQL-injection suite, external DB negative test,
negative-certificate test, reboot persistence, backup restore, automatic recovery,
failover, HA or load benchmark was performed.

Only manual application restart was demonstrated. Session loss or EC2 restart
can require manual startup/PATH export. Existing pooled connections may survive
a network-rule change; RDS Available alone is not a connectivity or recovery test.

## Security and operational limitations

- Shared EC2 and OS/user privileges limit isolation. The DB /32 rule restricts
  a host, not a process. Baseline SSH/HTTP rules remain broad. Full cafe
  functionality was not tested.
- EC2 has no IAM role and inherited IMDSv2 Optional. RDS is private, encrypted at
  rest and accessed with verified TLS and host-restricted CRUD-only credentials.
- Access relies on authorized SSH, not application authentication. Protect the
  key and fingerprint verification; no live endpoint/public DNS is published.
- Single EC2/Single-AZ RDS are not HA; two subnet-group AZs do not imply a replica.
- DB connectTimeout 5000ms bounds connection establishment, not all query/pool
  waits. Browser timeout does not prove server write cancellation; check inventory
  before manually retrying an unconfirmed mutation.
- Final backup retention was not reverified and no restore tested. No permanent
  free-tier entitlement or current cost total is claimed.
- This records observed configuration, not a live monitoring guarantee.

## Cleanup after demo and evidence

Cleanup was not confirmed. Proceed only after the student confirms evidence/video
are saved and explicitly approves the resource list and snapshot/data-retention
decision. Keep private resource IDs outside public docs.

1. Stop only inventory's foreground process and close its SSH tunnel. Preserve
   needed project data privately before approved deletion.
2. Delete only project RDS inventory-mysql after the final-snapshot/retained-backup
   decision. Verify actual deletion and any owned snapshots/backups that can still
   incur charges; stopping is not permanent cleanup.
3. Remove own inventory-rds-sg and unused inventory-ec2-sg only once ownership and
   absence of references are confirmed. Do not remove shared dependencies.
4. Remove only project-owned EC2 directories if separately approved. Do not
   terminate, stop, reboot, reconfigure or delete MonolithicAppServer, cafe,
   supplierdb, baseline SGs/subnet group/subnets/routes, LabVPC or IGW.
5. Verify remaining owned resources, budget/billing and IAM blockers. Save
   sanitized cleanup evidence privately; if deletion is denied, record the
   blocker and consult the instructor instead of claiming cleanup complete.

End Lab does not delete persistent resources or guarantee charges stop. Never
use Reset Lab. Recording and approved cleanup remain student-owned next steps,
not actions performed by this documentation update.

## Official references

- [Node.js archive and published checksums](https://nodejs.org/dist/v22.15.0/)
- [AWS RDS TLS and regional CA bundles](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.SSL.html)
