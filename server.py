import os
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory, session
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import func
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
db = SQLAlchemy()


def create_app():
    app = Flask(__name__, static_folder=None)
    app.config["SECRET_KEY"] = os.getenv("FLASK_SECRET_KEY", "dev-secret-change-me")
    app.config["SQLALCHEMY_DATABASE_URI"] = os.getenv("DATABASE_URL", "sqlite:///nexo_money_dev.db")
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

    db.init_app(app)

    with app.app_context():
      ensure_database_exists(app.config["SQLALCHEMY_DATABASE_URI"])
      db.create_all()
      seed_demo_user()

    register_routes(app)
    return app


def ensure_database_exists(database_url):
    url = make_url(database_url)
    if not url.drivername.startswith("mysql") or not url.database:
        return

    database_name = url.database
    server_url = url.set(database="mysql")
    engine = create_engine(server_url)
    with engine.connect() as connection:
        connection.execute(text(
            f"CREATE DATABASE IF NOT EXISTS `{database_name}` "
            "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
        ))
    engine.dispose()


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(180), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    profile_completed = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    profile = db.relationship("Profile", backref="user", uselist=False, cascade="all, delete-orphan")
    transactions = db.relationship("Transaction", backref="user", cascade="all, delete-orphan")
    subscriptions = db.relationship("Subscription", backref="user", cascade="all, delete-orphan")
    assets = db.relationship("Asset", backref="user", cascade="all, delete-orphan")
    budgets = db.relationship("Budget", backref="user", cascade="all, delete-orphan")


class Profile(db.Model):
    __tablename__ = "profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True, nullable=False)
    occupation = db.Column(db.String(120), default="")
    currency = db.Column(db.String(12), default="USD", nullable=False)
    monthly_income = db.Column(db.Numeric(12, 2), default=0, nullable=False)
    fixed_expenses = db.Column(db.Numeric(12, 2), default=0, nullable=False)
    cash_balance = db.Column(db.Numeric(12, 2), default=0, nullable=False)
    monthly_goal = db.Column(db.Numeric(12, 2), default=0, nullable=False)
    risk_profile = db.Column(db.String(40), default="moderado", nullable=False)
    main_goal = db.Column(db.String(180), default="")


class Transaction(db.Model):
    __tablename__ = "transactions"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    title = db.Column(db.String(140), nullable=False)
    category = db.Column(db.String(80), nullable=False)
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    kind = db.Column(db.String(20), default="expense", nullable=False)
    transaction_date = db.Column(db.Date, default=date.today, nullable=False)


class Subscription(db.Model):
    __tablename__ = "subscriptions"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    name = db.Column(db.String(120), nullable=False)
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    billing_day = db.Column(db.Integer, default=1, nullable=False)
    status = db.Column(db.String(40), default="Activo", nullable=False)


class Asset(db.Model):
    __tablename__ = "assets"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    name = db.Column(db.String(120), nullable=False)
    asset_type = db.Column(db.String(80), nullable=False)
    value = db.Column(db.Numeric(12, 2), default=0, nullable=False)
    change_percent = db.Column(db.Numeric(7, 2), default=0, nullable=False)


class Budget(db.Model):
    __tablename__ = "budgets"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    category = db.Column(db.String(80), nullable=False)
    planned = db.Column(db.Numeric(12, 2), default=0, nullable=False)
    spent = db.Column(db.Numeric(12, 2), default=0, nullable=False)


def number(value):
    if value is None:
        return 0
    if isinstance(value, Decimal):
        return float(value)
    return float(value)


def parse_amount(payload, key, default=0):
    try:
        return Decimal(str(payload.get(key, default) or default))
    except Exception:
        return Decimal(str(default))


def current_user():
    user_id = session.get("user_id")
    if not user_id:
        return None
    return db.session.get(User, user_id)


def require_user():
    user = current_user()
    if not user:
        return None, (jsonify({"error": "No autenticado"}), 401)
    return user, None


def serialize_profile(profile):
    if not profile:
        return None
    return {
        "occupation": profile.occupation,
        "currency": profile.currency,
        "monthly_income": number(profile.monthly_income),
        "fixed_expenses": number(profile.fixed_expenses),
        "cash_balance": number(profile.cash_balance),
        "monthly_goal": number(profile.monthly_goal),
        "risk_profile": profile.risk_profile,
        "main_goal": profile.main_goal,
    }


