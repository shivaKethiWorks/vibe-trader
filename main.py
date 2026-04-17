import os
import robin_stocks.robinhood as r
from dotenv import load_dotenv

def login():
    load_dotenv()
    username = os.environ.get('ROBINHOOD_USERNAME')
    password = os.environ.get('ROBINHOOD_PASSWORD')
    
    if not username or not password or username == "your_username_or_email_here":
        print("Please set your ROBINHOOD_USERNAME and ROBINHOOD_PASSWORD in the .env file.")
        return False
        
    print("Logging into Robinhood...")
    try:
        # The robin_stocks library will automatically prompt you in the terminal 
        # to enter your 2FA (SMS or Authenticator App) code if you have it enabled.
        login_result = r.login(username, password)
        print("Login successful!")
        return True
    except Exception as e:
        print(f"Error logging in: {e}")
        return False

def main():
    if not login():
        return
        
    print("\nFetching your profile...")
    try:
        profile = r.build_user_profile()
        print("\n--- Profile Summary ---")
        if 'equity' in profile:
            print(f"Total Portfolio Equity: ${profile['equity']}")
        
        # Example of getting holdings
        print("\nFetching your holdings...")
        holdings = r.build_holdings()
        if not holdings:
            print("No current holdings found.")
        else:
            print(f"You hold {len(holdings)} different assets/stocks.")
            for symbol, data in holdings.items():
                print(f" - {symbol}: {data['quantity']} shares @ ${data['average_buy_price']}")
                
    except Exception as e:
        print(f"Failed to fetch data: {e}")
        
    finally:
        # Always good practice to logout when done
        r.logout()
        print("\nLogged out from Robinhood.")

if __name__ == "__main__":
    main()
