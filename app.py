from datetime import datetime
from functools import wraps
import json
import os
import sqlite3
import urllib.parse
import urllib.request

from flask import Flask, jsonify, request, session, send_from_directory
from werkzeug.security import check_password_hash, generate_password_hash


BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "database", "crypto_portfolio.db")
COINGECKO_BASE_URL = "https://api.coingecko.com/api/v3"

app = Flask(__name__, static_folder="frontend", static_url_path="")
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "college-project-secret-key")


def get_db():
    """Open a SQLite connection and return rows as dictionaries."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def query_db(query, args=(), one=False):
    conn = get_db()
    rows = conn.execute(query, args).fetchall()
    conn.close()
    rows = [dict(row) for row in rows]
    return (rows[0] if rows else None) if one else rows


def execute_db(query, args=()):
    conn = get_db()
    cur = conn.execute(query, args)
    conn.commit()
    last_id = cur.lastrowid
    conn.close()
    return last_id


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({"error": "Please login first."}), 401
        return view(*args, **kwargs)

    return wrapped


def coingecko_get(path, params=None):
    """Call CoinGecko with urllib so the project has fewer dependencies."""
    query = urllib.parse.urlencode(params or {})
    url = f"{COINGECKO_BASE_URL}{path}"
    if query:
        url = f"{url}?{query}"
    req = urllib.request.Request(url, headers={"User-Agent": "CryptoPortfolioCollegeProject/1.0"})
    with urllib.request.urlopen(req, timeout=12) as response:
        return json.loads(response.read().decode("utf-8"))


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = get_db()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS assets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            coin_id TEXT NOT NULL,
            symbol TEXT NOT NULL,
            name TEXT NOT NULL,
            quantity REAL NOT NULL,
            buy_price REAL NOT NULL,
            buy_date TEXT NOT NULL,
            notes TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            coin_id TEXT NOT NULL,
            symbol TEXT NOT NULL,
            name TEXT NOT NULL,
            type TEXT NOT NULL CHECK(type IN ('BUY', 'SELL')),
            quantity REAL NOT NULL,
            price REAL NOT NULL,
            transaction_date TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS watchlist (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            coin_id TEXT NOT NULL,
            symbol TEXT NOT NULL,
            name TEXT NOT NULL,
            created_at TEXT NOT NULL,
            UNIQUE(user_id, coin_id),
            FOREIGN KEY (user_id) REFERENCES users(id)
        );
        """
    )

    # Seed one demo account and a few assets for quick testing.
    existing = conn.execute("SELECT id FROM users WHERE email = ?", ("demo@crypto.test",)).fetchone()
    if not existing:
        now = datetime.utcnow().isoformat()
        cur = conn.execute(
            "INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
            ("Demo Student", "demo@crypto.test", generate_password_hash("demo1234"), now),
        )
        user_id = cur.lastrowid
        sample_assets = [
            (user_id, "bitcoin", "BTC", "Bitcoin", 0.035, 62000, "2025-11-12", "Long-term holding", now),
            (user_id, "ethereum", "ETH", "Ethereum", 0.8, 3100, "2025-12-08", "DCA purchase", now),
            (user_id, "solana", "SOL", "Solana", 12, 135, "2026-01-20", "High risk allocation", now),
        ]
        conn.executemany(
            """
            INSERT INTO assets
            (user_id, coin_id, symbol, name, quantity, buy_price, buy_date, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            sample_assets,
        )
        sample_transactions = [
            (user_id, "bitcoin", "BTC", "Bitcoin", "BUY", 0.035, 62000, "2025-11-12", now),
            (user_id, "ethereum", "ETH", "Ethereum", "BUY", 0.8, 3100, "2025-12-08", now),
            (user_id, "solana", "SOL", "Solana", "BUY", 12, 135, "2026-01-20", now),
        ]
        conn.executemany(
            """
            INSERT INTO transactions
            (user_id, coin_id, symbol, name, type, quantity, price, transaction_date, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            sample_transactions,
        )
        conn.executemany(
            "INSERT INTO watchlist (user_id, coin_id, symbol, name, created_at) VALUES (?, ?, ?, ?, ?)",
            [
                (user_id, "cardano", "ADA", "Cardano", now),
                (user_id, "chainlink", "LINK", "Chainlink", now),
            ],
        )
    conn.commit()
    conn.close()


@app.route("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.route("/api/auth/signup", methods=["POST"])
def signup():
    data = request.get_json(force=True)
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if len(name) < 2:
        return jsonify({"error": "Name must contain at least 2 characters."}), 400
    if "@" not in email or "." not in email:
        return jsonify({"error": "Enter a valid email address."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must contain at least 6 characters."}), 400

    try:
        now = datetime.utcnow().isoformat()
        user_id = execute_db(
            "INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
            (name, email, generate_password_hash(password), now),
        )
    except sqlite3.IntegrityError:
        return jsonify({"error": "This email is already registered."}), 409

    session["user_id"] = user_id
    session["user_name"] = name
    return jsonify({"message": "Signup successful.", "user": {"id": user_id, "name": name, "email": email}})


@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json(force=True)
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    user = query_db("SELECT * FROM users WHERE email = ?", (email,), one=True)
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Invalid email or password."}), 401
    session["user_id"] = user["id"]
    session["user_name"] = user["name"]
    return jsonify({"message": "Login successful.", "user": {"id": user["id"], "name": user["name"], "email": user["email"]}})


@app.route("/api/auth/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"message": "Logged out."})


@app.route("/api/auth/me")
def me():
    if "user_id" not in session:
        return jsonify({"user": None})
    return jsonify({"user": {"id": session["user_id"], "name": session["user_name"]}})


@app.route("/api/coins/search")
def search_coins():
    query = (request.args.get("q") or "").strip()
    if len(query) < 2:
        return jsonify({"coins": []})
    try:
        data = coingecko_get("/search", {"query": query})
        coins = [
            {
                "id": coin["id"],
                "name": coin["name"],
                "symbol": coin["symbol"].upper(),
                "thumb": coin.get("thumb"),
                "market_cap_rank": coin.get("market_cap_rank"),
            }
            for coin in data.get("coins", [])[:10]
        ]
        return jsonify({"coins": coins})
    except Exception:
        return jsonify({"error": "CoinGecko search is unavailable. Check your internet connection."}), 503


@app.route("/api/coins/prices")
def coin_prices():
    ids = (request.args.get("ids") or "").strip()
    if not ids:
        return jsonify({})
    try:
        return jsonify(
            coingecko_get(
                "/simple/price",
                {"ids": ids, "vs_currencies": "usd", "include_24hr_change": "true"},
            )
        )
    except Exception:
        return jsonify({"error": "Live prices are unavailable right now."}), 503


@app.route("/api/coins/history/<coin_id>")
def coin_history(coin_id):
    days = request.args.get("days", "14")
    try:
        data = coingecko_get(
            f"/coins/{urllib.parse.quote(coin_id)}/market_chart",
            {"vs_currency": "usd", "days": days, "interval": "daily"},
        )
        prices = [{"date": datetime.fromtimestamp(p[0] / 1000).strftime("%d %b"), "price": p[1]} for p in data.get("prices", [])]
        return jsonify({"prices": prices})
    except Exception:
        return jsonify({"error": "Historical price data is unavailable."}), 503


@app.route("/api/assets", methods=["GET"])
@login_required
def get_assets():
    return jsonify({"assets": query_db("SELECT * FROM assets WHERE user_id = ? ORDER BY created_at DESC", (session["user_id"],))})


@app.route("/api/assets", methods=["POST"])
@login_required
def add_asset():
    data = request.get_json(force=True)
    required = ["coin_id", "symbol", "name", "quantity", "buy_price", "buy_date"]
    if any(data.get(field) in [None, ""] for field in required):
        return jsonify({"error": "All asset fields are required."}), 400
    try:
        quantity = float(data["quantity"])
        buy_price = float(data["buy_price"])
    except ValueError:
        return jsonify({"error": "Quantity and buy price must be numbers."}), 400
    if quantity <= 0 or buy_price <= 0:
        return jsonify({"error": "Quantity and buy price must be greater than zero."}), 400

    now = datetime.utcnow().isoformat()
    asset_id = execute_db(
        """
        INSERT INTO assets (user_id, coin_id, symbol, name, quantity, buy_price, buy_date, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            session["user_id"],
            data["coin_id"],
            data["symbol"].upper(),
            data["name"],
            quantity,
            buy_price,
            data["buy_date"],
            data.get("notes", ""),
            now,
        ),
    )
    execute_db(
        """
        INSERT INTO transactions (user_id, coin_id, symbol, name, type, quantity, price, transaction_date, created_at)
        VALUES (?, ?, ?, ?, 'BUY', ?, ?, ?, ?)
        """,
        (session["user_id"], data["coin_id"], data["symbol"].upper(), data["name"], quantity, buy_price, data["buy_date"], now),
    )
    return jsonify({"message": "Asset added.", "id": asset_id}), 201


@app.route("/api/assets/<int:asset_id>", methods=["PUT"])
@login_required
def update_asset(asset_id):
    data = request.get_json(force=True)
    asset = query_db("SELECT * FROM assets WHERE id = ? AND user_id = ?", (asset_id, session["user_id"]), one=True)
    if not asset:
        return jsonify({"error": "Asset not found."}), 404
    try:
        quantity = float(data.get("quantity", asset["quantity"]))
        buy_price = float(data.get("buy_price", asset["buy_price"]))
    except ValueError:
        return jsonify({"error": "Quantity and buy price must be numbers."}), 400
    if quantity <= 0 or buy_price <= 0:
        return jsonify({"error": "Quantity and buy price must be greater than zero."}), 400

    execute_db(
        """
        UPDATE assets
        SET quantity = ?, buy_price = ?, buy_date = ?, notes = ?
        WHERE id = ? AND user_id = ?
        """,
        (quantity, buy_price, data.get("buy_date", asset["buy_date"]), data.get("notes", asset["notes"]), asset_id, session["user_id"]),
    )
    return jsonify({"message": "Asset updated."})


@app.route("/api/assets/<int:asset_id>", methods=["DELETE"])
@login_required
def delete_asset(asset_id):
    asset = query_db("SELECT * FROM assets WHERE id = ? AND user_id = ?", (asset_id, session["user_id"]), one=True)
    if not asset:
        return jsonify({"error": "Asset not found."}), 404
    execute_db("DELETE FROM assets WHERE id = ? AND user_id = ?", (asset_id, session["user_id"]))
    return jsonify({"message": "Asset deleted."})


@app.route("/api/transactions", methods=["GET"])
@login_required
def transactions():
    rows = query_db("SELECT * FROM transactions WHERE user_id = ? ORDER BY transaction_date DESC, id DESC", (session["user_id"],))
    return jsonify({"transactions": rows})


@app.route("/api/watchlist", methods=["GET", "POST"])
@login_required
def watchlist():
    if request.method == "GET":
        return jsonify({"watchlist": query_db("SELECT * FROM watchlist WHERE user_id = ? ORDER BY created_at DESC", (session["user_id"],))})
    data = request.get_json(force=True)
    if not data.get("coin_id"):
        return jsonify({"error": "Coin is required."}), 400
    try:
        execute_db(
            "INSERT INTO watchlist (user_id, coin_id, symbol, name, created_at) VALUES (?, ?, ?, ?, ?)",
            (session["user_id"], data["coin_id"], data["symbol"].upper(), data["name"], datetime.utcnow().isoformat()),
        )
    except sqlite3.IntegrityError:
        return jsonify({"error": "This coin is already in your watchlist."}), 409
    return jsonify({"message": "Coin added to watchlist."}), 201


@app.route("/api/watchlist/<int:item_id>", methods=["DELETE"])
@login_required
def remove_watchlist(item_id):
    execute_db("DELETE FROM watchlist WHERE id = ? AND user_id = ?", (item_id, session["user_id"]))
    return jsonify({"message": "Watchlist item removed."})


@app.route("/api/prediction/<coin_id>")
@login_required
def prediction(coin_id):
    try:
        data = coingecko_get(
            f"/coins/{urllib.parse.quote(coin_id)}/market_chart",
            {"vs_currency": "usd", "days": "14", "interval": "daily"},
        )
        prices = [point[1] for point in data.get("prices", [])]
        if len(prices) < 3:
            return jsonify({"trend": "Neutral", "confidence": 50, "message": "Not enough historical data."})
        first_avg = sum(prices[:5]) / min(5, len(prices[:5]))
        last_avg = sum(prices[-5:]) / min(5, len(prices[-5:]))
        change = ((last_avg - first_avg) / first_avg) * 100
        if change > 3:
            trend = "Bullish"
        elif change < -3:
            trend = "Bearish"
        else:
            trend = "Neutral"
        confidence = max(45, min(85, round(abs(change) * 6 + 45)))
        return jsonify(
            {
                "trend": trend,
                "confidence": confidence,
                "change": round(change, 2),
                "message": "Simple moving-average trend estimate for learning purpose only.",
            }
        )
    except Exception:
        return jsonify({"error": "Prediction data is unavailable right now."}), 503


@app.errorhandler(404)
def not_found(_):
    return jsonify({"error": "Route not found."}), 404


if __name__ == "__main__":
    init_db()
    app.run(debug=True)