def serialize_user(user):
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "profile_completed": user.profile_completed,
        "profile": serialize_profile(user.profile),
    }


def serialize_transaction(item):
    return {
        "id": item.id,
        "title": item.title,
        "category": item.category,
        "amount": number(item.amount),
        "kind": item.kind,
        "date": item.transaction_date.isoformat(),
    }


def serialize_subscription(item):
    return {
        "id": item.id,
        "name": item.name,
        "amount": number(item.amount),
        "billing_day": item.billing_day,
        "status": item.status,
    }


def serialize_asset(item):
    return {
        "id": item.id,
        "name": item.name,
        "asset_type": item.asset_type,
        "value": number(item.value),
        "change_percent": number(item.change_percent),
    }


def serialize_budget(item):
    return {
        "id": item.id,
        "category": item.category,
        "planned": number(item.planned),
        "spent": number(item.spent),
    }


def user_payload(user):
    return {
        "user": serialize_user(user),
        "summary": build_summary(user),
        "transactions": [serialize_transaction(item) for item in sorted(user.transactions, key=lambda x: x.transaction_date, reverse=True)],
        "subscriptions": [serialize_subscription(item) for item in user.subscriptions],
        "assets": [serialize_asset(item) for item in user.assets],
        "budgets": [serialize_budget(item) for item in user.budgets],
    }


def build_summary(user):
    profile = user.profile
    income = number(profile.monthly_income if profile else 0)
    fixed_expenses = number(profile.fixed_expenses if profile else 0)
    cash = number(profile.cash_balance if profile else 0)
    variable_expenses = sum(number(item.amount) for item in user.transactions if item.kind == "expense")
    extra_income = sum(number(item.amount) for item in user.transactions if item.kind == "income")
    subscription_total = sum(number(item.amount) for item in user.subscriptions)
    asset_total = sum(number(item.value) for item in user.assets)
    spending = fixed_expenses + variable_expenses + subscription_total
    available = income + extra_income - spending
    total_balance = cash + asset_total
    savings_rate = round((available / (income + extra_income)) * 100) if income + extra_income else 0

    categories = {}
    for item in user.transactions:
        if item.kind == "expense":
            categories[item.category] = categories.get(item.category, 0) + number(item.amount)
    if not categories and user.budgets:
        categories = {item.category: number(item.spent) for item in user.budgets}

    return {
        "income": income + extra_income,
        "spending": spending,
        "subscription_total": subscription_total,
        "asset_total": asset_total,
        "cash": cash,
        "available": available,
        "total_balance": total_balance,
        "savings_rate": max(0, min(100, savings_rate)),
        "categories": categories,
        "cashflow": build_cashflow(user),
    }


def build_cashflow(user):
    labels = ["Ene", "Feb", "Mar", "Abr", "May", "Jun"]
    income = number(user.profile.monthly_income if user.profile else 0)
    spending = number(user.profile.fixed_expenses if user.profile else 0) + sum(number(item.amount) for item in user.subscriptions)
    variable = sum(number(item.amount) for item in user.transactions if item.kind == "expense")
    extra = sum(number(item.amount) for item in user.transactions if item.kind == "income")
    return [
        {"month": label, "income": max(0, income + extra * (0.55 + index * 0.07)), "expense": max(0, spending + variable * (0.55 + index * 0.06))}
        for index, label in enumerate(labels)
    ]


