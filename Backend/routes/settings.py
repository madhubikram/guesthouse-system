from flask import Blueprint, request, jsonify
from database import get_db

settings_bp = Blueprint("settings", __name__)


# ── Get all settings (public) ─────────────────────────────────────────────
@settings_bp.route("/api/settings", methods=["GET"])
def get_settings():
    db = get_db()
    rows = db.execute("SELECT key, value FROM settings").fetchall()
    db.close()
    return jsonify({r["key"]: r["value"] for r in rows})


# ── Get prices only (public — used by meals, checkout, etc.) ──────────────
@settings_bp.route("/api/settings/prices", methods=["GET"])
def get_prices():
    db = get_db()
    rows = db.execute("SELECT key, value FROM settings").fetchall()
    db.close()
    s = {r["key"]: r["value"] for r in rows}
    return jsonify({
        "attach_rate": float(s.get("attach_rate", 700)),
        "bed_rate":    float(s.get("bed_rate", 300)),
        "meal_veg":    float(s.get("meal_veg", 150)),
        "meal_egg":    float(s.get("meal_egg", 200)),
        "meal_chicken": float(s.get("meal_chicken", 250)),
    })


# ── Update settings (owner only — no server-side auth, client enforces) ───
@settings_bp.route("/api/settings", methods=["PUT"])
def update_settings():
    data = request.get_json()
    if not data:
        return jsonify({"error": "No data"}), 400

    db = get_db()
    for key, value in data.items():
        db.execute(
            "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=?",
            (key, str(value), str(value)),
        )
    db.commit()
    db.close()
    return jsonify({"message": "Settings updated"})


# ── Login (validate PIN) ──────────────────────────────────────────────────
@settings_bp.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json()
    pin = data.get("pin", "")
    if not pin:
        return jsonify({"error": "PIN required"}), 400

    db = get_db()
    owner_pin = db.execute("SELECT value FROM settings WHERE key='owner_pin'").fetchone()
    staff_pin = db.execute("SELECT value FROM settings WHERE key='staff_pin'").fetchone()
    db.close()

    owner_val = owner_pin["value"] if owner_pin else "0000"
    staff_val = staff_pin["value"] if staff_pin else "1234"

    if pin == owner_val:
        return jsonify({"role": "owner", "message": "Logged in as Owner"})
    elif pin == staff_val:
        return jsonify({"role": "staff", "message": "Logged in as Staff"})
    else:
        return jsonify({"error": "Invalid PIN"}), 401


# ── Extra Items CRUD (owner's flat list) ──────────────────────────────────
@settings_bp.route("/api/extras/items", methods=["GET"])
def list_extra_items():
    db = get_db()
    rows = db.execute("SELECT * FROM extra_items ORDER BY name").fetchall()
    db.close()
    return jsonify([dict(r) for r in rows])


@settings_bp.route("/api/extras/items", methods=["POST"])
def add_extra_item():
    data = request.get_json()
    if not data.get("name"):
        return jsonify({"error": "Name required"}), 400
    db = get_db()
    db.execute(
        "INSERT INTO extra_items (name, default_price) VALUES (?, ?)",
        (data["name"], float(data.get("default_price", 0))),
    )
    db.commit()
    item_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
    db.close()
    return jsonify({"message": "Item added", "id": item_id}), 201


@settings_bp.route("/api/extras/items/<int:item_id>", methods=["PUT"])
def update_extra_item(item_id):
    data = request.get_json()
    db = get_db()
    db.execute(
        "UPDATE extra_items SET name=?, default_price=? WHERE id=?",
        (data.get("name", ""), float(data.get("default_price", 0)), item_id),
    )
    db.commit()
    db.close()
    return jsonify({"message": "Item updated"})


@settings_bp.route("/api/extras/items/<int:item_id>", methods=["DELETE"])
def delete_extra_item(item_id):
    db = get_db()
    db.execute("DELETE FROM extra_items WHERE id=?", (item_id,))
    db.commit()
    db.close()
    return jsonify({"message": "Item deleted"})


# ── Extra Charges per guest ───────────────────────────────────────────────
@settings_bp.route("/api/extras/charges", methods=["POST"])
def add_extra_charge():
    data = request.get_json()
    if not data.get("guest_id") or not data.get("description"):
        return jsonify({"error": "guest_id and description required"}), 400
    db = get_db()
    charged_at = data.get("charged_at") or None
    if charged_at:
        db.execute(
            "INSERT INTO extra_charges (guest_id, item_id, description, amount, charged_at) VALUES (?,?,?,?,?)",
            (data["guest_id"], data.get("item_id"), data["description"],
             float(data.get("amount", 0)), charged_at),
        )
    else:
        db.execute(
            "INSERT INTO extra_charges (guest_id, item_id, description, amount) VALUES (?,?,?,?)",
            (data["guest_id"], data.get("item_id"), data["description"],
             float(data.get("amount", 0))),
        )
    db.commit()
    charge_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
    db.close()
    return jsonify({"message": "Charge added", "id": charge_id}), 201


@settings_bp.route("/api/extras/charges/guest/<int:guest_id>", methods=["GET"])
def get_guest_charges(guest_id):
    db = get_db()
    rows = db.execute(
        "SELECT * FROM extra_charges WHERE guest_id=? ORDER BY charged_at DESC",
        (guest_id,),
    ).fetchall()
    db.close()
    return jsonify([dict(r) for r in rows])


