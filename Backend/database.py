import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "guesthouse.db")


def get_db():
    """Return a database connection with row_factory set to Row."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    """Create all tables if they do not exist yet."""
    conn = get_db()
    c = conn.cursor()

    # ── Rooms ──────────────────────────────────────────────────────────────
    c.execute("""
        CREATE TABLE IF NOT EXISTS rooms (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            room_number     TEXT    NOT NULL UNIQUE,
            room_type       TEXT    NOT NULL DEFAULT 'Standard',
            price_per_night REAL    NOT NULL DEFAULT 500,
            category        TEXT    NOT NULL DEFAULT 'attach',
            total_beds      INTEGER NOT NULL DEFAULT 1
        )
    """)

    # ── Guests ─────────────────────────────────────────────────────────────
    c.execute("""
        CREATE TABLE IF NOT EXISTS guests (
            id                  INTEGER PRIMARY KEY AUTOINCREMENT,
            name                TEXT    NOT NULL,
            contact             TEXT,
            room_id             INTEGER REFERENCES rooms(id),
            bed_id              INTEGER,
            check_in_date       TEXT    NOT NULL,
            expected_checkout   TEXT,
            actual_checkout     TEXT,
            payment_method      TEXT,
            status              TEXT    NOT NULL DEFAULT 'checked_in',
            id_type             TEXT,
            id_number           TEXT,
            booking_type        TEXT    NOT NULL DEFAULT 'individual',
            group_size          INTEGER NOT NULL DEFAULT 1
        )
    """)

    # ── Meals ──────────────────────────────────────────────────────────────
    c.execute("""
        CREATE TABLE IF NOT EXISTS meals (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            guest_id    INTEGER NOT NULL REFERENCES guests(id),
            meal_date   TEXT    NOT NULL,
            meal_time   TEXT    NOT NULL DEFAULT 'lunch',
            meal_type   TEXT    NOT NULL,
            price       REAL    NOT NULL DEFAULT 150
        )
    """)

    # ── Scheduled Arrivals ─────────────────────────────────────────────────
    c.execute("""
        CREATE TABLE IF NOT EXISTS arrivals (
            id                  INTEGER PRIMARY KEY AUTOINCREMENT,
            guest_name          TEXT    NOT NULL,
            contact             TEXT,
            room_id             INTEGER REFERENCES rooms(id),
            expected_arrival    TEXT    NOT NULL,
            notes               TEXT
        )
    """)

    # ── Beds (for common rooms) ────────────────────────────────────────────
    c.execute("""
        CREATE TABLE IF NOT EXISTS beds (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            room_id     INTEGER NOT NULL REFERENCES rooms(id),
            bed_number  INTEGER NOT NULL,
            is_occupied INTEGER NOT NULL DEFAULT 0,
            guest_id    INTEGER
        )
    """)

    # ── Settings (key-value store) ─────────────────────────────────────────
    c.execute("""
        CREATE TABLE IF NOT EXISTS settings (
            key   TEXT PRIMARY KEY,
            value TEXT
        )
    """)

    # ── Extra Items (owner's menu of chargeable extras) ────────────────────
    c.execute("""
        CREATE TABLE IF NOT EXISTS extra_items (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            name          TEXT    NOT NULL,
            default_price REAL    NOT NULL DEFAULT 0
        )
    """)

    # ── Extra Charges (per-guest charges) ──────────────────────────────────
    c.execute("""
        CREATE TABLE IF NOT EXISTS extra_charges (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            guest_id    INTEGER NOT NULL REFERENCES guests(id),
            item_id     INTEGER,
            description TEXT    NOT NULL,
            amount      REAL    NOT NULL DEFAULT 0,
            charged_at  TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
        )
    """)

    # ── Payments (full billing record per guest) ───────────────────────────
    c.execute("""
        CREATE TABLE IF NOT EXISTS payments (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            guest_id        INTEGER NOT NULL REFERENCES guests(id),
            total_amount    REAL    NOT NULL DEFAULT 0,
            discount        REAL    NOT NULL DEFAULT 0,
            amount_paid     REAL    NOT NULL DEFAULT 0,
            payment_status  TEXT    NOT NULL DEFAULT 'paid',
            payment_method  TEXT,
            notes           TEXT,
            created_at      TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
            paid_at         TEXT
        )
    """)

    # ── Migrations for existing DBs ────────────────────────────────────────
    _add_column_if_missing(c, "guests", "payment_method", "TEXT")
    _add_column_if_missing(c, "guests", "id_type", "TEXT")
    _add_column_if_missing(c, "guests", "id_number", "TEXT")
    _add_column_if_missing(c, "guests", "booking_type", "TEXT DEFAULT 'individual'")
    _add_column_if_missing(c, "guests", "group_size", "INTEGER DEFAULT 1")
    _add_column_if_missing(c, "guests", "bed_id", "INTEGER")
    _add_column_if_missing(c, "rooms", "category", "TEXT DEFAULT 'attach'")
    _add_column_if_missing(c, "rooms", "total_beds", "INTEGER DEFAULT 1")
    _migrate_guests_nullable_checkout(c)

    # ── Seed default settings ──────────────────────────────────────────────
    defaults = {
        "owner_pin": "0000",
        "staff_pin": "1234",
        "attach_rate": "700",
        "bed_rate": "300",
        "meal_veg": "150",
        "meal_egg": "200",
        "meal_chicken": "250",
    }
    for key, val in defaults.items():
        existing = c.execute("SELECT 1 FROM settings WHERE key=?", (key,)).fetchone()
        if not existing:
            c.execute("INSERT INTO settings (key, value) VALUES (?, ?)", (key, val))

    # ── Seed rooms only once ───────────────────────────────────────────────
    existing = c.execute("SELECT COUNT(*) FROM rooms").fetchone()[0]
    if existing == 0:
        rooms = [
            ("101", "Standard",  500, "attach", 1),
            ("102", "Standard",  500, "attach", 1),
            ("103", "Standard",  500, "attach", 1),
            ("104", "Deluxe",    700, "attach", 1),
            ("105", "Deluxe",    700, "attach", 1),
            ("201", "Standard",  500, "attach", 1),
            ("202", "Standard",  500, "attach", 1),
            ("203", "AC",       1000, "attach", 1),
            ("204", "AC",       1000, "attach", 1),
            ("205", "Suite",    1500, "attach", 1),
        ]
        c.executemany(
            "INSERT INTO rooms (room_number, room_type, price_per_night, category, total_beds) VALUES (?,?,?,?,?)",
            rooms,
        )

    conn.commit()
    conn.close()
    print(f"[DB] Initialised at {DB_PATH}")


def _add_column_if_missing(cursor, table, column, col_type):
    """Safely add a column to a table if it doesn't already exist."""
    cols = [row[1] for row in cursor.execute(f"PRAGMA table_info({table})").fetchall()]
    if column not in cols:
        cursor.execute(f"ALTER TABLE {table} ADD COLUMN {column} {col_type}")
        print(f"[DB] Added column {table}.{column}")


