from flask import Blueprint, jsonify
from database import get_db
from datetime import date

dashboard_bp = Blueprint("dashboard", __name__)


@dashboard_bp.route("/api/dashboard", methods=["GET"])
def dashboard():
    today = str(date.today())
    db = get_db()

    # Total rooms
    total_rooms = db.execute("SELECT COUNT(*) FROM rooms").fetchone()[0]

    # Occupied rooms
    occupied = db.execute(
        "SELECT COUNT(DISTINCT room_id) FROM guests WHERE status='checked_in'"
    ).fetchone()[0]

    # Total guests currently staying
    current_guests = db.execute(
        "SELECT COUNT(*) FROM guests WHERE status='checked_in'"
    ).fetchone()[0]

    # Checkouts today
    checkouts_today = db.execute(
        "SELECT COUNT(*) FROM guests WHERE status='checked_out' AND actual_checkout=?",
        (today,),
    ).fetchone()[0]

    # Today's revenue
    checkins_today = db.execute(
        "SELECT COUNT(*) FROM guests WHERE check_in_date=?", (today,)
    ).fetchone()[0]

    # Today's meal revenue
    meal_rev = db.execute(
        "SELECT SUM(price) FROM meals WHERE meal_date=?", (today,)
    ).fetchone()[0] or 0

    # Today's room revenue (from guests checked out today)
    guests_out_today = db.execute("""
        SELECT g.check_in_date, g.actual_checkout, r.price_per_night
        FROM guests g LEFT JOIN rooms r ON g.room_id=r.id
        WHERE g.status='checked_out' AND g.actual_checkout=?
    """, (today,)).fetchall()

    room_rev = 0
    for g in guests_out_today:
        ci = date.fromisoformat(g["check_in_date"])
        co = date.fromisoformat(g["actual_checkout"])
        nights = max(1, (co - ci).days)
        room_rev += nights * (g["price_per_night"] or 0)

    # Upcoming arrivals today
    arrivals_today = db.execute(
        "SELECT COUNT(*) FROM arrivals WHERE expected_arrival LIKE ?",
        (today + "%",),
    ).fetchone()[0]

    db.close()

    return jsonify({
        "total_rooms": total_rooms,
        "occupied_rooms": occupied,
        "vacant_rooms": total_rooms - occupied,
        "current_guests": current_guests,
        "checkouts_today": checkouts_today,
        "checkins_today": checkins_today,
        "arrivals_today": arrivals_today,
        "today_revenue": round(room_rev + meal_rev, 2),
        "today_room_revenue": round(room_rev, 2),
        "today_meal_revenue": round(meal_rev, 2),
    })