def seed_demo_user():
    if User.query.filter_by(email="demo@nexo.app").first():
        return

    user = User(
        name="Valeria",
        email="demo@nexo.app",
        password_hash=generate_password_hash("demo123"),
        profile_completed=True,
    )
    db.session.add(user)
    db.session.flush()

    user.profile = Profile(
        occupation="Diseñadora independiente",
        currency="USD",
        monthly_income=Decimal("6420"),
        fixed_expenses=Decimal("1780"),
        cash_balance=Decimal("5280"),
        monthly_goal=Decimal("1800"),
        risk_profile="moderado",
        main_goal="Comprar vivienda y mantener inversiones constantes",
    )
    db.session.add_all([
        Transaction(user_id=user.id, title="Mercado", category="Comida", amount=184, kind="expense"),
        Transaction(user_id=user.id, title="ETF global", category="Inversión", amount=650, kind="expense"),
        Transaction(user_id=user.id, title="Freelance", category="Ingreso extra", amount=920, kind="income"),
        Transaction(user_id=user.id, title="Gimnasio", category="Salud", amount=35, kind="expense"),
        Subscription(user_id=user.id, name="Netflix", amount=17, billing_day=12, status="Activo"),
        Subscription(user_id=user.id, name="Spotify", amount=11, billing_day=16, status="Activo"),
        Subscription(user_id=user.id, name="Notion AI", amount=10, billing_day=21, status="Revisar"),
        Asset(user_id=user.id, name="ETF S&P 500", asset_type="Renta variable", value=8240, change_percent=8.6),
        Asset(user_id=user.id, name="Fondo emergencia", asset_type="Efectivo", value=5280, change_percent=0.8),
        Asset(user_id=user.id, name="Bitcoin", asset_type="Cripto", value=1840, change_percent=-3.2),
        Budget(user_id=user.id, category="Hogar", planned=1200, spent=980),
        Budget(user_id=user.id, category="Comida", planned=850, spent=760),
        Budget(user_id=user.id, category="Transporte", planned=420, spent=310),
        Budget(user_id=user.id, category="Ocio", planned=500, spent=540),
    ])
    db.session.commit()


