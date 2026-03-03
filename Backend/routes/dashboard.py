from flask import Blueprint, jsonify
from database import get_db
from datetime import date, timedelta

dashboard_bp = Blueprint("dashboard", __name__)


@dashboard_bp.route("/api/dashboard", methods=["GET"])
def dashboard():
    today = str(date.today())
    db = get_db()

    # Total rooms
    total_rooms = db.execute("SELECT COUNT(*) FROM rooms").fetchone()[0]

    # Occupied rooms (for attach: any guest; for common: fully occupied)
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

    # Checkins today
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

    # Today's extra charges revenue
    extras_rev = db.execute(
        "SELECT SUM(amount) FROM extra_charges WHERE date(charged_at)=?", (today,)
    ).fetchone()[0] or 0

    # Upcoming arrivals today
    arrivals_today = db.execute(
        "SELECT COUNT(*) FROM arrivals WHERE expected_arrival LIKE ?",
        (today + "%",),
    ).fetchone()[0]

    # ── Pending dues ──────────────────────────────────────────────────────
    dues = db.execute("""
        SELECT p.id, p.guest_id, p.total_amount, p.discount, p.amount_paid,
               p.payment_status, p.notes, g.name, g.contact, r.room_number
        FROM payments p
        LEFT JOIN guests g ON p.guest_id = g.id
        LEFT JOIN rooms r ON g.room_id = r.id
        WHERE p.payment_status IN ('partial', 'loan')
          AND p.paid_at IS NULL
        ORDER BY p.created_at DESC
    """).fetchall()

    dues_list = []
    total_pending = 0
    for d in dues:
        remaining = (d["total_amount"] or 0) - (d["discount"] or 0) - (d["amount_paid"] or 0)
        total_pending += remaining
        dues_list.append({
            "id": d["id"],
            "guest_id": d["guest_id"],
            "name": d["name"],
            "contact": d["contact"],
            "room_number": d["room_number"],
            "remaining": round(remaining, 2),
            "payment_status": d["payment_status"],
            "notes": d["notes"],
        })

    # ── 30-day revenue chart data ──────────────────────────────────────────
    chart_data = []
    for i in range(29, -1, -1):
        d = str(date.today() - timedelta(days=i))

        day_meal = db.execute(
            "SELECT SUM(price) FROM meals WHERE meal_date=?", (d,)
        ).fetchone()[0] or 0

        day_guests = db.execute("""
            SELECT g.check_in_date, g.actual_checkout, r.price_per_night
            FROM guests g LEFT JOIN rooms r ON g.room_id=r.id
            WHERE g.status='checked_out' AND g.actual_checkout=?
        """, (d,)).fetchall()
        day_room = 0
        for g in day_guests:
            ci = date.fromisoformat(g["check_in_date"])
            co = date.fromisoformat(g["actual_checkout"])
            nights = max(1, (co - ci).days)
            day_room += nights * (g["price_per_night"] or 0)

        day_extras = db.execute(
            "SELECT SUM(amount) FROM extra_charges WHERE date(charged_at)=?", (d,)
        ).fetchone()[0] or 0

        chart_data.append({
            "date": d,
            "room": round(day_room, 2),
            "meals": round(day_meal, 2),
            "extras": round(day_extras, 2),
            "total": round(day_room + day_meal + day_extras, 2),
        })

    db.close()

    return jsonify({
        "total_rooms": total_rooms,
        "occupied_rooms": occupied,
        "vacant_rooms": total_rooms - occupied,
        "current_guests": current_guests,
        "checkouts_today": checkouts_today,
        "checkins_today": checkins_today,
        "arrivals_today": arrivals_today,
        "today_revenue": round(room_rev + meal_rev + extras_rev, 2),
        "today_room_revenue": round(room_rev, 2),
        "today_meal_revenue": round(meal_rev, 2),
        "today_extras_revenue": round(extras_rev, 2),
        "chart": chart_data,
        "dues": dues_list,
        "total_pending": round(total_pending, 2),
    })
