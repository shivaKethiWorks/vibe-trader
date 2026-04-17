import os
from dotenv import load_dotenv
import robin_stocks.robinhood as r

load_dotenv()
username = os.environ.get("ROBINHOOD_USERNAME")
password = os.environ.get("ROBINHOOD_PASSWORD")

r.login(username, password)
print("=== PORTFOLIO ===")
try:
    prof = r.profiles.load_portfolio_profile()
    print("Stock Equity:", prof.get('equity'))
except Exception as e:
    print("Stock error:", e)

print("=== CRYPTO EQ ===")
try:
    cprof = r.crypto.load_crypto_profile()
    print("Crypto Equity:", cprof.get('equity'))
except Exception as e:
    print("Crypto error:", e)

print("=== CRYPTO POS ===")
try:
    pos = r.crypto.get_crypto_positions()
    for p in pos:
        qty = float(p.get('quantity', 0))
        if qty > 0:
            print("Coin:", p['currency']['code'], "Qty:", qty)
            print("Full Dict:", p)
except Exception as e:
    print("Pos error:", e)
    
r.logout()
