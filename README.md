# B2B Orders

A full-stack proof of concept for customers and a wholesale supplier who need a shared record of purchase orders and deliveries. Customers order catalog products, track shipments and download invoices. The supplier accepts or rejects each order and records dispatch, transit and delivery. The engineering focus is company-scoped access, consistent financial records and an audit trail that stays in sync with each decision.

## Video Walkthrough

**B2B Orders: Beyond the Interface**

A narrated walkthrough of the application that follows a purchase order through its lifecycle before exploring the architecture, data integrity mechanisms, automated testing and AI-assisted development process.

[Watch the video on YouTube](https://youtu.be/I79-KejrCeE)

The video itself was produced with the assistance of AI. Rather than recording the running application, its interfaces were reconstructed directly from the application's source code and animated programmatically using Remotion.

## Quick start

### 1. Install two tools

Install [Git](https://git-scm.com/downloads) to copy the repository. Download [Docker Desktop](https://www.docker.com/products/docker-desktop/) for your operating system. Docker runs the application and database in isolated processes called containers. Compose manages them together.

- **Windows** — Run the installer, enable WSL 2 if prompted, restart if requested and launch Docker Desktop from Start. Use Linux containers and open PowerShell.
- **macOS** — Choose the download for Apple silicon or Intel, drag Docker to Applications, open it and start Terminal.
- **Linux** — Follow the Desktop package instructions for your distribution, launch Docker Desktop from the applications menu and open a terminal. An existing Docker Engine with a current Compose plugin also works with these commands.

Wait for the engine to start. Run each line below. Docker should show both client and server versions.

```sh
git --version
docker version
docker compose version
```

That is all you need on the host. Docker supplies Node.js, npm, PostgreSQL, Prisma and application dependencies. No database GUI such as DBeaver is needed.

### 2. Get the stable application

Use the reviewed integration branch, `main`. Run the remaining commands from the directory opened by the second command.

```sh
git clone --branch main https://github.com/AimanKamal/b2b-orders-poc.git
cd b2b-orders-poc
```

### 3. Configure the first run

Copy the template once. On macOS or Linux use `cp .env.example .env`. In Windows PowerShell use `Copy-Item .env.example .env`. Open the new `.env` in a plain text editor. Keep the filename exactly as shown and keep this file private.

Generate **two different values**. Run `openssl rand -hex 32` twice on macOS or Linux. In PowerShell run this line twice.

```powershell
$bytes = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes); [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
```

Use the following complete example as a guide. Replace the fictional password in **both** places with the first result and the fictional session secret with the second. Use the database and user names below to replace the template placeholders. Leave **DEMO_ACCOUNTS unchanged**, including the outer single quotes. Save the file.

```dotenv
POSTGRES_DB=b2b_orders
POSTGRES_USER=orders
POSTGRES_PASSWORD=abc123abc123abc123abc123abc123ab
POSTGRES_PORT=5432
DATABASE_URL=postgresql://orders:abc123abc123abc123abc123abc123ab@127.0.0.1:5432/b2b_orders
SESSION_SECRET=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
APP_PORT=3000
APP_ORIGIN=http://localhost:3000
DEMO_ACCOUNTS='[{"accountId":"fern","companyName":"Fern & Finch Retail","role":"CUSTOMER"},{"accountId":"cove","companyName":"Copper Cove Grocers","role":"CUSTOMER"},{"accountId":"larch","companyName":"Larch Lane Market","role":"CUSTOMER"},{"accountId":"harbor","companyName":"Blue Harbor Wholesale","role":"SUPPLIER"}]'
```

| Variable | Requirement and default | Where it is used |
|---|---|---|
| POSTGRES_DB | Required, no default. Choose before first startup | Compose and PostgreSQL create the named database |
| POSTGRES_USER | Required, no default. Use letters, digits and underscores for both names | Compose and PostgreSQL set the initial database user |
| POSTGRES_PASSWORD | Required, no default. Use generated hex | Compose and database container configure access |
| POSTGRES_PORT | Optional, 5432 | Host port for database tools |
| DATABASE_URL | Required for host Prisma and host app, no host default | Host uses loopback. Compose builds a separate URL for init and app |
| SESSION_SECRET | Required for sessions, at least 32 characters after trimming. Empty fallback is unusable | Host app or app container signs and verifies sessions |
| APP_PORT | Optional, 3000 | Compose publishes the web port on the host |
| APP_ORIGIN | Set to the exact browser origin without a trailing slash. Compose defaults to HTTP localhost on APP_PORT, host code falls back to request origin | Host app or app container checks mutations |
| DEMO_ACCOUNTS | Required for sign-in choices. Empty fallback shows an error | Host app or app container reads fictional identities for display |

Inside the Compose network, `postgres` names the database service. Compose substitutes the three database settings directly into `postgresql://USER:PASSWORD@postgres:5432/DB`. The published port and host URL do not change this address. Hex avoids URL escaping issues.

**Optional isolation or port changes** — For a second installation, add a unique line such as `COMPOSE_PROJECT_NAME=b2breview63` to the new copy's `.env`. This optional host Compose setting defaults to the directory name and separates containers, networks and volumes. Set `APP_PORT=18363` and `APP_ORIGIN=http://localhost:18363` together. Set `POSTGRES_PORT=55363` and change only the port in the host `DATABASE_URL` to 55363. Choose unused ports and keep these settings for every restart.

### 4. Start the application

```sh
docker compose --profile deployment up --build --wait
```

First startup can take 15–20 minutes or longer depending on your connection and hardware. In one macOS check, dependency installation alone took 16 minutes. The npm ci step can be quiet while downloading packages. Docker installs dependencies, generates the database client, builds the app, starts PostgreSQL and creates the database on first use. It waits for PostgreSQL, applies versioned migrations, loads missing seed records and starts the web server. The command waits for web readiness.

Open [B2B Orders](http://localhost:3000/login) or [the isolated example](http://localhost:18363/login). Use the exact hostname configured above. Choose **Customer**, select a company and click **Continue**. There is no password prompt.

### 5. Inspect, stop and restart

```sh
docker compose --profile deployment ps -a
docker compose --profile deployment logs app init
```

Expect healthy app and postgres services. The one-time init service should exit with code 0. Keep logs private.

To stop and remove the containers while retaining records, run the first line. Run the second when ready to restart from the same directory with the same settings.

```sh
docker compose --profile deployment down
docker compose --profile deployment up --build --wait
```

**Removing the postgres_data volume deletes persisted records.** Avoid volume removal and volume pruning. Changing project names selects a different volume.

### Troubleshooting

| Symptom | Next step |
|---|---|
| Docker cannot reach its server | Start Desktop, wait for the engine and retry `docker version`. |
| Compose missing or unsupported options | Update Desktop or the Linux Compose plugin. Use `docker compose` with a space. |
| Port already allocated | Follow the paired port changes above. Keep your project name to retain existing data. |
| Configuration error, 403 or sign-in failure | Run `docker compose --profile deployment config --quiet` for Compose syntax. Check placeholders, secret length, shell overrides and exact browser origin. Re-run startup after edits. |
| Initialization exits unsuccessfully | Read `docker compose --profile deployment logs postgres init`. Check database credentials and the first migration or seed error before retrying. |
| App unhealthy | Check status and app logs above, confirm init exited successfully and verify Desktop has sufficient memory and disk space. The health probe checks only the login page. |
| Missing companies or unavailable sign-in | Restore the entire DEMO_ACCOUNTS line from the template, restart and verify init succeeded. IDs must be unique and resolve to seeded companies. |
| Existing volume rejects new credentials | Restore the original user, password and database name and align the host URL. PostgreSQL initializes credentials only on an empty volume. For a fresh demo use a separate project and ports. |

## Try the workflow

1. Start as **Larch Lane Market** for an empty list. Choose **New Order**, add Jasmine rice 5 kg, enter quantity 2, check the shipping address and **Submit Purchase Order**. Note the PO number and **PENDING** badge.
2. **Sign out**, choose **Supplier** and continue as **Blue Harbor Wholesale**. Search for the PO number, open **View Details**, choose **Accept Order** and confirm.
3. Select **Mark as Dispatched**, **Mark as In Transit** and **Mark as Delivered** in order.
4. Sign back in as Larch. In **My Orders**, choose **Track Order**, inspect the chronological events and actor roles, then **Download Invoice**. Compare the PDF with the order and acceptance date.
5. For rejection, submit a second order. As supplier, open that pending PO and confirm **Reject Order**. Tracking ends there and the customer cannot download an invoice.
6. As supplier, clear filters and try **Next**. Search for `Copper`, select DELIVERED and set both From and To to 14 November 2026. The original dataset has one match. Refresh to see the URL retain the filters, then clear them.

## Seed data

| Company (account ID) | Pending | Accepted | Rejected | Dispatched | In transit | Delivered | Total |
|---|---:|---:|---:|---:|---:|---:|---:|
| Fern & Finch Retail (`fern`) | 6 | 7 | 5 | 7 | 7 | 6 | 38 |
| Copper Cove Grocers (`cove`) | 1 | 1 | 2 | 1 | 1 | 1 | 7 |
| Larch Lane Market (`larch`) | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Blue Harbor Wholesale (`harbor`, supplier view of all orders) | 7 | 8 | 7 | 8 | 8 | 7 | 45 |

The three customers cover four pages, one page and a first purchase respectively. One supplier serves all three. The [fixtures](data/) include 8 products, 4 addresses, 45 orders, 90 lines, 128 history events and 3 disabled flags. Compare pending and rejected records with accepted or shipped orders to see invoice eligibility and different tracking histories.

[Seeding](prisma/seed.mjs) runs transactional upserts by primary key with empty updates. Reruns restore missing fixture keys, preserve existing rows and additional orders, and fail on conflicting unique business keys. The sequence can advance to accommodate seed suffixes without rewinding.

## Features and assumptions

The English, responsive workspace supports mock sign-in, catalog selection, saved addresses, order submission, supplier decisions, logistics tracking, chronological history and server-rendered PDF downloads. Both lists support URL-backed search, status and inclusive date filters with server-side pagination. PostgreSQL persists changes. Server checks restrict customer records to their organization and supplier operations to assigned orders.

The model assumes multiple customer organizations, exactly one supplier, seeded products and addresses, and MYR pricing. Submission fixes the order contents. Customers cannot edit or cancel submitted orders.

## Architecture and technology

| Technology | Responsibility |
|---|---|
| Next.js 16.5.1 and React 19.3.1 | App Router pages, interactive forms and HTTP handlers |
| TypeScript 5 and Zod 4.6.7 | Shared types and runtime input checks |
| Tailwind CSS 4.3.3 and shadcn/ui | Responsive styling and reusable UI controls |
| PostgreSQL 17 and Prisma 7.10.1 | Relational storage, typed queries, transactions and migrations |
| React PDF renderer 4 | Server-side PDF layout and rendering |
| Vitest 5.1.2 and Playwright 1.66.0 | Unit, database and Chromium checks |
| Docker, Compose and GitHub Actions | Local packaging, service orchestration and hosted CI |

```mermaid
flowchart TD
  Browser[Browser] --> UI
  subgraph Next[Next.js application]
    UI[Pages and React components] -->|HTTP| API[API route handlers]
    UI --> Contracts[Shared Zod contracts]
    API --> Contracts
    API --> Auth[Session and role checks]
    Auth --> DB[Prisma client]
    API -->|Catalog and addresses| DB
    API --> Services[Order services and company scope]
    Services --> DB
    Services --> PDF[React PDF on server]
    PDF -->|PDF bytes| API
  end
  DB --> PG[(PostgreSQL)]
```

A modular monolith keeps HTTP handling, access decisions, order rules and rendering separately testable in one application. A single deployment and local transactions keep coordination simple for one supplier. Independent scaling of PDF rendering would require extracting work from the request path.

| Path | Contents |
|---|---|
| [app](app/) and [components](components/) | Login, workspace, API routes, shared views, controls and invoice layout |
| [contracts](contracts/) and [lib](lib/) | Request schemas, types, lifecycle, filters and invoice metadata |
| [server](server/) | Session verification, authorization, Prisma connection and business operations |
| [prisma](prisma/) and [data](data/) | Schema, migration SQL, seed program and JSON fixtures |
| [tests](tests/) and [playwright](playwright/) | Test suites, isolated browser server and database setup |
| [scripts](scripts/) and [workflows](.github/workflows/) | Release synchronization, local deployment and CI |

## Database design

The [Prisma schema](prisma/schema.prisma) and [migration SQL](prisma/migrations/20261214000000_database_foundation/migration.sql) together define the storage model.

```mermaid
erDiagram
  Customer ||--o{ ShippingAddress : owns
  Customer ||--o{ Order : places
  Supplier ||--o{ Order : receives
  ShippingAddress ||--o{ Order : serves
  Order ||--o{ OrderItem : contains
  Product ||--o{ OrderItem : identifies
  Order ||--o{ OrderStatusHistory : records
  Customer {
    uuid id PK
    string accountId UK
    string name
  }
  Supplier {
    uuid id PK
    string accountId UK
    string name
  }
  Product {
    uuid id PK
    string name
    decimal unitPrice
  }
  ShippingAddress {
    uuid id PK
    uuid customerId FK
    string address
    boolean isPrimary
  }
  Order {
    uuid id PK
    string orderNumber UK
    uuid customerId FK
    uuid supplierId FK
    uuid shippingAddressId FK
    string customerNameSnapshot
    string shippingAddressSnapshot
    timestamptz createdAt
    OrderStatus status
    decimal totalAmount
  }
  OrderItem {
    uuid id PK
    uuid orderId FK
    uuid productId FK
    string productNameSnapshot
    decimal unitPriceSnapshot
    int quantity
    decimal lineTotal
  }
  OrderStatusHistory {
    uuid id PK
    uuid orderId FK
    OrderStatus status
    timestamptz createdAt
    Role actorRole
  }
  FeatureFlag {
    string key PK
    boolean enabled
  }
```

**Database guarantees.** Business tables use UUID keys with database-generated defaults. Flags use text keys. Foreign keys restrict deletion of referenced rows. Unique constraints cover account IDs within each company table, PO numbers and each order/product pair. A partial unique index permits at most one primary address per customer. Checks require positive quantities and nonnegative prices and totals. Indexes cover address ownership, customer/date, supplier/date, status, creation time and order/history time.

**Application rules.** Creation verifies address ownership, at least one distinct product, catalog prices and a single supplier. A repeatable-read transaction writes the order, lines and initial customer event together. Integer sen arithmetic with BigInt avoids binary rounding. Amounts must fit DECIMAL(24,2) and serialize as two-decimal strings. Snapshots duplicate customer name, address, product names and prices to retain the original commercial terms.

The global PostgreSQL sequence `order_number_seq` starts at 46 after the reserved seed range. Concurrent calls to `nextval` allocate distinct suffixes without counting rows. The service formats `PO-YYYY-NNNN` with the Malaysian year and at least four suffix digits. The sequence does not reset annually. Rollbacks can leave gaps, which are acceptable for these public references. UUIDs remain stable internal keys.

## Order lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING_SUPPLIER_APPROVAL
  PENDING_SUPPLIER_APPROVAL --> ACCEPTED
  PENDING_SUPPLIER_APPROVAL --> REJECTED
  ACCEPTED --> DISPATCHED
  DISPATCHED --> IN_TRANSIT
  IN_TRANSIT --> DELIVERED
  DELIVERED --> [*]
  REJECTED --> [*]
```

**PENDING** abbreviates `PENDING_SUPPLIER_APPROVAL` on badges. Only the supplier may advance the order along these arrows. Rejection and delivery are final. The [status service](server/services/order-status.ts) checks the transition, updates by UUID, supplier and observed status, then appends the supplier event within one transaction. An invalid move or lost race returns 409. An audit failure rolls back the update. Application operations only append history. A privileged database writer could still change it.

PostgreSQL stores instants in TIMESTAMPTZ(3), returned as UTC ISO timestamps. Business dates use Asia/Kuala_Lumpur (UTC+8), including the PO year, date filters and invoice issue date. Detailed event times display in the browser's local timezone, so a calendar day may differ.

The owning customer can download an invoice at ACCEPTED, DISPATCHED, IN_TRANSIT or DELIVERED. The server replaces the leading `PO-` with `INV-` and dates the invoice using the first acceptance event. It renders stored order and line snapshots with the current supplier name on demand. This avoids file storage but costs rendering time per request and does not archive an exact PDF.

## API reference

All paths below include the `/api` prefix. Send JSON bodies with `Content-Type: application/json`. Every POST and PATCH requires the exact matching `Origin` header, including login and logout. A missing or mismatched origin returns 403.

Login resolves the account against both company tables and refuses unknown or ambiguous IDs. The display JSON supplies choices only. The server sets an eight-hour HMAC-SHA256 signed `b2b_session` cookie with HttpOnly, SameSite=Lax, Path=/ and Secure for HTTPS. Protected requests verify the cookie and re-resolve company and role from PostgreSQL. Signing detects changes but provides neither encryption nor identity proof.

Responses are JSON with HTTP 200 unless specified. Handled errors use a string `error` field, for example `{"error":"Invalid request"}`. Protected routes can return 401 for absent or invalid sessions and 403 for disallowed roles. Unexpected server failures return 500. Out-of-scope records use the same 404 as missing records.

| Method and route | Access and input | Success | Additional errors |
|---|---|---|---|
| POST `/api/auth/login` | Public, accountId only | Identity and cookie | 400 invalid login |
| GET `/api/auth/session` | Both, cookie | Current identity | 401 |
| POST `/api/auth/logout` | Public, no body | 204, expires cookie | 403 origin |
| GET `/api/products` | Customer | Array of id, name, unitPrice | 401, 403 |
| GET `/api/shipping-addresses` | Customer | Own addresses with id, customerId, address, isPrimary, primary first | 401, 403 |
| GET `/api/orders` | Both, optional query below | Scoped page | 400 invalid query |
| POST `/api/orders` | Customer, address and items | 201 order detail | 400 input, product or overflow, 404 address |
| GET `/api/orders/{orderId}` | Both, UUID or PO number | Scoped order detail | 400 malformed key, 404 |
| PATCH `/api/orders/{orderId}/status` | Supplier, UUID only, status body | Updated detail | 400 invalid input, 404, 409 conflict |
| GET `/api/orders/{orderId}/invoice` | Customer, UUID only | application/pdf attachment named INV-….pdf | 400 invalid UUID, 404, 409 ineligible |

**Shapes.** Identity contains accountId, role, companyId and companyName. Detail returns the Order fields shown above plus `items` and `history` arrays of the corresponding records. History sorts by createdAt then id ascending. A page has `rows`, `total`, `page` and `totalPages`. Rows contain id, orderNumber, customerName, createdAt, totalQuantity, totalAmount and status.

**Listing.** Try `GET /api/orders?q=Copper&status=DELIVERED&start=2026-11-14&end=2026-11-14&page=1` as supplier.

- `q` is trimmed case-insensitive literal substring search on PO number, plus customer name snapshot for suppliers. Blank means all. NUL is invalid.
- `status` uses the stored enum. `start` and `end` are inclusive creation dates in YYYY-MM-DD format. The upper bound excludes the following midnight. Omit unused filters. Reversed dates, repeated keys and unknown keys fail validation.
- `page` is a positive safe integer without leading zeros, default 1. Results sort newest first, then UUID descending, ten per page. Oversized pages clamp to the last page. Empty results return page 1 and totalPages 0.

**Example requests.** Zod rejects extra body fields. To sign in with `POST /api/auth/login`, send an account ID of 1–128 characters without whitespace or control characters.

```json
{"accountId":"fern"}
```

With Fern's cookie, send this to `POST /api/orders`. Use UUIDs from the address and product endpoints. Supply at least one product, each once, with integer quantities from 1 to 2147483647. The server supplies prices and company IDs.

```json
{
  "shippingAddressId": "5f9544ec-8ba6-441b-bdbb-1d22cb27e13f",
  "items": [{"productId":"f09579d9-20f1-44a6-a5bd-6ad69ced94c8","quantity":2}]
}
```

Use the returned `id` for `PATCH /api/orders/{orderId}/status` after logging in as `harbor`. Only the detail GET also accepts a public number such as `PO-2026-0045`.

```json
{"status":"ACCEPTED"}
```

## Developer setup

Use Node.js 24 with npm (the Docker and CI baseline), Git, a POSIX shell and Docker. Start with the quick-start `.env` using the default ports. Stop the containerized app before using the same web port. For a separate development dataset use a different Compose project and stop conflicting services first.

```sh
npm ci
docker compose up -d --wait postgres
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
npm run dev
```

Open [the development server](http://localhost:3000). Prisma generates the client under `generated/prisma`. Use `npx prisma migrate dev --name describe_change` only when authoring a schema change on a disposable development database. Review and version the SQL, including custom checks and indexes. Use `migrate deploy` to apply existing migrations in setup, CI and deployment. Regenerate after schema changes.

Use `npm run lint`, `npx next typegen` and `npx tsc --noEmit` for static checks. Stop development before `npm run build`. The package also defines `npm start` as `next start`. Use Compose for the packaged standalone server.

## Testing and quality assurance

| Suite | Cases | Focus |
|---|---:|---|
| Vitest unit | 16 | Session logic, validation, money, dates, lifecycle and invoice rules |
| Vitest PostgreSQL integration | 37 | Route handlers, ownership, concurrent creation, competing transitions, rollback on history failure and PDF behavior |
| Playwright Chromium | 24 | Sign-in, navigation, customer lists, mobile layout, filters, tracking and form regressions |

These 77 cases are the suite inventory. Run them against **dedicated disposable databases**. The guards require PostgreSQL on 127.0.0.1:5432 with the exact names below. Use the development setup above, keep port 3100 free and create the two databases once. Replace `orders` if you changed POSTGRES_USER.

```sh
docker compose exec postgres createdb -U orders b2b_orders_auth_test
docker compose exec postgres createdb -U orders b2b_orders_e2e_test
```

In the same POSIX shell, replace PASSWORD below with your generated hex password. Keep the demonstration DATABASE_URL unchanged in `.env`. The inline overrides target only the integration setup commands.

```sh
export TEST_DATABASE_URL=postgresql://orders:PASSWORD@127.0.0.1:5432/b2b_orders_auth_test
export E2E_DATABASE_URL=postgresql://orders:PASSWORD@127.0.0.1:5432/b2b_orders_e2e_test
DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate deploy
DATABASE_URL="$TEST_DATABASE_URL" npx prisma db seed
APP_ORIGIN=https://shop.example npm test
npx playwright install chromium
npm run test:e2e
```

TEST_DATABASE_URL and E2E_DATABASE_URL are host-only, required for their respective suites with no default. Alternatively the runners read them from `.env.test.local` and `.env.e2e.local` respectively. Use the exports above for provisioning. The Vitest origin matches the synthetic requests. For focused runs use `npm run test:unit`, `APP_ORIGIN=https://shop.example npm run test:integration` or `APP_ORIGIN=https://shop.example npm run test:watch`.

Vitest serializes files and checks the connected database. Playwright verifies the database name, migrates it, truncates and reseeds its tables before each test and resets it at teardown. One worker uses a separate Next.js development copy under `build/.playwright` with its own secret and origin. The server command uses POSIX utilities. On Windows use a Linux shell environment such as WSL with the project and tools installed there.

For selected checkpoints, RED established failing scenarios before implementation, GREEN supplied the behavior and refactoring retained the regression checks. Human acceptance included returning to New Order after submission, a workflow the earlier suite missed. Use the walkthrough above for a cross-role acceptance pass. See [AI usage and review](AI_USAGE.md).

[GitHub Actions](.github/workflows/ci.yml) runs on branch pushes, pull requests targeting main and manual dispatch. Ubuntu 24.04 runs PostgreSQL 17 and Node 24. CI installs locked packages, creates a temporary signing secret, generates Prisma, provisions separate databases, migrates and seeds the application and integration databases, then runs ESLint, Next type generation, TypeScript, Vitest, Chromium installation, Playwright and a production build. Failed browser runs have a report and trace upload step. CI does not deploy.

## Docker and release workflow

The [Dockerfile](Dockerfile) uses Node 24 Debian slim stages. A dependency stage runs npm ci and Prisma generation. A separate build produces Next.js standalone output. The runtime copies the server bundle, static assets and public files. Both init and runtime run as the non-root node user.

[.dockerignore](.dockerignore) allowlists build inputs and excludes local environment files. Prisma generation and compilation use the temporary URL `postgresql://localhost/unused`. Real credentials stay outside those image build steps. [Compose](compose.yaml) injects runtime settings into the relevant services. Environment variables remain readable to sufficiently privileged operators and provide no encrypted secret storage.

1. PostgreSQL persists in the named postgres_data volume and reports readiness via pg_isready.
2. Under the deployment profile, init waits for database health, runs Prisma migrate deploy and executes the seed program.
3. The app waits for successful initialization, runs `node server.js` and checks HTTP success on /login. Both published ports bind to host loopback.

### Promotion and local deployment

Use short-lived feature and fix branches for reviewed changes into `main`. For release preparation, use a `version/vX.Y.Z` branch and manually update package metadata, for example `npm version 1.0.0 --no-git-tag-version`. Review the package and lockfile changes before promotion. The owner controls commits, merges and promotion to `release`. These are workflow conventions. The deployment command requires a published release branch.

From a clean local `release` checkout with origin access, Git, a POSIX shell, Node/npm, Docker and a configured `.env`, run `npm run deploy:local`.

- [Synchronization](scripts/sync-release.sh) checks branch and tracked/untracked cleanliness, fetches origin/release, checks the remote-tracking reference, fast-forwards only, verifies HEAD equals the fetched commit and checks cleanliness again.
- [Deployment](scripts/deploy-local.mjs) reads the synchronized package version, checks its presence and commit format, then checks Docker, Compose and key configuration values. It does not compare the version to a tag.
- It rebuilds app and init, waits for PostgreSQL, recreates init for migrations and seed, then recreates the app and waits for health. Success reports version, commit and URL. The database volume remains in place. A later failure can occur after migrations have succeeded.

This is manually triggered local automation. Compose keeps a single-machine demo reproducible without maintaining a Kubernetes cluster. It leaves hosted rollout, availability and operational recovery to future infrastructure.

## Engineering trade-offs and limitations

- **Data integrity.** Relational constraints and multi-table transactions suit related orders, lines and audit events. Prisma adds typed access and migration history but custom PostgreSQL rules still require SQL review. Conditional updates prevent conflicting decisions, at the cost of asking a stale client to refresh.
- **Contracts and lists.** Shared TypeScript types help during development. Zod checks external inputs at runtime. Keeping schemas aligned takes maintenance. Server filtering and offset pagination limit transfer and preserve company scope, but deep offsets and substring searches can become expensive.
- **Identity.** Signed cookies avoid a session table. Anyone can select a fictional identity. There is no User entity. Environment choices keep demo setup simple but duplicate seed metadata. A database-backed picker could remove drift. Real use would require an identity provider and user-to-company membership checks.
- **Operations.** There are no payment, courier or inventory integrations, rejection reasons, customer edits or cancellations. Creation has no idempotency key. Check My Orders after an uncertain response before resubmitting. Future work includes idempotent creation, stronger database-level audit protections, monitoring and hosted deployment.
- **Catalog and profiles.** PRODUCT_MANAGEMENT, CUSTOMER_PROFILE and SHIPPING_ADDRESS_MANAGEMENT are seeded disabled. Product and address administration would require additional workflows and authorization.