@settings_bp.route("/api/extras/charges/<int:charge_id>", methods=["DELETE"])
def delete_extra_charge(charge_id):
    db = get_db()
    db.execute("DELETE FROM extra_charges WHERE id=?", (charge_id,))
    db.commit()
    db.close()
    return jsonify({"message": "Charge deleted"})


# ── Payments / Dues ───────────────────────────────────────────────────────
@settings_bp.route("/api/payments", methods=["POST"])
def create_payment():
    data = request.get_json()
    db = get_db()
    db.execute("""
        INSERT INTO payments (guest_id, total_amount, discount, amount_paid,
                              payment_status, payment_method, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (
        data["guest_id"],
        float(data.get("total_amount", 0)),
        float(data.get("discount", 0)),
        float(data.get("amount_paid", 0)),
        data.get("payment_status", "paid"),
        data.get("payment_method", "cash"),
        data.get("notes", ""),
    ))
    db.commit()
    pid = db.execute("SELECT last_insert_rowid()").fetchone()[0]
    db.close()
    return jsonify({"message": "Payment recorded", "id": pid}), 201


@settings_bp.route("/api/payments/dues", methods=["GET"])
def list_dues():
    db = get_db()
    rows = db.execute("""
        SELECT p.*, g.name, g.contact, g.room_id, r.room_number
        FROM payments p
        LEFT JOIN guests g ON p.guest_id = g.id
        LEFT JOIN rooms r ON g.room_id = r.id
        WHERE p.payment_status IN ('partial', 'loan')
          AND p.paid_at IS NULL
        ORDER BY p.created_at DESC
    """).fetchall()
    db.close()
    return jsonify([dict(r) for r in rows])


@settings_bp.route("/api/payments/<int:payment_id>/mark-paid", methods=["POST"])
def mark_paid(payment_id):
    data = request.get_json() or {}
    db = get_db()
    payment = db.execute("SELECT * FROM payments WHERE id=?", (payment_id,)).fetchone()
    if not payment:
        db.close()
        return jsonify({"error": "Payment not found"}), 404

    remaining = payment["total_amount"] - payment["discount"] - payment["amount_paid"]
    db.execute("""
        UPDATE payments
        SET amount_paid = total_amount - discount,
            payment_status = 'paid',
            payment_method = ?,
            paid_at = datetime('now', 'localtime')
        WHERE id=?
    """, (data.get("payment_method", "cash"), payment_id))
    db.commit()
    db.close()
    return jsonify({"message": "Payment marked as paid", "cleared": round(remaining, 2)})


@settings_bp.route("/api/payments/guest/<int:guest_id>", methods=["GET"])
def get_guest_payment(guest_id):
    db = get_db()
    row = db.execute(
        "SELECT * FROM payments WHERE guest_id=? ORDER BY created_at DESC LIMIT 1",
        (guest_id,),
    ).fetchone()
    db.close()
    if not row:
        return jsonify(None)
    return jsonify(dict(row))


# ── Manage Rooms (owner) ─────────────────────────────────────────────────
@settings_bp.route("/api/rooms", methods=["POST"])
def add_room():
    data = request.get_json()
    if not data.get("room_number"):
        return jsonify({"error": "Room number required"}), 400

    db = get_db()
    # Check for duplicate
    existing = db.execute("SELECT id FROM rooms WHERE room_number=?", (data["room_number"],)).fetchone()
    if existing:
        db.close()
        return jsonify({"error": "Room number already exists"}), 409

    category = data.get("category", "attach")
    total_beds = int(data.get("total_beds", 1))

    db.execute(
        "INSERT INTO rooms (room_number, room_type, price_per_night, category, total_beds) VALUES (?,?,?,?,?)",
        (data["room_number"], data.get("room_type", "Standard"),
         float(data.get("price_per_night", 500)), category, total_beds),
    )
    db.commit()
    room_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]

    # Create beds for common rooms
    if category == "common" and total_beds > 1:
        for i in range(1, total_beds + 1):
            db.execute("INSERT INTO beds (room_id, bed_number) VALUES (?, ?)", (room_id, i))
        db.commit()

    db.close()
    return jsonify({"message": "Room added", "id": room_id}), 201


@settings_bp.route("/api/rooms/<int:room_id>", methods=["PUT"])
def update_room(room_id):
    data = request.get_json()
    db = get_db()
    db.execute("""
        UPDATE rooms SET room_number=?, room_type=?, price_per_night=?,
                         category=?, total_beds=?
        WHERE id=?
    """, (
        data.get("room_number", ""),
        data.get("room_type", "Standard"),
        float(data.get("price_per_night", 500)),
        data.get("category", "attach"),
        int(data.get("total_beds", 1)),
        room_id,
    ))
    db.commit()
    db.close()
    return jsonify({"message": "Room updated"})


@settings_bp.route("/api/rooms/<int:room_id>", methods=["DELETE"])
def delete_room(room_id):
    db = get_db()
    # Check if room has active guests
    occupied = db.execute(
        "SELECT id FROM guests WHERE room_id=? AND status='checked_in'", (room_id,)
    ).fetchone()
    if occupied:
        db.close()
        return jsonify({"error": "Cannot delete occupied room"}), 409

    db.execute("DELETE FROM beds WHERE room_id=?", (room_id,))
    db.execute("DELETE FROM rooms WHERE id=?", (room_id,))
    db.commit()
    db.close()
    return jsonify({"message": "Room deleted"})
