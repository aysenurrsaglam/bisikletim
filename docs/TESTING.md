# Verification guide

## Isolation

Use a development PostgreSQL instance on loopback and the credentials in the root .env. Start the Compose database and create the test databases **once**. Skip the createdb commands if the databases already exist. Neither test suite requires truncating the application database.

```sh
docker compose up -d db --wait
docker compose exec -T db createdb -U bike bike_test
docker compose exec -T db createdb -U bike bike_e2e
```

The Python suite sets DB_NAME before importing the engine, checks the database name, applies Alembic migrations and wraps each test in an outer transaction. API commits release savepoints. Pytest rolls back the outer transaction and uses a temporary image folder. The development database is untouched.

```sh
cd backend
uv sync --frozen --python 3.12
uv run ruff check .
uv run ruff format --check .
uv run pytest -q
```

Coverage includes credentials, session invalidation, account activation, CSRF, last-admin protection, personnel ordering, deletion, email reuse, preserved maintenance history, role and object access, public inputs, invalid and excessive photos, throttling, priority thresholds, proximity, rejection, assignment, corrections, duplicate approval, history, time averages, geographic transformation and import replay.

## Browser suite

Install Chrome, Node 22.20, uv and the native backend dependencies. Set DEMO_PASSWORD in .env before first use. From the frontend directory run the following commands.

```sh
npm ci
npm run lint
npm run build
npm test
SHOTS=1 npm test
```

If Chrome is unavailable, run `npx playwright install chromium` and set `PW_CHANNEL=chromium`. The verified configuration uses local Chrome. The Playwright configuration starts a test server on 8001 and Vite on 5174. It applies migrations, imports the inventory and seeds bike_e2e. A separate signing key and uploads/e2e subdirectory isolate this server. The suite verifies the readiness response identifies the isolated DB before submitting forms. Keep the test password stable. Test cases and fictional users accumulate in bike_e2e, so screenshot counts vary.

* The home check verifies layer attachment and document width at 1440, 1024, 768 and 390 pixels.
* The workflow uploads a citizen photo, reviews and overrides priority, assigns Ada Örnek, verifies another worker gets HTTP 403, uploads work evidence, signs off, checks history and confirms the increased admin count. Visible area, pie and bar shapes are asserted. Filtered counts are compared to the API.
* The navigation scenario checks access redirects, failed login, incomplete form, layers, a forbidden route, loading and an empty task list.
* Mobile personnel administration exercises navigation, employee creation, role selection, deactivation, cancellation and confirmed deletion followed by a reload.
* Direct supervisor reporting covers severity validation, assignment with instructions, worker visibility and access to the creation form. A second scenario checks deferred assignment from an approved report.

SHOTS=1 checks the additional pages at all four widths and writes representative desktop and phone screenshots to [screenshots](screenshots/). Failed Playwright assertions leave local diagnostics in frontend/test-results. OpenStreetMap is an external dependency. Tile requests interrupted during resizes may be cancelled by the browser. A 403 in the unauthorized worker step is intentional.

## Recorded run on 14 December 2026

| Check | Result |
|---|---|
| PostgreSQL 17, migration upgrade and Alembic check | Passed, no schema drift |
| Initial inventory and repeat import | 50 paths and 26 points, then 76 skipped and no invalid records |
| Seed and repeat seed | 84 demo reports, second execution skipped existing data |
| Python 3.12 Pytest | 27 passed |
| Ruff, ESLint, Prettier and strict TypeScript production build | Passed |
| Local Chrome with Playwright | 6 passed |
| Compose | Three services started, PostgreSQL and API health checks passed |
| Built site smoke test | Public counts, admin login, visible chart and all 27 verified demo tasks' maintenance images succeeded |

The screenshot pass caught a zero-width Recharts wrapper. Removing the limiting CSS restored charts. Additional refinements included a two-row analytics grid, mobile status spacing, a recent activity list and a clearer open-report filter. The chart module now loads on demand. The mobile employee test originally used an ambiguous substring label, corrected to target the role combobox. The complete suite passed after that change.

The Python run reports a Starlette TestClient deprecation warning about httpx. Build warnings concern a Zod annotation and the JavaScript bundle size. These checks are functional and visual QA, with no claim of formal accessibility certification, high-load or cross-browser coverage.
