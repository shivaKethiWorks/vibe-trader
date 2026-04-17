import os
import json
import plaid
from plaid.api import plaid_api
from plaid.model.link_token_create_request import LinkTokenCreateRequest
from plaid.model.link_token_create_request_user import LinkTokenCreateRequestUser
from plaid.model.products import Products
from plaid.model.country_code import CountryCode
from dotenv import load_dotenv

load_dotenv("C:/Users/Collabera/.gemini/antigravity/scratch/robinhood_app/.env")

configuration = plaid.Configuration(
    host=plaid.Environment.Sandbox,
    api_key={
        'clientId': os.environ.get("PLAID_CLIENT_ID"),
        'secret': os.environ.get("PLAID_SECRET"),
    }
)
client = plaid_api.PlaidApi(plaid.ApiClient(configuration))
request = LinkTokenCreateRequest(
    products=[Products("investments")],
    client_name="Vibe Trader",
    country_codes=[CountryCode("US")],
    language="en",
    user=LinkTokenCreateRequestUser(client_user_id="user1")
)

try:
    response = client.link_token_create(request)
    print("SUCCESS:", response)
except plaid.ApiException as e:
    print("PLAID ERROR:", e.body)
