import os
import json
import hashlib
from fastapi import FastAPI, Depends, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from google import genai
from google.genai import types
from google.oauth2 import id_token
from google.auth.transport import requests
from dotenv import load_dotenv

import plaid
from plaid.api import plaid_api
from plaid.model.item_public_token_exchange_request import ItemPublicTokenExchangeRequest
from plaid.model.link_token_create_request import LinkTokenCreateRequest
from plaid.model.link_token_create_request_user import LinkTokenCreateRequestUser
from plaid.model.products import Products
from plaid.model.country_code import CountryCode
from plaid.model.investments_holdings_get_request import InvestmentsHoldingsGetRequest

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
if GEMINI_API_KEY:
    genai_client = genai.Client(api_key=GEMINI_API_KEY)
else:
    genai_client = None

GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "ADD_YOUR_CLIENT_ID_HERE")

PLAID_CLIENT_ID = os.environ.get("PLAID_CLIENT_ID")
PLAID_SECRET = os.environ.get("PLAID_SECRET")
PLAID_ENV = os.environ.get("PLAID_ENV", "sandbox")
if PLAID_ENV == "sandbox":
    host = plaid.Environment.Sandbox
elif PLAID_ENV == "development":
    host = plaid.Environment.Development
else:
    host = plaid.Environment.Production

configuration = plaid.Configuration(
    host=host,
    api_key={
        'clientId': PLAID_CLIENT_ID,
        'secret': PLAID_SECRET,
    }
)
api_client = plaid.ApiClient(configuration)
client = plaid_api.PlaidApi(api_client)

def verify_google_token(authorization: str = Header(None)):
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing authorization header")
    try:
        token = authorization.split(" ")[1]
        idinfo = id_token.verify_oauth2_token(token, requests.Request(), GOOGLE_CLIENT_ID)
        return idinfo
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Auth error: {str(e)}")

@app.get("/api/debug_plaid")
def debug_plaid():
    user_id = hashlib.md5("debug@test.com".encode()).hexdigest()
    request = LinkTokenCreateRequest(
            products=[Products("investments")],
            client_name="Vibe Trader",
            country_codes=[CountryCode("US")],
            language="en",
            user=LinkTokenCreateRequestUser(client_user_id=user_id)
        )
    try:
        response = client.link_token_create(request)
        return {"status": "SUCCESS", "token": response["link_token"]}
    except plaid.ApiException as e:
        return {"status": "ERROR", "body": str(e.body)}

@app.post("/api/create_link_token")
def create_link_token(user = Depends(verify_google_token)):
    user_id = hashlib.md5(user['email'].encode()).hexdigest()
    request = LinkTokenCreateRequest(
            products=[Products("investments")],
            client_name="Vibe Trader",
            country_codes=[CountryCode("US")],
            language="en",
            user=LinkTokenCreateRequestUser(client_user_id=user_id)
        )
    try:
        response = client.link_token_create(request)
        return {"link_token": response["link_token"]}
    except plaid.ApiException as e:
        raise HTTPException(status_code=400, detail=str(e.body))

class PublicTokenRequest(BaseModel):
    public_token: str

@app.post("/api/set_access_token")
def set_access_token(data: PublicTokenRequest, user = Depends(verify_google_token)):
    try:
        exchange_request = ItemPublicTokenExchangeRequest(public_token=data.public_token)
        exchange_response = client.item_public_token_exchange(exchange_request)
        access_token = exchange_response['access_token']
        return {"access_token": access_token}
    except plaid.ApiException as e:
        raise HTTPException(status_code=400, detail=str(e.body))

@app.get("/api/dashboard")
def get_dashboard(plaid_access_token: str = Header(None), user = Depends(verify_google_token)):
    if not plaid_access_token or plaid_access_token == "null" or plaid_access_token.strip() == "":
        return {"user_email": user['email'], "needs_plaid": True}

    tokens = [t.strip() for t in plaid_access_token.split(",") if t.strip()]
    if not tokens:
        return {"user_email": user['email'], "needs_plaid": True}

    formatted_holdings = []
    total_equity = 0.0

    for access_token in tokens:
        try:
            holdings_request = InvestmentsHoldingsGetRequest(access_token=access_token)
            holdings_response = client.investments_holdings_get(holdings_request).to_dict()
        except plaid.ApiException as e:
            print("Plaid Error on one token:", e.body)
            continue

        securities_map = {sec['security_id']: sec for sec in holdings_response.get('securities', [])}
        accounts_map = {acc['account_id']: acc for acc in holdings_response.get('accounts', [])}

        for h in holdings_response.get('holdings', []):
            sec = securities_map.get(h['security_id'], {})
            acc = accounts_map.get(h['account_id'], {})
            qty = h['quantity']
            inst_name = acc.get('name', 'Brokerage')
            
            current_price = h.get('institution_price') or sec.get('close_price') or 0.0
            cost_basis = h.get('cost_basis') or current_price
            
            if qty is None or current_price is None:
                continue
                
            equity = float(qty * current_price)
            total_equity += equity
            pct_change = 0.0
            total_cost = float(cost_basis * qty)
            gain_dollars = equity - total_cost
            
            if cost_basis and cost_basis > 0:
                pct_change = ((current_price - cost_basis) / cost_basis) * 100
                
            sym = sec.get('ticker_symbol') or sec.get('name', "Cash")
            
            formatted_holdings.append({
                "symbol": sym,
                "type": sec.get('type', "Asset"),
                "institution": inst_name,
                "quantity": float(qty),
                "average_buy_price": float(cost_basis),
                "current_price": float(current_price),
                "equity": equity,
                "gain_dollars": float(gain_dollars),
                "percent_change": float(pct_change)
            })

    ai_recommendation = {"SELL": [], "BUY_MORE": [], "BUY_NEW": []}
    
    if genai_client and len(formatted_holdings) > 0:
        prompt = f"""
        You are a highly aggressive, deeply accurate Wall Street quantitative analyst.
        The user has a MULTI-BROKERAGE portfolio equity of ${total_equity:.2f}.
        Here is the JSON of their precise unified portfolio (including percentage changes, current prices, institution mapping, and exact quantities):
        {json.dumps(formatted_holdings)}
        
        Provide powerful, actionable insights focused purely on maximizing profits based on general market news, massive geopolitical shifts, imminent IPOs, trade deals, war updates, and mathematical return efficiency.
        Respond STRICTLY in pure valid JSON formatting with no markdown blocks, with EXACTLY this schema structure:
        {{
            "SELL": [{{"symbol": "TICKER", "insight": "Powerful reason based on news/charts..."}}],
            "BUY_MORE": [{{"symbol": "TICKER", "insight": "Powerful reason..."}}],
            "BUY_NEW": [{{"symbol": "TICKER", "insight": "Powerful reason..."}}],
            "MACRO_EVENTS": [{{"type": "War/IPO/Trade", "text": "Dramatic breaking news or speculation affecting the market...", "impact": "positive or negative"}}]
        }}
        """
        try:
            response = genai_client.models.generate_content(
                model='gemini-2.5-flash',
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                )
            )
            ai_recommendation = json.loads(response.text)
        except Exception as e:
            ai_recommendation = {"error": f"AI Parsing Error: {str(e)}"}

    if not formatted_holdings and len(tokens) > 0:
        return {"user_email": user['email'], "needs_plaid": True, "error": "All linked brokerages failed or expired. Please re-connect."}

    return {
        "user_email": user['email'],
        "equity": total_equity,
        "holdings": formatted_holdings,
        "ai_recommendation": ai_recommendation
    }
