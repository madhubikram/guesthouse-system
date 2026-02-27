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
            price_per_night REAL    NOT NULL DEFAULT 500
        )
    """)

    # ── Guests ─────────────────────────────────────────────────────────────
    c.execute("""
        CREATE TABLE IF NOT EXISTS guests (
            id                  INTEGER PRIMARY KEY AUTOINCREMENT,
            name                TEXT    NOT NULL,
            contact             TEXT,
            room_id             INTEGER REFERENCES rooms(id),
            check_in_date       TEXT    NOT NULL,
            expected_checkout   TEXT    NOT NULL,
            actual_checkout     TEXT,
            status              TEXT    NOT NULL DEFAULT 'checked_in'
        )
    """)

    # ── Meals ──────────────────────────────────────────────────────────────
    # meal_type: 'veg_dalbhat' | 'chicken_dalbhat' | 'egg_dalbhat'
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

    # ── Seed rooms only once ───────────────────────────────────────────────
    existing = c.execute("SELECT COUNT(*) FROM rooms").fetchone()[0]
    if existing == 0:
        rooms = [
            ("101", "Standard",  500),
            ("102", "Standard",  500),
            ("103", "Standard",  500),
            ("104", "Deluxe",    700),
            ("105", "Deluxe",    700),
            ("201", "Standard",  500),
            ("202", "Standard",  500),
            ("203", "AC",       1000),
            ("204", "AC",       1000),
            ("205", "Suite",    1500),
        ]
        c.executemany(
            "INSERT INTO rooms (room_number, room_type, price_per_night) VALUES (?,?,?)",
            rooms,
        )

    conn.commit()
    conn.close()
    print(f"[DB] Initialised at {DB_PATH}")
