from flask import Blueprint, request, jsonify
from database import get_db
from datetime import date

guests_bp = Blueprint("guests", __name__)


# ── List all current guests (checked in) ──────────────────────────────────
@guests_bp.route("/api/guests", methods=["GET"])
def list_guests():
    db = get_db()
    rows = db.execute("""
        SELECT g.*, r.room_number, r.price_per_night
        FROM guests g
        LEFT JOIN rooms r ON g.room_id = r.id
        WHERE g.status = 'checked_in'
        ORDER BY g.check_in_date DESC
    """).fetchall()
    db.close()
    return jsonify([dict(r) for r in rows])


# ── Check-in a new guest ──────────────────────────────────────────────────
@guests_bp.route("/api/guests/checkin", methods=["POST"])
def check_in():
    data = request.get_json()
    required = ["name", "room_id", "check_in_date", "expected_checkout"]
    for field in required:
        if not data.get(field):
            return jsonify({"error": f"Missing field: {field}"}), 400

    db = get_db()

    # Make sure room is not already occupied
    occupied = db.execute(
        "SELECT id FROM guests WHERE room_id=? AND status='checked_in'",
        (data["room_id"],),
    ).fetchone()
    if occupied:
        db.close()
        return jsonify({"error": "Room is already occupied"}), 409

    db.execute(
        """INSERT INTO guests (name, contact, room_id, check_in_date, expected_checkout, status)
           VALUES (?, ?, ?, ?, ?, 'checked_in')""",
        (
            data["name"],
            data.get("contact", ""),
            data["room_id"],
            data["check_in_date"],
            data["expected_checkout"],
        ),
    )
    db.commit()
    guest_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
    db.close()
    return jsonify({"message": "Guest checked in", "guest_id": guest_id}), 201


# ── Check-out a guest + calculate bill ───────────────────────────────────
@guests_bp.route("/api/guests/<int:guest_id>/checkout", methods=["POST"])
def check_out(guest_id):
    data = request.get_json() or {}
    checkout_date = data.get("actual_checkout", str(date.today()))

    db = get_db()
    guest = db.execute(
        "SELECT g.*, r.price_per_night FROM guests g LEFT JOIN rooms r ON g.room_id=r.id WHERE g.id=?",
        (guest_id,),
    ).fetchone()

    if not guest:
        db.close()
        return jsonify({"error": "Guest not found"}), 404
    if guest["status"] != "checked_in":
        db.close()
        return jsonify({"error": "Guest already checked out"}), 400

    # Calculate room bill
    check_in = date.fromisoformat(guest["check_in_date"])
    check_out = date.fromisoformat(checkout_date)
    nights = max(1, (check_out - check_in).days)
    room_total = nights * (guest["price_per_night"] or 0)

    # Calculate meal bill
    meals = db.execute(
        "SELECT SUM(price) as total FROM meals WHERE guest_id=?", (guest_id,)
    ).fetchone()
    meal_total = meals["total"] or 0

    total_bill = room_total + meal_total

    db.execute(
        "UPDATE guests SET actual_checkout=?, status='checked_out' WHERE id=?",
        (checkout_date, guest_id),
    )
    db.commit()
    db.close()

    return jsonify({
        "message": "Guest checked out",
        "nights": nights,
        "room_total": room_total,
        "meal_total": meal_total,
        "total_bill": total_bill,
    })


# ── Get a single guest's detail ───────────────────────────────────────────
@guests_bp.route("/api/guests/<int:guest_id>", methods=["GET"])
def get_guest(guest_id):
    db = get_db()
    guest = db.execute(
        "SELECT g.*, r.room_number, r.price_per_night FROM guests g LEFT JOIN rooms r ON g.room_id=r.id WHERE g.id=?",
        (guest_id,),
    ).fetchone()
    if not guest:
        db.close()
        return jsonify({"error": "Guest not found"}), 404

    meals = db.execute(
        "SELECT * FROM meals WHERE guest_id=? ORDER BY meal_date, meal_time", (guest_id,)
    ).fetchall()
    db.close()

    result = dict(guest)
    result["meals"] = [dict(m) for m in meals]
    return jsonify(result)


# ── History: all checked-out guests ──────────────────────────────────────
@guests_bp.route("/api/guests/history", methods=["GET"])
def guest_history():
    db = get_db()
    rows = db.execute("""
        SELECT g.*, r.room_number
        FROM guests g
        LEFT JOIN rooms r ON g.room_id = r.id
        WHERE g.status = 'checked_out'
        ORDER BY g.actual_checkout DESC
        LIMIT 100
    """).fetchall()
    db.close()
    return jsonify([dict(r) for r in rows])
