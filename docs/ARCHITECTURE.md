# System architecture
```mermaid
flowchart LR
 Browser[React and TanStack Query] --> Web[Vite or nginx]
 Web -->|/api/v1| API[FastAPI]
 API --> Services[Workflow, GIS, analytics, identity]
 Services -->|SQLAlchemy| DB[(PostgreSQL)]
 Services --> Files[(Private photo volume)]
 Import[Python importer] --> DB
 Browser -->|visible tiles| OSM[OpenStreetMap]
```
The modular monolith keeps a report, its task and the audit trail in one transaction. A single same-origin gateway avoids cross-origin credentials. Synchronous routes use request-scoped sessions. PostgreSQL JSONB preserves source geometry without requiring a spatial extension. Geodesic checks run in Python on a bounded candidate set. The browser converts GeoJSON through Leaflet. Public infrastructure and staff records have separate projections.

## Modules

| Module | Responsibility |
|---|---|
| backend/app/main.py | HTTP boundary, typed projections, errors and endpoint composition |
| identity.py and db.py | Settings, database dependency, employee sessions, roles and rate limits |
| models.py and schemas.py | Relational constraints and input/output contracts |
| workflow.py | State machine, severity scoring, transaction mutations and audit events |
| queries.py | Reusable ownership and search predicates, paging, SQL aggregates |
| storage.py | Image verification, EXIF removal, generated names and failure cleanup |
| scripts | Importer, optional OSM extraction and demo generation |
| frontend/src/api.ts | Shared TypeScript contracts, API transport, CSRF and query cache |
| Public, Map, ui | Public pages, interactive GIS, native dialogs, uploads and feedback |
| Panel, Records, Chart | Role navigation, staff workflows, tables and lazy-loaded analytics |

## Report lifecycle

```mermaid
stateDiagram-v2
    [*] --> NEW
    NEW --> UNDER_REVIEW : record severity
    UNDER_REVIEW --> REJECTED : reason required
    UNDER_REVIEW --> APPROVED : select final priority
    APPROVED --> ASSIGNED : choose active worker
    ASSIGNED --> IN_PROGRESS : assignee starts
    IN_PROGRESS --> PENDING_VERIFICATION : work description and photos
    PENDING_VERIFICATION --> IN_PROGRESS : correction reason
    PENDING_VERIFICATION --> RESOLVED : supervisor verifies
    REJECTED --> [*]
    RESOLVED --> [*]
```

## Supervisor reports

A supervisor can submit a multipart form to `POST /api/v1/reports/supervisor`. The service creates the issue and records review and approval in one transaction. Severity is required. The suggested priority is used unless the supervisor supplies a final priority. Providing a worker ID adds assignment to the same transaction. Without a worker, the approved report remains in the assignment queue. Only an assigned task can carry instructions. The authenticated supervisor is the actor on the initial history event and the uploader of the optional issue photo. Public submissions keep an anonymous initial event.

## Maintenance transaction

```mermaid
sequenceDiagram
    actor S as Supervisor
    participant A as FastAPI
    participant D as PostgreSQL
    actor W as Assigned worker
    S->>A: Assign approved report
    A->>D: Lock report and worker, insert task and event
    W->>A: Start task
    A->>D: Record first start, update both states
    loop Until accepted
        W->>A: Submit description and 1 to 5 photos
        A->>D: Save metadata and mark pending verification
        alt Correction needed
            S->>A: Return with reason
            A->>D: Restore in progress and append reason
        else Work accepted
            S->>A: Verify
            A->>D: Resolve report, complete task and insert history atomically
        end
    end
```

Each command reloads the employee from the database and locks the report before checking the relevant edge. A session commits once after the service returns. Closing the session rolls back failed changes. Uploads written by unsuccessful requests are removed. A process crash during a write can still leave an orphan file. A filesystem and SQL database cannot share the same atomic commit here.

## Decision support

These are academic assumptions. A new report gets a provisional base of 2. During review the supervisor selects minor (1), partial (2) or unusable (3). An unusable path or surface scores 5. A previous non-rejected report in the same category within 250 m and within the 30 days preceding creation adds 2 once. SQL filters candidates by category, time, demo flag and state. The current row is excluded and pyproj computes WGS84 geodesic distance. The threshold and window are configurable. Scores 1–2 are low, 3–4 medium and 5 or more high. The explanation, original recommendation and approved priority remain separate.

## Queries and access

* Pending includes all unresolved, non-rejected reports. Effective priority uses the approved value when available. Workload counts open assignments. Completion counts require sign-off.
* Average response hours use the first task start minus report creation. Average resolution uses resolution minus report creation. SQL AVG skips missing values. Data is grouped by Istanbul calendar month and date filters use inclusive Istanbul report creation dates.
* A signed expiring JWT is in a SameSite Strict HttpOnly cookie. A random claim must match the X-CSRF request header on authenticated writes. The client obtains it from a separate readable cookie. Logout and account edits increment the user version, invalidating previous logins. Query state clears on account changes. No role from a form determines access.
* The public issue endpoint accepts no citizen identity and returns only a success flag. Report images require a checked staff session. Staff authorization is also applied to events, analytics, task details, maintenance and photo endpoints. Staff actions operate only on personal assignments for the worker role.
