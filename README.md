# Nexo Money

App fullstack para control de finanzas personales con Flask, API JSON, frontend responsive y modelo compatible con MySQL.

## Ejecutar rapido

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
python server.py
```

Abre `http://127.0.0.1:5000`.

## Usar MySQL

1. Crea la base de datos ejecutando `database_schema.sql` en MySQL Workbench o consola.
2. Edita `.env`:

```env
DATABASE_URL=mysql+pymysql://root:root@localhost:3306/nexo_money
```

3. Ejecuta:

```powershell
python server.py
```

Si dejas `DATABASE_URL=sqlite:///nexo_money_dev.db`, la app usa SQLite local para desarrollo.

## Ver clientes guardados

Con la app abierta, inicia sesion y entra a:

```txt
http://127.0.0.1:5000/admin/clientes
```

Tambien puedes verlos desde MySQL Workbench con estas consultas:

```sql
USE nexo_money;

SELECT id, name, email, profile_completed, created_at
FROM users
ORDER BY created_at DESC;

SELECT u.name, u.email, p.currency, p.monthly_income, p.fixed_expenses,
       p.cash_balance, p.monthly_goal, p.risk_profile, p.main_goal
FROM users u
LEFT JOIN profiles p ON p.user_id = u.id
ORDER BY u.created_at DESC;

SELECT u.email, t.title, t.category, t.amount, t.kind, t.transaction_date
FROM transactions t
JOIN users u ON u.id = t.user_id
ORDER BY t.transaction_date DESC;
```
