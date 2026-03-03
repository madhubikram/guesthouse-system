from flask import Flask
from flask_cors import CORS
from database import init_db
from routes.guests import guests_bp
from routes.rooms import rooms_bp
from routes.meals import meals_bp
from routes.arrivals import arrivals_bp
from routes.revenue import revenue_bp
from routes.dashboard import dashboard_bp
from routes.settings import settings_bp

app = Flask(__name__)
CORS(app)  # Allow dev server and Tailscale clients

# Initialise DB on startup
with app.app_context():
    init_db()

# Register all blueprints
app.register_blueprint(guests_bp)
app.register_blueprint(rooms_bp)
app.register_blueprint(meals_bp)
app.register_blueprint(arrivals_bp)
app.register_blueprint(revenue_bp)
app.register_blueprint(dashboard_bp)
app.register_blueprint(settings_bp)


@app.route("/api/health")
def health():
    return {"status": "ok", "app": "Hotel Mount Monal Management System"}


if __name__ == "__main__":
    # host="0.0.0.0" makes it accessible on the local network + via Tailscale
    app.run(host="0.0.0.0", port=5000, debug=True)
