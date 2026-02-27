from flask import Blueprint, jsonify
from database import get_db

rooms_bp = Blueprint("rooms", __name__)


# ── List all rooms with occupancy status ──────────────────────────────────
@rooms_bp.route("/api/rooms", methods=["GET"])
def list_rooms():
    db = get_db()
    rooms = db.execute("SELECT * FROM rooms ORDER BY room_number").fetchall()

    result = []
    for room in rooms:
        guest = db.execute(
            """SELECT id, name, contact, check_in_date, expected_checkout
               FROM guests
               WHERE room_id=? AND status='checked_in'""",
            (room["id"],),
        ).fetchone()

        room_dict = dict(room)
        room_dict["status"] = "occupied" if guest else "vacant"
        room_dict["guest"] = dict(guest) if guest else None
        result.append(room_dict)

    db.close()
    return jsonify(result)


# ── Get a single room ─────────────────────────────────────────────────────
@rooms_bp.route("/api/rooms/<int:room_id>", methods=["GET"])
def get_room(room_id):
    db = get_db()
    room = db.execute("SELECT * FROM rooms WHERE id=?", (room_id,)).fetchone()
    if not room:
        db.close()
        return jsonify({"error": "Room not found"}), 404

    guest = db.execute(
        "SELECT * FROM guests WHERE room_id=? AND status='checked_in'",
        (room_id,),
    ).fetchone()

    result = dict(room)
    result["status"] = "occupied" if guest else "vacant"
    result["guest"] = dict(guest) if guest else None
    db.close()
    return jsonify(result)
