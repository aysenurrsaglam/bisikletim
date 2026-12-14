# PostgreSQL database

Alembic revision `d33478abd5f2` creates seven tables. Revision `63bc2d019ea0` adds personnel deletion. All primary keys are integer identifiers. Timestamps use PostgreSQL timestamptz and the database connection operates in UTC.

```mermaid
erDiagram
    USERS ||--o{ REPORTS : reviews
    USERS ||--o{ TASKS : assigns
    USERS ||--o{ TASKS : performs
    USERS ||--o{ MAINTENANCE_HISTORY : approves
    USERS ||--o{ MAINTENANCE_HISTORY : performs
    USERS o|--o{ PHOTOS : uploads
    USERS o|--o{ STATUS_HISTORY : changes
    INFRASTRUCTURE o|--o{ REPORTS : locates
    REPORTS ||--o| TASKS : generates
    REPORTS ||--o| MAINTENANCE_HISTORY : closes
    TASKS ||--o| MAINTENANCE_HISTORY : records
    REPORTS o|--o| PHOTOS : evidence
    TASKS o|--o{ PHOTOS : work
    REPORTS ||--|{ STATUS_HISTORY : tracks
    TASKS o|--o{ STATUS_HISTORY : references
    USERS {
        int id PK
        string email UK
        string password_hash
        string role
        boolean is_active
        datetime deleted_at
        int version
    }
    INFRASTRUCTURE {
        int id PK
        string external_source_id UK
        jsonb geometry
        jsonb source_properties
        float length_m
    }
    REPORTS {
        int id PK
        int infrastructure_id FK
        int reviewed_by FK
        string status
        string suggested_priority
        string final_priority
        jsonb priority_factors
        boolean is_demo
    }
    TASKS {
        int id PK
        int report_id FK,UK
        int assigned_to FK
        int assigned_by FK
        string status
        datetime started_at
        datetime submitted_at
        datetime completed_at
    }
    MAINTENANCE_HISTORY {
        int id PK
        int task_id FK,UK
        int report_id FK,UK
        int performed_by FK
        int approved_by FK
        string description
    }
    PHOTOS {
        int id PK
        int task_id FK
        int report_id FK,UK
        string storage_path UK
    }
    STATUS_HISTORY {
        int id PK
        int report_id FK
        int task_id FK
        string previous_status
        string new_status
        string notes
    }
```

## Invariants and access paths

Administrators can delete another employee through `DELETE /api/v1/users/{uid}`. The operation rejects open assignments and protects the last active administrator. Deletion sets deleted_at, clears email, password hash and district, disables login and invalidates sessions. The employee ID, role and name remain for historical attribution. A replacement account can use the previous email with a new ID. Deletion is distinct from reversible deactivation. Running the seed again skips an existing demo installation.

* Roles, states, priority levels, asset kinds, score positivity and location bounds have database checks. API validation additionally constrains category, district and text lengths. Optional infrastructure links allow reports about unlisted sites.
* A row lock on the report serializes transitions. A unique task per report keeps all corrections on the original assignment. Approval inserts a single maintenance row with both report and task uniqueness. State events and new image metadata commit with the transition.
* A photo check enforces one owner. Nullable unique report_id allows one issue image per report and multiple work images with null report_id. Work photos accumulate across corrections. Status events preserve each submitted description. Files use generated names in the private uploads directory.
* The worker list and analytics use assignment predicates before aggregation. The server checks ownership again on details, events and images. Updates to employee roles and activation are serialized to protect the last administrator. Foreign keys have no cascading deletes.
* Indexed fields include creation times, category, district, status, final priority, assignee and event report ID. JSONB is appropriate for this snapshot. A larger inventory could use PostGIS for indexed distance and boundary queries.

Run `uv run alembic upgrade head` and `uv run alembic check` from backend. Future revisions should use `uv run alembic revision --autogenerate -m "describe change"` followed by review and migration on an isolated database. Back up the database and uploads together before changing a populated installation.
