from flask import Blueprint, request, jsonify
from database import get_db

arrivals_bp = Blueprint("arrivals", __name__)


# ── List all scheduled arrivals ───────────────────────────────────────────
@arrivals_bp.route("/api/arrivals", methods=["GET"])
def list_arrivals():
    db = get_db()
    rows = db.execute("""
        SELECT a.*, r.room_number
        FROM arrivals a
        LEFT JOIN rooms r ON a.room_id = r.id
        ORDER BY a.expected_arrival ASC
    """).fetchall()
    db.close()
    return jsonify([dict(r) for r in rows])


# ── Add a scheduled arrival ───────────────────────────────────────────────
@arrivals_bp.route("/api/arrivals", methods=["POST"])
def add_arrival():
    data = request.get_json()
    if not data.get("guest_name") or not data.get("expected_arrival"):
        return jsonify({"error": "Missing guest_name or expected_arrival"}), 400

    db = get_db()
    db.execute(
        """INSERT INTO arrivals (guest_name, contact, room_id, expected_arrival, notes)
           VALUES (?, ?, ?, ?, ?)""",
        (
            data["guest_name"],
            data.get("contact", ""),
            data.get("room_id"),
            data["expected_arrival"],
            data.get("notes", ""),
        ),
    )
    db.commit()
    arrival_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
    db.close()
    return jsonify({"message": "Arrival scheduled", "arrival_id": arrival_id}), 201


# ── Delete a scheduled arrival ────────────────────────────────────────────
@arrivals_bp.route("/api/arrivals/<int:arrival_id>", methods=["DELETE"])
def delete_arrival(arrival_id):
    db = get_db()
    db.execute("DELETE FROM arrivals WHERE id=?", (arrival_id,))
    db.commit()
    db.close()
    return jsonify({"message": "Arrival removed"})
