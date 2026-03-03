from flask import Blueprint, request, jsonify
from database import get_db
from datetime import date

guests_bp = Blueprint("guests", __name__)


# ── List all current guests (checked in) ──────────────────────────────────
@guests_bp.route("/api/guests", methods=["GET"])
def list_guests():
    db = get_db()
    rows = db.execute("""
        SELECT g.*, r.room_number, r.price_per_night, r.category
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
    required = ["name", "room_id", "check_in_date", "id_type", "id_number"]
    for field in required:
        if not data.get(field):
            return jsonify({"error": f"Missing field: {field}"}), 400

    db = get_db()

    # Get room info
    room = db.execute("SELECT * FROM rooms WHERE id=?", (data["room_id"],)).fetchone()
    if not room:
        db.close()
        return jsonify({"error": "Room not found"}), 404

    bed_id = data.get("bed_id")

    if room["category"] == "attach":
        # Attach room: make sure room is not already occupied
        occupied = db.execute(
            "SELECT id FROM guests WHERE room_id=? AND status='checked_in'",
            (data["room_id"],),
        ).fetchone()
        if occupied:
            db.close()
            return jsonify({"error": "Room is already occupied"}), 409
    elif room["category"] == "common":
        # Common room: check if specific bed is available
        if not bed_id:
            # Auto-assign first available bed
            bed = db.execute(
                "SELECT id FROM beds WHERE room_id=? AND is_occupied=0 ORDER BY bed_number LIMIT 1",
                (data["room_id"],),
            ).fetchone()
            if not bed:
                db.close()
                return jsonify({"error": "No beds available in this room"}), 409
            bed_id = bed["id"]
        else:
            # Verify bed is free
            bed = db.execute(
                "SELECT id FROM beds WHERE id=? AND is_occupied=0", (bed_id,)
            ).fetchone()
            if not bed:
                db.close()
                return jsonify({"error": "Bed is already occupied"}), 409

    # Insert guest
    db.execute("""
        INSERT INTO guests (name, contact, room_id, bed_id, check_in_date,
                            expected_checkout, status, id_type, id_number,
                            booking_type, group_size)
        VALUES (?, ?, ?, ?, ?, ?, 'checked_in', ?, ?, ?, ?)
    """, (
        data["name"],
        data.get("contact", ""),
        data["room_id"],
        bed_id,
        data["check_in_date"],
        data.get("expected_checkout") or None,
        data["id_type"],
        data["id_number"],
        data.get("booking_type", "individual"),
        int(data.get("group_size", 1)),
    ))
    db.commit()
    guest_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]

    # Mark bed as occupied
    if bed_id and room["category"] == "common":
        db.execute("UPDATE beds SET is_occupied=1, guest_id=? WHERE id=?", (guest_id, bed_id))
        db.commit()

    db.close()
    return jsonify({"message": "Guest checked in", "guest_id": guest_id}), 201


# ── Update a guest (expected checkout date, contact, etc.) ────────────────
@guests_bp.route("/api/guests/<int:guest_id>", methods=["PATCH"])
def update_guest(guest_id):
    data = request.get_json()
    db = get_db()

    guest = db.execute("SELECT * FROM guests WHERE id=?", (guest_id,)).fetchone()
    if not guest:
        db.close()
        return jsonify({"error": "Guest not found"}), 404

    # Fields that can be updated
    allowed = ["expected_checkout", "contact", "name", "id_type", "id_number",
               "booking_type", "group_size"]
    updates = []
    params = []
    for field in allowed:
        if field in data:
            updates.append(f"{field} = ?")
            params.append(data[field] if data[field] != "" else None)

    if not updates:
        db.close()
        return jsonify({"error": "No fields to update"}), 400

    params.append(guest_id)
    db.execute(f"UPDATE guests SET {', '.join(updates)} WHERE id=?", params)
    db.commit()
    db.close()
    return jsonify({"message": "Guest updated"})


# ── Check-out a guest + calculate bill ───────────────────────────────────
@guests_bp.route("/api/guests/<int:guest_id>/checkout", methods=["POST"])
def check_out(guest_id):
    data = request.get_json() or {}
    checkout_date = data.get("actual_checkout", str(date.today()))
    payment_method = data.get("payment_method", "cash")
    payment_status = data.get("payment_status", "paid")
    discount = float(data.get("discount", 0))
    amount_paid = float(data.get("amount_paid", 0))
    notes = data.get("notes", "")

    db = get_db()
    guest = db.execute(
        "SELECT g.*, r.price_per_night, r.category FROM guests g LEFT JOIN rooms r ON g.room_id=r.id WHERE g.id=?",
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
    check_out_date = date.fromisoformat(checkout_date)
    nights = max(1, (check_out_date - check_in).days)
    room_total = nights * (guest["price_per_night"] or 0)

    # Calculate meal bill
    meals = db.execute(
        "SELECT SUM(price) as total FROM meals WHERE guest_id=?", (guest_id,)
    ).fetchone()
    meal_total = meals["total"] or 0

    # Calculate extra charges
    extras = db.execute(
        "SELECT SUM(amount) as total FROM extra_charges WHERE guest_id=?", (guest_id,)
    ).fetchone()
    extras_total = extras["total"] or 0

    total_bill = room_total + meal_total + extras_total
    grand_total = total_bill - discount

    # Auto-set amount_paid for "paid" status
    if payment_status == "paid":
        amount_paid = grand_total
    elif payment_status == "loan":
        amount_paid = 0

    # Update guest status
    db.execute(
        "UPDATE guests SET actual_checkout=?, payment_method=?, status='checked_out' WHERE id=?",
        (checkout_date, payment_method, guest_id),
    )

    # Free bed if common room
    if guest["bed_id"]:
        db.execute("UPDATE beds SET is_occupied=0, guest_id=NULL WHERE id=?", (guest["bed_id"],))

    # Create payment record
    db.execute("""
        INSERT INTO payments (guest_id, total_amount, discount, amount_paid,
                              payment_status, payment_method, notes, paid_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        guest_id, total_bill, discount, amount_paid,
        payment_status, payment_method, notes,
        checkout_date if payment_status == "paid" else None,
    ))

    db.commit()
    db.close()

    return jsonify({
        "message": "Guest checked out",
        "nights": nights,
        "room_total": room_total,
        "meal_total": meal_total,
        "extras_total": extras_total,
        "discount": discount,
        "total_bill": total_bill,
        "grand_total": grand_total,
        "amount_paid": amount_paid,
        "payment_status": payment_status,
        "payment_method": payment_method,
    })