def register_routes(app):
    @app.get("/")
    def index():
        return send_from_directory(BASE_DIR, "index.html")

    @app.get("/styles.css")
    def styles():
        return send_from_directory(BASE_DIR, "styles.css")

    @app.get("/app.js")
    def javascript():
        return send_from_directory(BASE_DIR, "app.js")

    @app.get("/api/health")
    def health():
        return jsonify({"ok": True, "database": app.config["SQLALCHEMY_DATABASE_URI"].split("://", 1)[0]})

    @app.post("/api/auth/register")
    def register():
        payload = request.get_json(force=True)
        name = (payload.get("name") or "").strip()
        email = (payload.get("email") or "").strip().lower()
        password = payload.get("password") or ""
        if not name or not email or len(password) < 6:
            return jsonify({"error": "Nombre, correo y contraseña de 6 caracteres son obligatorios"}), 400
        if User.query.filter(func.lower(User.email) == email).first():
            return jsonify({"error": "Ese correo ya está registrado"}), 409

        user = User(name=name, email=email, password_hash=generate_password_hash(password))
        db.session.add(user)
        db.session.commit()
        session["user_id"] = user.id
        return jsonify(user_payload(user)), 201

    @app.post("/api/auth/login")
    def login():
        payload = request.get_json(force=True)
        email = (payload.get("email") or "").strip().lower()
        password = payload.get("password") or ""
        user = User.query.filter(func.lower(User.email) == email).first()
        if not user or not check_password_hash(user.password_hash, password):
            return jsonify({"error": "Correo o contraseña incorrectos"}), 401
        session["user_id"] = user.id
        return jsonify(user_payload(user))

    @app.post("/api/auth/logout")
    def logout():
        session.clear()
        return jsonify({"ok": True})

    @app.get("/api/me")
    def me():
        user, error = require_user()
        if error:
            return error
        return jsonify(user_payload(user))

    @app.put("/api/profile")
    def save_profile():
        user, error = require_user()
        if error:
            return error
        payload = request.get_json(force=True)
        profile = user.profile or Profile(user_id=user.id)
        profile.occupation = (payload.get("occupation") or "").strip()
        profile.currency = (payload.get("currency") or "USD").strip().upper()[:12]
        profile.monthly_income = parse_amount(payload, "monthly_income")
        profile.fixed_expenses = parse_amount(payload, "fixed_expenses")
        profile.cash_balance = parse_amount(payload, "cash_balance")
        profile.monthly_goal = parse_amount(payload, "monthly_goal")
        profile.risk_profile = (payload.get("risk_profile") or "moderado").strip()
        profile.main_goal = (payload.get("main_goal") or "").strip()
        user.profile = profile
        user.profile_completed = True
        seed_default_financial_items(user)
        db.session.commit()
        return jsonify(user_payload(user))

    @app.post("/api/transactions")
    def add_transaction():
        user, error = require_user()
        if error:
            return error
        payload = request.get_json(force=True)
        item = Transaction(
            user_id=user.id,
            title=(payload.get("title") or "Movimiento").strip(),
            category=(payload.get("category") or "General").strip(),
            amount=parse_amount(payload, "amount"),
            kind=(payload.get("kind") or "expense").strip(),
            transaction_date=parse_date(payload.get("date")),
        )
        db.session.add(item)
        db.session.commit()
        return jsonify(user_payload(user)), 201

    @app.delete("/api/transactions/<int:item_id>")
    def delete_transaction(item_id):
        user, error = require_user()
        if error:
            return error
        item = Transaction.query.filter_by(id=item_id, user_id=user.id).first_or_404()
        db.session.delete(item)
        db.session.commit()
        return jsonify(user_payload(user))

    @app.post("/api/subscriptions")
    def add_subscription():
        user, error = require_user()
        if error:
            return error
        payload = request.get_json(force=True)
        item = Subscription(
            user_id=user.id,
            name=(payload.get("name") or "Servicio").strip(),
            amount=parse_amount(payload, "amount"),
            billing_day=int(payload.get("billing_day") or 1),
            status=(payload.get("status") or "Activo").strip(),
        )
        db.session.add(item)
        db.session.commit()
        return jsonify(user_payload(user)), 201

    @app.delete("/api/subscriptions/<int:item_id>")
    def delete_subscription(item_id):
        user, error = require_user()
        if error:
            return error
        item = Subscription.query.filter_by(id=item_id, user_id=user.id).first_or_404()
        db.session.delete(item)
        db.session.commit()
        return jsonify(user_payload(user))

    @app.post("/api/assets")
    def add_asset():
        user, error = require_user()
        if error:
            return error
        payload = request.get_json(force=True)
        item = Asset(
            user_id=user.id,
            name=(payload.get("name") or "Activo").strip(),
            asset_type=(payload.get("asset_type") or "Otro").strip(),
            value=parse_amount(payload, "value"),
            change_percent=parse_amount(payload, "change_percent"),
        )
        db.session.add(item)
        db.session.commit()
        return jsonify(user_payload(user)), 201

    @app.delete("/api/assets/<int:item_id>")
    def delete_asset(item_id):
        user, error = require_user()
        if error:
            return error
        item = Asset.query.filter_by(id=item_id, user_id=user.id).first_or_404()
        db.session.delete(item)
        db.session.commit()
        return jsonify(user_payload(user))

    @app.post("/api/budgets")
    def add_budget():
        user, error = require_user()
        if error:
            return error
        payload = request.get_json(force=True)
        item = Budget(
            user_id=user.id,
            category=(payload.get("category") or "General").strip(),
            planned=parse_amount(payload, "planned"),
            spent=parse_amount(payload, "spent"),
        )
        db.session.add(item)
        db.session.commit()
        return jsonify(user_payload(user)), 201

    @app.delete("/api/budgets/<int:item_id>")
    def delete_budget(item_id):
        user, error = require_user()
        if error:
            return error
        item = Budget.query.filter_by(id=item_id, user_id=user.id).first_or_404()
        db.session.delete(item)
        db.session.commit()
        return jsonify(user_payload(user))

    @app.post("/api/chat")
    def chat():
        user, error = require_user()
        if error:
            return error
        question = (request.get_json(force=True).get("message") or "").strip()
        return jsonify({"answer": advisor_answer(user, question)})

    @app.get("/api/admin/clients")
    def admin_clients_api():
        user, error = require_user()
        if error:
            return error
        users = User.query.order_by(User.created_at.desc()).all()
        return jsonify({
            "clients": [
                {
                    "id": client.id,
                    "name": client.name,
                    "email": client.email,
                    "profile_completed": client.profile_completed,
                    "created_at": client.created_at.isoformat(),
                    "profile": serialize_profile(client.profile),
                    "summary": build_summary(client),
                }
                for client in users
            ]
        })

    @app.get("/admin/clientes")
    def admin_clients_page():
        user, error = require_user()
        if error:
            return "<h1>Inicia sesion primero</h1><p>Entra a Nexo Money y vuelve a abrir /admin/clientes.</p>", 401
        rows = []
        for client in User.query.order_by(User.created_at.desc()).all():
            profile = client.profile
            summary = build_summary(client)
            rows.append(
                "<tr>"
                f"<td>{client.id}</td>"
                f"<td>{client.name}</td>"
                f"<td>{client.email}</td>"
                f"<td>{'Si' if client.profile_completed else 'No'}</td>"
                f"<td>{profile.currency if profile else '-'}</td>"
                f"<td>{summary['income']:.2f}</td>"
                f"<td>{summary['spending']:.2f}</td>"
                f"<td>{summary['total_balance']:.2f}</td>"
                "</tr>"
            )
        return (
            "<!doctype html><html lang='es'><head><meta charset='utf-8'>"
            "<meta name='viewport' content='width=device-width,initial-scale=1'>"
            "<title>Clientes Nexo Money</title>"
            "<style>body{font-family:Inter,Arial,sans-serif;background:#0f1511;color:#f5f8ef;margin:0;padding:28px}"
            "table{width:100%;border-collapse:collapse;background:#172018;border:1px solid #2d3b30}"
            "th,td{padding:12px;border-bottom:1px solid #2d3b30;text-align:left}th{color:#86d9a7}"
            "a{color:#f3c85e}.top{display:flex;justify-content:space-between;align-items:center;margin-bottom:18px}</style></head><body>"
            "<div class='top'><div><h1>Clientes registrados</h1><p>Datos leidos desde MySQL.</p></div>"
            "<a href='/'>Volver a Nexo Money</a></div>"
            "<table><thead><tr><th>ID</th><th>Nombre</th><th>Email</th><th>Perfil</th><th>Moneda</th><th>Ingresos</th><th>Gastos</th><th>Balance</th></tr></thead>"
            f"<tbody>{''.join(rows)}</tbody></table></body></html>"
        )


