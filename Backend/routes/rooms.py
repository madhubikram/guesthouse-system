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
        room_dict = dict(room)

        if room["category"] == "common":
            # Bed-level tracking
            beds = db.execute(
                "SELECT b.*, g.name as guest_name FROM beds b LEFT JOIN guests g ON b.guest_id=g.id WHERE b.room_id=? ORDER BY b.bed_number",
                (room["id"],),
            ).fetchall()
            beds_list = [dict(b) for b in beds]
            occupied_beds = sum(1 for b in beds_list if b["is_occupied"])
            total_beds = room["total_beds"]

            room_dict["beds"] = beds_list
            room_dict["occupied_beds"] = occupied_beds

            if occupied_beds >= total_beds:
                room_dict["status"] = "occupied"
            elif occupied_beds > 0:
                room_dict["status"] = "partial"
            else:
                room_dict["status"] = "vacant"

            # For common rooms, get all guests
            guests = db.execute("""
                SELECT g.id, g.name, g.contact, g.check_in_date, g.expected_checkout, g.bed_id
                FROM guests g
                WHERE g.room_id=? AND g.status='checked_in'
            """, (room["id"],)).fetchall()
            room_dict["guests"] = [dict(g) for g in guests]
            room_dict["guest"] = dict(guests[0]) if guests else None
        else:
            # Attach room: simple occupancy
            guest = db.execute("""
                SELECT id, name, contact, check_in_date, expected_checkout
                FROM guests
                WHERE room_id=? AND status='checked_in'
            """, (room["id"],)).fetchone()

            room_dict["status"] = "occupied" if guest else "vacant"
            room_dict["guest"] = dict(guest) if guest else None
            room_dict["beds"] = []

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

    result = dict(room)

    if room["category"] == "common":
        beds = db.execute(
            "SELECT b.*, g.name as guest_name FROM beds b LEFT JOIN guests g ON b.guest_id=g.id WHERE b.room_id=? ORDER BY b.bed_number",
            (room_id,),
        ).fetchall()
        result["beds"] = [dict(b) for b in beds]
        occupied_beds = sum(1 for b in result["beds"] if b["is_occupied"])
        result["occupied_beds"] = occupied_beds
        result["status"] = "occupied" if occupied_beds >= room["total_beds"] else \
                           "partial" if occupied_beds > 0 else "vacant"

        guests = db.execute(
            "SELECT * FROM guests WHERE room_id=? AND status='checked_in'", (room_id,)
        ).fetchall()
        result["guests"] = [dict(g) for g in guests]
        result["guest"] = dict(guests[0]) if guests else None
    else:
        guest = db.execute(
            "SELECT * FROM guests WHERE room_id=? AND status='checked_in'", (room_id,)
        ).fetchone()
        result["status"] = "occupied" if guest else "vacant"
        result["guest"] = dict(guest) if guest else None
        result["beds"] = []

    db.close()
    return jsonify(result)