# ── Get a single guest's detail ───────────────────────────────────────────
@guests_bp.route("/api/guests/<int:guest_id>", methods=["GET"])
def get_guest(guest_id):
    db = get_db()
    guest = db.execute(
        "SELECT g.*, r.room_number, r.price_per_night, r.category FROM guests g LEFT JOIN rooms r ON g.room_id=r.id WHERE g.id=?",
        (guest_id,),
    ).fetchone()
    if not guest:
        db.close()
        return jsonify({"error": "Guest not found"}), 404

    meals = db.execute(
        "SELECT * FROM meals WHERE guest_id=? ORDER BY meal_date, meal_time", (guest_id,)
    ).fetchall()

    extras = db.execute(
        "SELECT * FROM extra_charges WHERE guest_id=? ORDER BY charged_at", (guest_id,)
    ).fetchall()

    payment = db.execute(
        "SELECT * FROM payments WHERE guest_id=? ORDER BY created_at DESC LIMIT 1", (guest_id,)
    ).fetchone()

    db.close()

    result = dict(guest)
    result["meals"] = [dict(m) for m in meals]
    result["extras"] = [dict(e) for e in extras]
    result["payment"] = dict(payment) if payment else None
    return jsonify(result)


# ── History: all checked-out guests ──────────────────────────────────────
@guests_bp.route("/api/guests/history", methods=["GET"])
def guest_history():
    search = request.args.get("search", "").strip()
    db = get_db()

    if search:
        query = """
            SELECT g.*, r.room_number
            FROM guests g
            LEFT JOIN rooms r ON g.room_id = r.id
            WHERE g.status = 'checked_out'
              AND (g.name LIKE ? OR r.room_number LIKE ?)
            ORDER BY g.actual_checkout DESC
            LIMIT 200
        """
        like = f"%{search}%"
        rows = db.execute(query, (like, like)).fetchall()
    else:
        rows = db.execute("""
            SELECT g.*, r.room_number
            FROM guests g
            LEFT JOIN rooms r ON g.room_id = r.id
            WHERE g.status = 'checked_out'
            ORDER BY g.actual_checkout DESC
            LIMIT 200
        """).fetchall()

    # Attach payment info to each guest
    result = []
    for r in rows:
        g = dict(r)
        payment = db.execute(
            "SELECT payment_status, amount_paid, total_amount, discount FROM payments WHERE guest_id=? ORDER BY created_at DESC LIMIT 1",
            (g["id"],),
        ).fetchone()
        g["payment_info"] = dict(payment) if payment else None
        result.append(g)

    db.close()
    return jsonify(result)