def _migrate_guests_nullable_checkout(cursor):
    """SQLite cannot ALTER COLUMN to remove NOT NULL.
    We must rebuild the table if expected_checkout is still NOT NULL."""
    cols = cursor.execute("PRAGMA table_info(guests)").fetchall()
    for col in cols:
        # col format: (cid, name, type, notnull, dflt_value, pk)
        if col[1] == 'expected_checkout' and col[3] == 1:  # notnull=1
            print("[DB] Migrating guests table: making expected_checkout nullable")
            cursor.execute("""
                CREATE TABLE guests_new (
                    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
                    name                TEXT    NOT NULL,
                    contact             TEXT,
                    room_id             INTEGER REFERENCES rooms(id),
                    bed_id              INTEGER,
                    check_in_date       TEXT    NOT NULL,
                    expected_checkout   TEXT,
                    actual_checkout     TEXT,
                    payment_method      TEXT,
                    status              TEXT    NOT NULL DEFAULT 'checked_in',
                    id_type             TEXT,
                    id_number           TEXT,
                    booking_type        TEXT    NOT NULL DEFAULT 'individual',
                    group_size          INTEGER NOT NULL DEFAULT 1
                )
            """)
            # Copy existing data — only columns that exist in both
            old_cols = [c[1] for c in cols]
            common = [c for c in ['id','name','contact','room_id','check_in_date',
                                   'expected_checkout','actual_checkout','payment_method','status']
                       if c in old_cols]
            cols_str = ', '.join(common)
            cursor.execute(f"INSERT INTO guests_new ({cols_str}) SELECT {cols_str} FROM guests")
            cursor.execute("DROP TABLE guests")
            cursor.execute("ALTER TABLE guests_new RENAME TO guests")
            print("[DB] Migration complete")
            return
