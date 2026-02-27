from flask import Blueprint, request, jsonify
from database import get_db
from datetime import date

meals_bp = Blueprint("meals", __name__)

MEAL_PRICES = {
    "veg_dalbhat":     150,
    "chicken_dalbhat": 250,
    "egg_dalbhat":     200,
}


# ── Log a meal for a guest ────────────────────────────────────────────────
@meals_bp.route("/api/meals", methods=["POST"])
def log_meal():
    data = request.get_json()
    required = ["guest_id", "meal_type"]
    for field in required:
        if not data.get(field):
            return jsonify({"error": f"Missing field: {field}"}), 400

    meal_type = data["meal_type"]
    if meal_type not in MEAL_PRICES:
        return jsonify({"error": f"Invalid meal_type. Choose from: {list(MEAL_PRICES.keys())}"}), 400

    db = get_db()

    # Verify guest exists and is checked in
    guest = db.execute(
        "SELECT id FROM guests WHERE id=? AND status='checked_in'", (data["guest_id"],)
    ).fetchone()
    if not guest:
        db.close()
        return jsonify({"error": "Guest not found or already checked out"}), 404

    price = data.get("price", MEAL_PRICES[meal_type])
    meal_date = data.get("meal_date", str(date.today()))
    meal_time = data.get("meal_time", "lunch")

    db.execute(
        "INSERT INTO meals (guest_id, meal_date, meal_time, meal_type, price) VALUES (?,?,?,?,?)",
        (data["guest_id"], meal_date, meal_time, meal_type, price),
    )
    db.commit()
    meal_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
    db.close()
    return jsonify({"message": "Meal logged", "meal_id": meal_id, "price": price}), 201


# ── Get all meals for a specific guest ────────────────────────────────────
@meals_bp.route("/api/meals/guest/<int:guest_id>", methods=["GET"])
def get_guest_meals(guest_id):
    db = get_db()
    rows = db.execute(
        "SELECT * FROM meals WHERE guest_id=? ORDER BY meal_date, meal_time", (guest_id,)
    ).fetchall()
    db.close()
    return jsonify([dict(r) for r in rows])


# ── Delete a meal entry ───────────────────────────────────────────────────
@meals_bp.route("/api/meals/<int:meal_id>", methods=["DELETE"])
def delete_meal(meal_id):
    db = get_db()
    db.execute("DELETE FROM meals WHERE id=?", (meal_id,))
    db.commit()
    db.close()
    return jsonify({"message": "Meal deleted"})
