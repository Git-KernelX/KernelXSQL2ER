/*
===============================================================================
KERNELX SQL2ER — SQL TORTURE BENCHMARK v2
===============================================================================

Purpose:
  Push an SQL -> ER parser/renderer to its practical limits.

Target:
  PostgreSQL 15+ / PostgreSQL 16+ syntax.

Important:
  This is intentionally NOT a single "normal" application schema.
  It is a parser torture suite containing:
    - normal and quoted identifiers
    - multiple schemas
    - reserved words
    - domains
    - enums
    - composite types
    - arrays
    - JSON/JSONB
    - UUID/identity/serial
    - generated columns
    - defaults
    - PK / composite PK
    - UNIQUE / composite UNIQUE
    - NOT NULL
    - CHECK / complex CHECK
    - DEFERRABLE constraints
    - named constraints
    - ON DELETE / ON UPDATE actions
    - composite foreign keys
    - MATCH FULL
    - self references
    - multiple FKs to the same table
    - circular references
    - many-to-many junctions
    - association entities
    - nullable FKs
    - partitioned tables
    - inheritance
    - table-like constructs
    - ALTER TABLE constraints
    - indexes / partial indexes / expression indexes
    - exclusion constraints
    - views
    - materialized views
    - recursive views
    - comments
    - sequences
    - functions/triggers (should not become ER entities)
    - temporary/unlogged tables
    - quoted mixed-case names
    - reserved words as identifiers
    - unusual data types

Recommended SQL2ER behavior:
  1. Parse everything safely.
  2. Build an intermediate schema model.
  3. Treat TABLEs as entities.
  4. Treat PK/UNIQUE/FK constraints as relationship metadata.
  5. Optionally expose domains/enums/types/indexes/views as metadata.
  6. Do NOT invent relationships from column-name similarity.
  7. Do NOT treat views/functions/indexes as ordinary entities by default.
===============================================================================
*/


-- ============================================================================
-- 00. CLEANUP
-- ============================================================================

DROP SCHEMA IF EXISTS torture CASCADE;
DROP SCHEMA IF EXISTS "Quoted Schema" CASCADE;
DROP SCHEMA IF EXISTS commerce CASCADE;
DROP SCHEMA IF EXISTS hr CASCADE;
DROP SCHEMA IF EXISTS geo CASCADE;
DROP SCHEMA IF EXISTS legacy CASCADE;
DROP SCHEMA IF EXISTS audit CASCADE;


-- ============================================================================
-- 01. SCHEMAS
-- ============================================================================

CREATE SCHEMA torture;
CREATE SCHEMA commerce;
CREATE SCHEMA hr;
CREATE SCHEMA geo;
CREATE SCHEMA legacy;
CREATE SCHEMA audit;
CREATE SCHEMA "Quoted Schema";


-- ============================================================================
-- 02. ENUMS
-- ============================================================================

CREATE TYPE torture.user_status AS ENUM (
    'ACTIVE',
    'INACTIVE',
    'SUSPENDED',
    'DELETED'
);

CREATE TYPE torture.payment_status AS ENUM (
    'PENDING',
    'AUTHORIZED',
    'CAPTURED',
    'FAILED',
    'REFUNDED'
);

CREATE TYPE torture.device_type AS ENUM (
    'WEB',
    'MOBILE',
    'TABLET',
    'API',
    'OTHER'
);


-- ============================================================================
-- 03. DOMAINS
-- ============================================================================