def parse_date(value):
    if not value:
        return date.today()
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return date.today()


def seed_default_financial_items(user):
    if not user.budgets:
        income = number(user.profile.monthly_income)
        defaults = [
            ("Hogar", income * 0.28, income * 0.23),
            ("Comida", income * 0.14, income * 0.10),
            ("Transporte", income * 0.08, income * 0.05),
            ("Ahorro", income * 0.22, income * 0.12),
        ]
        db.session.add_all([Budget(user_id=user.id, category=name, planned=planned, spent=spent) for name, planned, spent in defaults])
    if not user.transactions:
        db.session.add(Transaction(user_id=user.id, title="Primer ingreso registrado", category="Ingreso", amount=user.profile.monthly_income, kind="income"))


def advisor_answer(user, question):
    q = question.lower()
    summary = build_summary(user)
    goal = number(user.profile.monthly_goal if user.profile else 0)
    currency = user.profile.currency if user.profile else "USD"
    available = summary["available"]

    if "suscrip" in q:
        review = [item.name for item in user.subscriptions if item.status.lower() != "activo"]
        names = ", ".join(review) if review else "las que menos usas"
        return f"Pagas {summary['subscription_total']:.0f} {currency} al mes en suscripciones. Revisaría primero {names} para liberar flujo sin tocar tus metas."
    if "ahorr" in q or "meta" in q:
        gap = max(0, goal - max(0, available))
        return f"Tu meta mensual es {goal:.0f} {currency}. Con el flujo actual te quedan {available:.0f} {currency}; faltan {gap:.0f} {currency} para cumplirla con comodidad."
    if "inver" in q or "activo" in q or "portafolio" in q:
        return f"Tus activos suman {summary['asset_total']:.0f} {currency}. Mantén primero un fondo de emergencia y luego aumenta inversión según tu perfil {user.profile.risk_profile if user.profile else 'moderado'}."
    if "deuda" in q or "tarjeta" in q:
        return "Ataca primero la deuda con mayor tasa, paga más que el mínimo y evita nuevas compras hasta bajar el uso de la tarjeta por debajo del 30%."
    if "presupuesto" in q or "gasto" in q:
        worst_budget = max(user.budgets, key=lambda item: number(item.spent) / max(number(item.planned), 1), default=None)
        if worst_budget:
            return f"La categoría a vigilar es {worst_budget.category}: lleva {number(worst_budget.spent):.0f} de {number(worst_budget.planned):.0f} {currency}. Ajusta esa bolsa esta semana."
    return "Mi recomendación: divide tu dinero en gastos fijos, metas y libertad. Registra movimientos pequeños durante una semana; ahí aparece la verdad útil."


if __name__ == "__main__":
    create_app().run(debug=True)
