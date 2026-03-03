from flask import Blueprint, request, jsonify
from database import get_db
from datetime import date, timedelta

revenue_bp = Blueprint("revenue", __name__)


def _revenue_for_range(db, start: str, end: str):
    """Return room + meal + extras totals for a date range (inclusive)."""
    # Room revenue
    guests = db.execute("""
        SELECT g.check_in_date, g.actual_checkout, g.expected_checkout, r.price_per_night
        FROM guests g
        LEFT JOIN rooms r ON g.room_id = r.id
        WHERE g.status = 'checked_out'
          AND g.actual_checkout BETWEEN ? AND ?
    """, (start, end)).fetchall()

    room_revenue = 0
    for g in guests:
        ci = date.fromisoformat(g["check_in_date"])
        co = date.fromisoformat(g["actual_checkout"])
        nights = max(1, (co - ci).days)
        room_revenue += nights * (g["price_per_night"] or 0)

    # Meal revenue
    meals = db.execute("""
        SELECT SUM(price) as total
        FROM meals
        WHERE meal_date BETWEEN ? AND ?
    """, (start, end)).fetchone()
    meal_revenue = meals["total"] or 0

    # Extras revenue
    extras = db.execute("""
        SELECT SUM(amount) as total
        FROM extra_charges
        WHERE date(charged_at) BETWEEN ? AND ?
    """, (start, end)).fetchone()
    extras_revenue = extras["total"] or 0

    # Discounts given
    discounts = db.execute("""
        SELECT SUM(p.discount) as total
        FROM payments p
        LEFT JOIN guests g ON p.guest_id = g.id
        WHERE g.actual_checkout BETWEEN ? AND ?
    """, (start, end)).fetchone()
    total_discounts = discounts["total"] or 0

    # Outstanding dues
    dues = db.execute("""
        SELECT SUM(p.total_amount - p.discount - p.amount_paid) as total
        FROM payments p
        LEFT JOIN guests g ON p.guest_id = g.id
        WHERE p.payment_status IN ('partial', 'loan')
          AND p.paid_at IS NULL
          AND g.actual_checkout BETWEEN ? AND ?
    """, (start, end)).fetchone()
    total_dues = dues["total"] or 0

    return {
        "room": round(room_revenue, 2),
        "meal": round(meal_revenue, 2),
        "extras": round(extras_revenue, 2),
        "discounts": round(total_discounts, 2),
        "dues": round(total_dues, 2),
    }


@revenue_bp.route("/api/revenue", methods=["GET"])
def revenue_summary():
    period = request.args.get("period", "day")
    today = date.today()

    if period == "day":
        start = end = str(today)
        label = str(today)
    elif period == "week":
        start = str(today - timedelta(days=today.weekday()))
        end = str(today)
        label = f"Week of {start}"
    elif period == "month":
        start = str(today.replace(day=1))
        end = str(today)
        label = today.strftime("%B %Y")
    elif period == "year":
        start = str(today.replace(month=1, day=1))
        end = str(today)
        label = str(today.year)
    else:
        return jsonify({"error": "Invalid period. Use: day, week, month, year"}), 400

    db = get_db()
    rev = _revenue_for_range(db, start, end)
    db.close()

    gross = rev["room"] + rev["meal"] + rev["extras"]
    net_collected = gross - rev["discounts"] - rev["dues"]

    return jsonify({
        "period": period,
        "label": label,
        "start": start,
        "end": end,
        "room_revenue": rev["room"],
        "meal_revenue": rev["meal"],
        "extras_revenue": rev["extras"],
        "total_discounts": rev["discounts"],
        "total_dues": rev["dues"],
        "total": round(gross, 2),
        "net_collected": round(net_collected, 2),
    })


@revenue_bp.route("/api/revenue/chart", methods=["GET"])
def revenue_chart():
    """Return last 7 days daily revenue for chart."""
    today = date.today()
    db = get_db()
    data = []
    for i in range(6, -1, -1):
        d = str(today - timedelta(days=i))
        rev = _revenue_for_range(db, d, d)
        data.append({
            "date": d,
            "room": rev["room"],
            "meals": rev["meal"],
            "extras": rev["extras"],
            "total": round(rev["room"] + rev["meal"] + rev["extras"], 2),
        })
    db.close()
    return jsonify(data)