CREATE DOMAIN torture.email_address AS TEXT
    CHECK (VALUE ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$');

CREATE DOMAIN torture.positive_money AS NUMERIC(18,2)
    CHECK (VALUE >= 0);

CREATE DOMAIN torture.non_empty_text AS TEXT
    CHECK (length(btrim(VALUE)) > 0);

CREATE DOMAIN torture.country_code AS CHAR(2)
    CHECK (VALUE ~ '^[A-Z]{2}$');


-- ============================================================================
-- 04. COMPOSITE TYPES
-- ============================================================================

CREATE TYPE torture.address_type AS (
    line1 TEXT,
    line2 TEXT,
    city TEXT,
    state TEXT,
    postal_code TEXT,
    country torture.country_code
);

CREATE TYPE torture.geo_point AS (
    latitude NUMERIC(9,6),
    longitude NUMERIC(9,6)
);


-- ============================================================================
-- 05. CORE ENTITY
-- ============================================================================

CREATE TABLE torture.organization (
    organization_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_code VARCHAR(30) NOT NULL UNIQUE,

    organization_name torture.non_empty_text NOT NULL,

    status torture.user_status NOT NULL DEFAULT 'ACTIVE',

    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

    tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT chk_org_metadata_object
        CHECK (jsonb_typeof(metadata) = 'object')
);


-- ============================================================================
-- 06. SIMPLE ENTITY WITH EVERYDAY TYPES
-- ============================================================================

CREATE TABLE torture.person (
    person_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    organization_id UUID NOT NULL,

    external_id VARCHAR(100),

    first_name VARCHAR(100) NOT NULL,

    middle_name VARCHAR(100),

    last_name VARCHAR(100),

    display_name TEXT GENERATED ALWAYS AS (
        trim(
            concat_ws(
                ' ',
                first_name,
                middle_name,
                last_name
            )
        )
    ) STORED,

    email torture.email_address,

    phone VARCHAR(40),

    birth_date DATE,

    birth_time TIME,

    birth_timestamp TIMESTAMPTZ,

    salary torture.positive_money,

    percentage NUMERIC(7,4)
        CHECK (percentage >= 0 AND percentage <= 100),

    active BOOLEAN NOT NULL DEFAULT TRUE,

    settings JSONB NOT NULL DEFAULT '{}'::jsonb,

    labels TEXT[],

    address torture.address_type,

    location torture.geo_point,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_person_org_external
        UNIQUE (organization_id, external_id),

    CONSTRAINT fk_person_organization
        FOREIGN KEY (organization_id)
        REFERENCES torture.organization(organization_id)
        ON DELETE CASCADE
);


-- ============================================================================
-- 07. SELF-REFERENCE
-- ============================================================================

ALTER TABLE torture.person
ADD COLUMN manager_id BIGINT;

ALTER TABLE torture.person
ADD CONSTRAINT fk_person_manager
FOREIGN KEY (manager_id)
REFERENCES torture.person(person_id)
ON DELETE SET NULL;


-- ============================================================================
-- 08. DEPARTMENT
-- ============================================================================

CREATE TABLE hr.department (
    department_id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,

    organization_id UUID NOT NULL,

    department_code VARCHAR(30) NOT NULL,

    department_name torture.non_empty_text NOT NULL,

    parent_department_id BIGINT,

    budget torture.positive_money DEFAULT 0,

    CONSTRAINT uq_department_org_code
        UNIQUE (organization_id, department_code),

    CONSTRAINT fk_department_org
        FOREIGN KEY (organization_id)
        REFERENCES torture.organization(organization_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_department_parent
        FOREIGN KEY (parent_department_id)
        REFERENCES hr.department(department_id)
        ON DELETE SET NULL
);


-- ============================================================================
-- 09. EMPLOYEE — MULTIPLE RELATIONSHIPS TO SAME TARGET
-- ============================================================================

CREATE TABLE hr.employee (
    employee_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    person_id BIGINT NOT NULL UNIQUE,

    department_id BIGINT,

    reports_to_employee_id BIGINT,

    mentor_employee_id BIGINT,

    emergency_contact_person_id BIGINT,

    employee_number VARCHAR(50) NOT NULL UNIQUE,

    joined_at DATE NOT NULL DEFAULT CURRENT_DATE,

    left_at DATE,

    CONSTRAINT fk_employee_person
        FOREIGN KEY (person_id)
        REFERENCES torture.person(person_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_employee_department
        FOREIGN KEY (department_id)
        REFERENCES hr.department(department_id)
        ON DELETE SET NULL,

    CONSTRAINT fk_employee_manager
        FOREIGN KEY (reports_to_employee_id)
        REFERENCES hr.employee(employee_id)
        ON DELETE SET NULL,

    CONSTRAINT fk_employee_mentor
        FOREIGN KEY (mentor_employee_id)
        REFERENCES hr.employee(employee_id)
        ON DELETE SET NULL,

    CONSTRAINT fk_employee_emergency_person
        FOREIGN KEY (emergency_contact_person_id)
        REFERENCES torture.person(person_id)
        ON DELETE SET NULL,

    CONSTRAINT chk_employee_dates
        CHECK (left_at IS NULL OR left_at >= joined_at)
);


-- ============================================================================
-- 10. PROJECT
-- ============================================================================

CREATE TABLE torture.project (
    project_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    organization_id UUID NOT NULL,

    project_code VARCHAR(40) NOT NULL,

    project_name torture.non_empty_text NOT NULL,

    project_status VARCHAR(30) NOT NULL DEFAULT 'PLANNED'
        CHECK (
            project_status IN (
                'PLANNED',
                'ACTIVE',
                'PAUSED',
                'DONE',
                'CANCELLED'
            )
        ),

    budget torture.positive_money,

    start_date DATE,

    end_date DATE,

    owner_person_id BIGINT,

    CONSTRAINT uq_project_org_code
        UNIQUE (organization_id, project_code),

    CONSTRAINT fk_project_org
        FOREIGN KEY (organization_id)
        REFERENCES torture.organization(organization_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_project_owner
        FOREIGN KEY (owner_person_id)
        REFERENCES torture.person(person_id)
        ON DELETE SET NULL,

    CONSTRAINT chk_project_dates
        CHECK (
            end_date IS NULL
            OR start_date IS NULL
            OR end_date >= start_date
        )
);


-- ============================================================================
-- 11. CLASSIC M:N JUNCTION WITH PAYLOAD
-- ============================================================================

CREATE TABLE torture.project_member (
    project_id BIGINT NOT NULL,

    person_id BIGINT NOT NULL,

    role_name VARCHAR(100) NOT NULL,

    allocation_percent NUMERIC(5,2) NOT NULL DEFAULT 100
        CHECK (
            allocation_percent > 0
            AND allocation_percent <= 100
        ),

    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    PRIMARY KEY (project_id, person_id),

    CONSTRAINT fk_project_member_project
        FOREIGN KEY (project_id)
        REFERENCES torture.project(project_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_project_member_person
        FOREIGN KEY (person_id)
        REFERENCES torture.person(person_id)
        ON DELETE CASCADE
);


-- ============================================================================
-- 12. COMPOSITE KEY PARENT
-- ============================================================================

CREATE TABLE torture.region (
    country_code torture.country_code NOT NULL,

    region_code VARCHAR(20) NOT NULL,

    region_name VARCHAR(100) NOT NULL,

    PRIMARY KEY (country_code, region_code)
);


-- ============================================================================
-- 13. COMPOSITE FOREIGN KEY
-- ============================================================================

CREATE TABLE torture.city (
    country_code torture.country_code NOT NULL,

    region_code VARCHAR(20) NOT NULL,

    city_code VARCHAR(30) NOT NULL,

    city_name VARCHAR(150) NOT NULL,

    PRIMARY KEY (country_code, region_code, city_code),

    CONSTRAINT fk_city_region
        FOREIGN KEY (country_code, region_code)
        REFERENCES torture.region(country_code, region_code)
        ON DELETE CASCADE
);


-- ============================================================================
-- 14. COMPOSITE FK + MATCH FULL + DEFERRABLE
-- ============================================================================

CREATE TABLE torture.branch (
    branch_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    country_code torture.country_code,

    region_code VARCHAR(20),

    branch_code VARCHAR(30) NOT NULL,

    branch_name VARCHAR(150) NOT NULL,

    CONSTRAINT uq_branch_code
        UNIQUE (branch_code),

    CONSTRAINT fk_branch_region
        FOREIGN KEY (country_code, region_code)
        REFERENCES torture.region(country_code, region_code)
        MATCH FULL
        ON DELETE SET NULL
        DEFERRABLE INITIALLY DEFERRED
);


-- ============================================================================
-- 15. OPTIONAL FK / UNIQUE FK => 1:1
-- ============================================================================

CREATE TABLE torture.person_profile (
    person_id BIGINT PRIMARY KEY,

    bio TEXT,

    avatar_url TEXT,

    preferences JSONB,

    CONSTRAINT fk_profile_person
        FOREIGN KEY (person_id)
        REFERENCES torture.person(person_id)
        ON DELETE CASCADE
);


-- ============================================================================
-- 16. MULTI-ROLE FK TO SAME TABLE
-- ============================================================================

CREATE TABLE torture.document (
    document_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    created_by BIGINT NOT NULL,

    approved_by BIGINT,

    archived_by BIGINT,

    title torture.non_empty_text NOT NULL,

    body TEXT,

    version INTEGER NOT NULL DEFAULT 1,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT fk_document_creator
        FOREIGN KEY (created_by)
        REFERENCES torture.person(person_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_document_approver
        FOREIGN KEY (approved_by)
        REFERENCES torture.person(person_id)
        ON DELETE SET NULL,

    CONSTRAINT fk_document_archiver
        FOREIGN KEY (archived_by)
        REFERENCES torture.person(person_id)
        ON DELETE SET NULL
);


-- ============================================================================
-- 17. CIRCULAR RELATIONSHIP — TWO TABLES
-- ============================================================================

CREATE TABLE torture.company_asset (
    asset_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    asset_code VARCHAR(50) NOT NULL UNIQUE,

    primary_document_id UUID,

    asset_name VARCHAR(150) NOT NULL
);

CREATE TABLE torture.asset_document (
    document_id UUID PRIMARY KEY,

    asset_id BIGINT NOT NULL,

    description TEXT,

    CONSTRAINT fk_asset_document_asset
        FOREIGN KEY (asset_id)
        REFERENCES torture.company_asset(asset_id)
        ON DELETE CASCADE
);

ALTER TABLE torture.company_asset
ADD CONSTRAINT fk_asset_primary_document
FOREIGN KEY (primary_document_id)
REFERENCES torture.asset_document(document_id)
ON DELETE SET NULL;


-- ============================================================================
-- 18. DEFERRABLE UNIQUE CONSTRAINT
-- ============================================================================

CREATE TABLE torture.serialized_resource (
    resource_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    organization_id UUID NOT NULL,

    serial_number VARCHAR(100) NOT NULL,

    CONSTRAINT uq_serialized_resource
        UNIQUE (organization_id, serial_number)
        DEFERRABLE INITIALLY IMMEDIATE,

    CONSTRAINT fk_resource_org
        FOREIGN KEY (organization_id)
        REFERENCES torture.organization(organization_id)
);


-- ============================================================================
-- 19. EXCLUSION CONSTRAINT / RANGE TYPE
-- ============================================================================

CREATE TABLE torture.room_booking (
    booking_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    room_id BIGINT NOT NULL,

    person_id BIGINT NOT NULL,

    booking_period TSRANGE NOT NULL,

    purpose TEXT,

    CONSTRAINT fk_booking_person
        FOREIGN KEY (person_id)
        REFERENCES torture.person(person_id)
        ON DELETE CASCADE,

    CONSTRAINT no_room_overlap
        EXCLUDE USING gist (
            room_id WITH =,
            booking_period WITH &&
        )
);


-- ============================================================================
-- 20. ROOM
-- ============================================================================

CREATE TABLE torture.room (
    room_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    room_code VARCHAR(30) NOT NULL UNIQUE,

    building VARCHAR(100),

    capacity INTEGER NOT NULL
        CHECK (capacity > 0)
);


ALTER TABLE torture.room_booking
ADD CONSTRAINT fk_booking_room
FOREIGN KEY (room_id)
REFERENCES torture.room(room_id)
ON DELETE CASCADE;


-- ============================================================================
-- 21. E-COMMERCE CUSTOMER
-- ============================================================================

CREATE TABLE commerce.customer (
    customer_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID,

    customer_number VARCHAR(50) NOT NULL,

    email torture.email_address,

    full_name torture.non_empty_text NOT NULL,

    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_customer_org_number
        UNIQUE (organization_id, customer_number),

    CONSTRAINT fk_customer_org
        FOREIGN KEY (organization_id)
        REFERENCES torture.organization(organization_id)
        ON DELETE SET NULL
);


-- ============================================================================
-- 22. CUSTOMER ADDRESS
-- ============================================================================

CREATE TABLE commerce.customer_address (
    address_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    customer_id UUID NOT NULL,

    address torture.address_type NOT NULL,

    is_default BOOLEAN NOT NULL DEFAULT FALSE,

    CONSTRAINT fk_customer_address_customer
        FOREIGN KEY (customer_id)
        REFERENCES commerce.customer(customer_id)
        ON DELETE CASCADE
);


-- ============================================================================
-- 23. CATEGORY TREE
-- ============================================================================

CREATE TABLE commerce.category (
    category_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    parent_category_id BIGINT,

    category_code VARCHAR(50) NOT NULL UNIQUE,

    category_name VARCHAR(150) NOT NULL,

    CONSTRAINT fk_category_parent
        FOREIGN KEY (parent_category_id)
        REFERENCES commerce.category(category_id)
        ON DELETE SET NULL
);


-- ============================================================================
-- 24. PRODUCT
-- ============================================================================

CREATE TABLE commerce.product (
    product_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    category_id BIGINT,

    sku VARCHAR(100) NOT NULL UNIQUE,

    product_name torture.non_empty_text NOT NULL,

    price torture.positive_money NOT NULL,

    attributes JSONB NOT NULL DEFAULT '{}'::jsonb,

    search_text TEXT GENERATED ALWAYS AS (
        lower(product_name || ' ' || coalesce(attributes->>'brand', ''))
    ) STORED,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT fk_product_category
        FOREIGN KEY (category_id)
        REFERENCES commerce.category(category_id)
        ON DELETE SET NULL
);


-- ============================================================================
-- 25. PRODUCT TAG M:N
-- ============================================================================

CREATE TABLE commerce.tag (
    tag_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    tag_name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE commerce.product_tag (
    product_id BIGINT NOT NULL,

    tag_id BIGINT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    PRIMARY KEY (product_id, tag_id),

    CONSTRAINT fk_product_tag_product
        FOREIGN KEY (product_id)
        REFERENCES commerce.product(product_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_product_tag_tag
        FOREIGN KEY (tag_id)
        REFERENCES commerce.tag(tag_id)
        ON DELETE CASCADE
);


-- ============================================================================
-- 26. ORDER WITH TWO FKs TO SAME TABLE
-- ============================================================================

CREATE TABLE commerce.orders (
    order_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    customer_id UUID NOT NULL,

    billing_address_id BIGINT,

    shipping_address_id BIGINT,

    status torture.payment_status NOT NULL DEFAULT 'PENDING',

    subtotal torture.positive_money NOT NULL DEFAULT 0,

    tax torture.positive_money NOT NULL DEFAULT 0,

    total torture.positive_money GENERATED ALWAYS AS (
        subtotal + tax
    ) STORED,

    placed_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT fk_order_customer
        FOREIGN KEY (customer_id)
        REFERENCES commerce.customer(customer_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_order_billing_address
        FOREIGN KEY (billing_address_id)
        REFERENCES commerce.customer_address(address_id)
        ON DELETE SET NULL,

    CONSTRAINT fk_order_shipping_address
        FOREIGN KEY (shipping_address_id)
        REFERENCES commerce.customer_address(address_id)
        ON DELETE SET NULL
);


-- ============================================================================
-- 27. ORDER ITEM — ASSOCIATION ENTITY
-- ============================================================================

CREATE TABLE commerce.order_item (
    order_id UUID NOT NULL,

    product_id BIGINT NOT NULL,

    line_number INTEGER NOT NULL,

    quantity INTEGER NOT NULL
        CHECK (quantity > 0),

    unit_price torture.positive_money NOT NULL,

    PRIMARY KEY (order_id, line_number),

    CONSTRAINT uq_order_product
        UNIQUE (order_id, product_id),

    CONSTRAINT fk_order_item_order
        FOREIGN KEY (order_id)
        REFERENCES commerce.orders(order_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_order_item_product
        FOREIGN KEY (product_id)
        REFERENCES commerce.product(product_id)
        ON DELETE RESTRICT
);


-- ============================================================================
-- 28. PAYMENT — UNIQUE FK
-- ============================================================================

CREATE TABLE commerce.payment (
    payment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    order_id UUID NOT NULL UNIQUE,

    amount torture.positive_money NOT NULL,

    status torture.payment_status NOT NULL,

    provider_reference VARCHAR(200) UNIQUE,

    paid_at TIMESTAMPTZ,

    CONSTRAINT fk_payment_order
        FOREIGN KEY (order_id)
        REFERENCES commerce.orders(order_id)
        ON DELETE CASCADE
);


-- ============================================================================
-- 29. PAYMENT EVENT — 1:N
-- ============================================================================

CREATE TABLE commerce.payment_event (
    event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    payment_id UUID NOT NULL,

    event_type VARCHAR(50) NOT NULL,

    payload JSONB,

    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT fk_payment_event_payment
        FOREIGN KEY (payment_id)
        REFERENCES commerce.payment(payment_id)
        ON DELETE CASCADE
);


-- ============================================================================
-- 30. MANY-TO-MANY WITH THREE-COLUMN COMPOSITE PK
-- ============================================================================

CREATE TABLE commerce.product_price (
    product_id BIGINT NOT NULL,

    currency_code CHAR(3) NOT NULL,

    valid_from DATE NOT NULL,

    valid_until DATE,

    price torture.positive_money NOT NULL,

    PRIMARY KEY (product_id, currency_code, valid_from),

    CONSTRAINT fk_price_product
        FOREIGN KEY (product_id)
        REFERENCES commerce.product(product_id)
        ON DELETE CASCADE,

    CONSTRAINT chk_price_dates
        CHECK (
            valid_until IS NULL
            OR valid_until > valid_from
        )
);


-- ============================================================================
-- 31. GEO DATA
-- ============================================================================

CREATE TABLE geo.country (
    country_code torture.country_code PRIMARY KEY,

    country_name VARCHAR(150) NOT NULL UNIQUE
);

CREATE TABLE geo.state (
    country_code torture.country_code NOT NULL,

    state_code VARCHAR(30) NOT NULL,

    state_name VARCHAR(150) NOT NULL,

    PRIMARY KEY (country_code, state_code),

    CONSTRAINT fk_state_country
        FOREIGN KEY (country_code)
        REFERENCES geo.country(country_code)
        ON DELETE CASCADE
);

CREATE TABLE geo.city (
    country_code torture.country_code NOT NULL,

    state_code VARCHAR(30) NOT NULL,

    city_code VARCHAR(30) NOT NULL,

    city_name VARCHAR(150) NOT NULL,

    PRIMARY KEY (
        country_code,
        state_code,
        city_code
    ),

    CONSTRAINT fk_city_state
        FOREIGN KEY (
            country_code,
            state_code
        )
        REFERENCES geo.state (
            country_code,
            state_code
        )
        ON DELETE CASCADE
);


-- ============================================================================
-- 32. PARTITIONED TABLE
-- ============================================================================

CREATE TABLE audit.event (
    event_id BIGINT GENERATED ALWAYS AS IDENTITY,

    organization_id UUID NOT NULL,

    event_type VARCHAR(100) NOT NULL,

    occurred_at TIMESTAMPTZ NOT NULL,

    payload JSONB,

    PRIMARY KEY (event_id, occurred_at)
) PARTITION BY RANGE (occurred_at);


CREATE TABLE audit.event_2026
PARTITION OF audit.event
FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');


CREATE TABLE audit.event_2027
PARTITION OF audit.event
FOR VALUES FROM ('2027-01-01') TO ('2028-01-01');


-- ============================================================================
-- 33. PARTITIONED ORDER TABLE
-- ============================================================================

CREATE TABLE commerce.order_history (
    order_id UUID NOT NULL,

    customer_id UUID NOT NULL,

    order_date DATE NOT NULL,

    status VARCHAR(30) NOT NULL,

    total torture.positive_money NOT NULL,

    PRIMARY KEY (order_id, order_date)
) PARTITION BY RANGE (order_date);


CREATE TABLE commerce.order_history_2026
PARTITION OF commerce.order_history
FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');


CREATE TABLE commerce.order_history_2027
PARTITION OF commerce.order_history
FOR VALUES FROM ('2027-01-01') TO ('2028-01-01');


ALTER TABLE commerce.order_history
ADD CONSTRAINT fk_order_history_customer
FOREIGN KEY (customer_id)
REFERENCES commerce.customer(customer_id);


-- ============================================================================
-- 34. INHERITANCE
-- PostgreSQL-specific.
-- ============================================================================

CREATE TABLE legacy.base_record (
    record_id BIGINT PRIMARY KEY,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE legacy.special_record (
    special_value TEXT
) INHERITS (legacy.base_record);


-- ============================================================================
-- 35. CREATE TABLE LIKE
-- Parser should understand this or at least not crash.
-- ============================================================================

CREATE TABLE legacy.person_snapshot
(
    LIKE torture.person INCLUDING DEFAULTS INCLUDING CONSTRAINTS
);


-- ============================================================================
-- 36. UNLOGGED TABLE
-- ============================================================================

CREATE UNLOGGED TABLE legacy.import_staging (
    row_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    source_name TEXT,

    raw_payload JSONB,

    imported_at TIMESTAMPTZ DEFAULT now()
);


-- ============================================================================
-- 37. TEMPORARY TABLE
-- ============================================================================

CREATE TEMPORARY TABLE temp_processing_queue (
    queue_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    payload JSONB,

    created_at TIMESTAMPTZ DEFAULT now()
);


-- ============================================================================
-- 38. QUOTED IDENTIFIERS / RESERVED WORDS
-- ============================================================================

CREATE TABLE "Quoted Schema"."Order" (
    "Order ID" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    "select" TEXT NOT NULL,

    "User" TEXT,

    "created-at" TIMESTAMPTZ DEFAULT now(),

    "weird column ""name""" TEXT
);

CREATE TABLE "Quoted Schema"."User" (
    "User ID" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    "Order ID" BIGINT,

    "Display Name" TEXT NOT NULL,

    CONSTRAINT "FK User Order"
        FOREIGN KEY ("Order ID")
        REFERENCES "Quoted Schema"."Order" ("Order ID")
        ON DELETE SET NULL
);


-- ============================================================================
-- 39. INDEXES
-- ============================================================================

CREATE INDEX idx_person_email
ON torture.person(email);

CREATE UNIQUE INDEX uq_person_email_active
ON torture.person(email)
WHERE active = TRUE;

CREATE INDEX idx_person_lower_name
ON torture.person(lower(last_name));

CREATE INDEX idx_product_json_brand
ON commerce.product((attributes->>'brand'));

CREATE INDEX idx_product_json_attributes
ON commerce.product
USING GIN (attributes);

CREATE INDEX idx_product_tags
ON commerce.product
USING GIN (search_text);

CREATE INDEX idx_event_payload
ON audit.event
USING GIN (payload);

CREATE INDEX idx_employee_department
ON hr.employee(department_id);

CREATE INDEX idx_order_customer_status
ON commerce.orders(customer_id, status);


-- ============================================================================
-- 40. VIEWS
-- ============================================================================

CREATE VIEW torture.active_people AS
SELECT
    p.person_id,
    p.display_name,
    p.email
FROM torture.person p
WHERE p.active = TRUE;


CREATE VIEW commerce.order_summary AS
SELECT
    o.order_id,
    o.customer_id,
    count(oi.product_id) AS item_count,
    o.total
FROM commerce.orders o
LEFT JOIN commerce.order_item oi
    ON oi.order_id = o.order_id
GROUP BY
    o.order_id,
    o.customer_id,
    o.total;


-- ============================================================================
-- 41. MATERIALIZED VIEW
-- ============================================================================

CREATE MATERIALIZED VIEW commerce.product_sales_summary AS
SELECT
    oi.product_id,
    sum(oi.quantity) AS quantity_sold
FROM commerce.order_item oi
GROUP BY oi.product_id;


-- ============================================================================
-- 42. RECURSIVE VIEW
-- ============================================================================

CREATE VIEW hr.department_tree AS
WITH RECURSIVE tree AS (
    SELECT
        d.department_id,
        d.department_name,
        d.parent_department_id,
        0 AS depth
    FROM hr.department d
    WHERE d.parent_department_id IS NULL

    UNION ALL

    SELECT
        child.department_id,
        child.department_name,
        child.parent_department_id,
        parent.depth + 1
    FROM hr.department child
    JOIN tree parent
        ON child.parent_department_id = parent.department_id
)
SELECT *
FROM tree;


-- ============================================================================
-- 43. FUNCTION
-- ER parser should NOT create an entity from this.
-- ============================================================================

CREATE OR REPLACE FUNCTION torture.full_person_name(
    p_person_id BIGINT
)
RETURNS TEXT
LANGUAGE SQL
AS $$
    SELECT display_name
    FROM torture.person
    WHERE person_id = p_person_id;
$$;


-- ============================================================================
-- 44. TRIGGER FUNCTION
-- ============================================================================

CREATE OR REPLACE FUNCTION torture.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.created_at = COALESCE(NEW.created_at, CURRENT_TIMESTAMP);
    RETURN NEW;
END;
$$;


-- ============================================================================
-- 45. TRIGGER
-- ============================================================================

CREATE TRIGGER trg_person_touch
BEFORE INSERT ON torture.person
FOR EACH ROW
EXECUTE FUNCTION torture.touch_updated_at();


-- ============================================================================
-- 46. AUDIT TABLE
-- ============================================================================

CREATE TABLE audit.audit_log (
    audit_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    schema_name TEXT NOT NULL,

    table_name TEXT NOT NULL,

    record_id TEXT,

    operation VARCHAR(20) NOT NULL
        CHECK (
            operation IN (
                'INSERT',
                'UPDATE',
                'DELETE'
            )
        ),

    old_data JSONB,

    new_data JSONB,

    changed_by TEXT,

    changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- 47. TABLE WITH MANY CHECK EXPRESSIONS
-- ============================================================================

CREATE TABLE torture.constraint_stress (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    a INTEGER NOT NULL,

    b INTEGER,

    c NUMERIC(12,4),

    d TEXT,

    e BOOLEAN DEFAULT FALSE,

    CONSTRAINT chk_a_positive
        CHECK (a > 0),

    CONSTRAINT chk_b_relation
        CHECK (b IS NULL OR b >= a),

    CONSTRAINT chk_c_range
        CHECK (c IS NULL OR c BETWEEN 0 AND 100),

    CONSTRAINT chk_d_length
        CHECK (d IS NULL OR length(d) <= 500),

    CONSTRAINT chk_complex
        CHECK (
            (e = TRUE AND a >= 10)
            OR
            (e = FALSE)
        )
);


-- ============================================================================
-- 48. ALTER TABLE — ADD COLUMNS
-- ============================================================================

ALTER TABLE torture.organization
ADD COLUMN website_url TEXT;

ALTER TABLE torture.organization
ADD COLUMN timezone_name VARCHAR(100) DEFAULT 'UTC';

ALTER TABLE commerce.customer
ADD COLUMN loyalty_points INTEGER DEFAULT 0;


-- ============================================================================
-- 49. ALTER TABLE — ADD UNIQUE
-- ============================================================================

ALTER TABLE commerce.customer
ADD CONSTRAINT uq_customer_email UNIQUE (email);


-- ============================================================================
-- 50. ALTER TABLE — ADD CHECK
-- ============================================================================

ALTER TABLE commerce.customer
ADD CONSTRAINT chk_loyalty_points
CHECK (loyalty_points >= 0);


-- ============================================================================
-- 51. ALTER TABLE — ALTER COLUMN DEFAULT
-- ============================================================================

ALTER TABLE commerce.product
ALTER COLUMN price SET DEFAULT 0;


-- ============================================================================
-- 52. COMMENTS
-- ============================================================================

COMMENT ON TABLE torture.person
IS 'Central person entity used to stress relationship detection.';

COMMENT ON COLUMN torture.person.email
IS 'Email address validated by a custom domain.';

COMMENT ON CONSTRAINT fk_person_manager ON torture.person
IS 'Recursive employee-manager style relationship.';

COMMENT ON TABLE commerce.order_item
IS 'Association entity between orders and products.';


-- ============================================================================
-- 53. SAMPLE DATA
-- ============================================================================

INSERT INTO torture.organization (
    organization_code,
    organization_name,
    status,
    metadata,
    tags
)
VALUES (
    'KX',
    'KernelX',
    'ACTIVE',
    '{"type":"technology","tier":"prototype"}',
    ARRAY['software', 'ai', 'database']
);


INSERT INTO torture.region (
    country_code,
    region_code,
    region_name
)
VALUES
    ('IN', 'MH', 'Maharashtra'),
    ('IN', 'KA', 'Karnataka');


INSERT INTO torture.city (
    country_code,
    region_code,
    city_code,
    city_name
)
VALUES
    ('IN', 'MH', 'KOP', 'Kolhapur'),
    ('IN', 'MH', 'PUN', 'Pune');


INSERT INTO geo.country (
    country_code,
    country_name
)
VALUES
    ('IN', 'India'),
    ('US', 'United States');


INSERT INTO geo.state (
    country_code,
    state_code,
    state_name
)
VALUES
    ('IN', 'MH', 'Maharashtra'),
    ('IN', 'KA', 'Karnataka');


INSERT INTO geo.city (
    country_code,
    state_code,
    city_code,
    city_name
)
VALUES
    ('IN', 'MH', 'KOP', 'Kolhapur'),
    ('IN', 'MH', 'PUN', 'Pune');
