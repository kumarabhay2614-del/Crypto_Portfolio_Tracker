# CryptoPilot - Crypto Portfolio Tracker

CryptoPilot is a beginner-friendly B.Tech mini project for tracking cryptocurrency investments locally. It uses Flask, SQLite, HTML, CSS, JavaScript, Chart.js, and the free CoinGecko API.

## Features

- User login and signup with hashed passwords
- Add, edit, and delete crypto assets
- Live cryptocurrency prices from CoinGecko
- Portfolio dashboard with total investment, current value, and profit/loss
- Allocation pie chart and historical price graph using Chart.js
- Cryptocurrency search
- Transaction history
- Watchlist
- Dark mode and light mode
- Responsive modern UI with simple animations
- Simple AI-style trend prediction using moving average logic
- Export portfolio report as PDF
- Sample demo data for testing

## Project Structure

```text
Crypto_Portfolio_Tracker/
  app.py
  requirements.txt
  README.md
  database/
    schema.sql
    crypto_portfolio.db        # created automatically after first run
  frontend/
    index.html
    css/
      styles.css
    js/
      app.js
```

## Installation Steps

1. Open terminal in the project folder.

```bash
cd "D:\Vs Code\Crypto_Portfolio_Tracker"
```

2. Create a virtual environment.

```bash
python -m venv venv
```

3. Activate the virtual environment on Windows PowerShell.

```bash
.\venv\Scripts\Activate.ps1
```

4. Install dependencies.

```bash
pip install -r requirements.txt
```

5. Run the project.

```bash
python app.py
```

6. Open the app in your browser.

```text
http://127.0.0.1:5000
```

## Demo Account

```text
Email: demo@crypto.test
Password: demo1234
```

The database and sample data are created automatically when `python app.py` runs for the first time.

## Database Schema

### users

Stores registered users.

| Column | Type | Description |
| --- | --- | --- |
| id | INTEGER | Primary key |
| name | TEXT | User name |
| email | TEXT | Unique email |
| password_hash | TEXT | Hashed password |
| created_at | TEXT | Account creation time |

### assets

Stores the user's crypto holdings.

| Column | Type | Description |
| --- | --- | --- |
| id | INTEGER | Primary key |
| user_id | INTEGER | Owner user ID |
| coin_id | TEXT | CoinGecko coin ID |
| symbol | TEXT | Coin symbol |
| name | TEXT | Coin name |
| quantity | REAL | Quantity owned |
| buy_price | REAL | Buy price in USD |
| buy_date | TEXT | Buy date |
| notes | TEXT | Optional notes |
| created_at | TEXT | Record creation time |

### transactions

Stores buy transaction history.

| Column | Type | Description |
| --- | --- | --- |
| id | INTEGER | Primary key |
| user_id | INTEGER | Owner user ID |
| coin_id | TEXT | CoinGecko coin ID |
| symbol | TEXT | Coin symbol |
| name | TEXT | Coin name |
| type | TEXT | BUY or SELL |
| quantity | REAL | Transaction quantity |
| price | REAL | Transaction price |
| transaction_date | TEXT | Transaction date |
| created_at | TEXT | Record creation time |

### watchlist

Stores coins that the user wants to monitor.

| Column | Type | Description |
| --- | --- | --- |
| id | INTEGER | Primary key |
| user_id | INTEGER | Owner user ID |
| coin_id | TEXT | CoinGecko coin ID |
| symbol | TEXT | Coin symbol |
| name | TEXT | Coin name |
| created_at | TEXT | Record creation time |

## API Integration Guide

This project uses the free public CoinGecko API. No API key is required.

Backend wrapper function:

```python
coingecko_get(path, params)
```

Used endpoints:

```text
GET /api/v3/search?query=bitcoin
GET /api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true
GET /api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=14&interval=daily
```

The frontend does not call CoinGecko directly. It calls Flask routes like `/api/coins/search`, `/api/coins/prices`, and `/api/coins/history/<coin_id>`. This keeps the frontend simple and makes error handling easier.

## Local API Routes

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/auth/signup` | Create user |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/logout` | Logout |
| GET | `/api/auth/me` | Current session |
| GET | `/api/assets` | List assets |
| POST | `/api/assets` | Add asset |
| PUT | `/api/assets/<id>` | Edit asset |
| DELETE | `/api/assets/<id>` | Delete asset |
| GET | `/api/transactions` | Transaction history |
| GET | `/api/watchlist` | List watchlist |
| POST | `/api/watchlist` | Add watchlist coin |
| DELETE | `/api/watchlist/<id>` | Remove watchlist coin |
| GET | `/api/coins/search?q=bitcoin` | Search crypto |
| GET | `/api/coins/prices?ids=bitcoin` | Live price |
| GET | `/api/coins/history/bitcoin` | Historical prices |
| GET | `/api/prediction/bitcoin` | Simple trend prediction |

## Screenshots

Landing page:

![Landing Page](screenshots/landing-page.png)

Dashboard:

![Dashboard](screenshots/dashboard.png)

## Mini Project Report

### Introduction

CryptoPilot is a web-based cryptocurrency portfolio tracker designed for students and beginner developers. It helps users record crypto assets, track live market prices, calculate profit or loss, visualize holdings, and export a portfolio summary. The project runs locally and avoids paid APIs or paid cloud services.

### Objectives

- Build a complete full-stack web application for crypto portfolio tracking.
- Provide secure login and signup functionality.
- Integrate a free cryptocurrency API for live price updates.
- Calculate investment, current value, and profit/loss automatically.
- Display data visually using charts.
- Keep the system simple enough for a B.Tech mini project.

### Technologies Used

- Frontend: HTML, CSS, JavaScript
- Backend: Python Flask
- Database: SQLite
- Charts: Chart.js
- PDF Export: jsPDF
- API: CoinGecko free API

### Methodology

The project follows a simple client-server architecture. Flask serves the frontend and exposes REST API routes. SQLite stores users, assets, transactions, and watchlist data. The frontend uses JavaScript to call Flask APIs, update the dashboard, render charts, and export reports. CoinGecko API is used through backend proxy routes to fetch coin search results, live prices, and historical price data.

### Future Scope

- Add sell transactions and realized profit/loss.
- Add multiple fiat currency support such as INR and EUR.
- Add email alerts for price changes.
- Improve prediction using machine learning models.
- Add admin panel and user profile settings.
- Add offline cached price history.

### Conclusion

CryptoPilot demonstrates full-stack development concepts through a practical crypto dashboard. It includes authentication, database operations, API integration, chart visualization, responsive UI, and PDF export. The project is suitable for college demonstration and can be extended with advanced analytics in the future.

## Notes

- CoinGecko free API may rate limit requests during heavy usage.
- Live prices require an internet connection.
- This project is for educational purposes and does not provide financial advice.
