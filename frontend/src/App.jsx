import { useState, useEffect } from 'react'
import { GoogleLogin } from '@react-oauth/google'
import { usePlaidLink } from 'react-plaid-link'
import axios from 'axios'
import './index.css'

const PlaidConnect = ({ linkToken, onPublicToken, label, isMini }) => {
    const { open, ready } = usePlaidLink({
        token: linkToken,
        onSuccess: (public_token, metadata) => onPublicToken(public_token)
    });
    
    if (isMini) {
        return (
            <button onClick={() => open()} disabled={!ready} className="figma-btn" style={{padding: '0.6rem 1.2rem', fontSize: '0.9rem', background: 'transparent', border: '1px solid var(--primary)', color: 'var(--primary)'}}>
                {label}
            </button>
        )
    }

    return (
        <button onClick={() => open()} disabled={!ready} className="figma-btn" style={{width: '100%', padding: '1rem', fontSize: '1.2rem', fontWeight: 'bold', background: 'linear-gradient(135deg, #10b981, #047857)', border: 'none', boxShadow: '0 4px 15px rgba(16,185,129,0.3)'}}>
            {label}
        </button>
    )
}

function App() {
  const [token, setToken] = useState(() => {
      return localStorage.getItem('vibe_trader_google') || null;
  });
  
  const [plaidTokens, setPlaidTokens] = useState(() => {
      const stored = localStorage.getItem('vibe_trader_plaid_tokens');
      return stored ? JSON.parse(stored) : [];
  });
  
  const [linkToken, setLinkToken] = useState(null);
  const [needsPlaid, setNeedsPlaid] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("dashboard");

  useEffect(() => {
      if (token && token !== "demo") {
          fetchDashboard(token, plaidTokens);
      }
  }, []);

  const handleSuccess = (credentialResponse) => {
    const idToken = credentialResponse.credential;
    setToken(idToken);
    localStorage.setItem('vibe_trader_google', idToken);
    fetchDashboard(idToken, plaidTokens);
  };

  const handleLogout = () => {
      setToken(null);
      setData(null);
      setNeedsPlaid(false);
      localStorage.removeItem('vibe_trader_google');
      // Intentionally NOT wiping plaid tokens to preserve cross-session multi-brokerage connections!
  };

  const generateLinkToken = async (idToken) => {
      try {
          const res = await axios.post('http://localhost:8000/api/create_link_token', {}, {
              headers: { Authorization: `Bearer ${idToken}` }
          });
          setLinkToken(res.data.link_token);
      } catch (err) {
          setError("Failed to initialize Plaid secure link.");
      }
  }

  const handlePlaidSuccess = async (public_token) => {
      setLoading(true);
      try {
          const res = await axios.post('http://localhost:8000/api/set_access_token', { public_token }, {
              headers: { Authorization: `Bearer ${token}` }
          });
          const newToken = res.data.access_token;
          const updatedTokens = [...plaidTokens, newToken];
          
          setPlaidTokens(updatedTokens);
          localStorage.setItem('vibe_trader_plaid_tokens', JSON.stringify(updatedTokens));
          
          fetchDashboard(token, updatedTokens);
      } catch(e) {
          setError("Failed to link bank account securely.");
          setLoading(false);
      }
  }

  const fetchDashboard = async (idToken, pTokens) => {
    setLoading(true);
    setError(null);
    try {
      const headers = { Authorization: `Bearer ${idToken}` };
      
      if (pTokens && pTokens.length > 0) {
          headers['plaid-access-token'] = pTokens.join(",");
      }
      
      const res = await axios.get('http://localhost:8000/api/dashboard', { headers });
      
      if (res.data.error) {
        setError(res.data.error);
        if (res.data.needs_plaid) {
            setNeedsPlaid(true);
            generateLinkToken(idToken);
        }
      } else if (res.data.needs_plaid || (pTokens && pTokens.length === 0)) {
        setNeedsPlaid(true);
        generateLinkToken(idToken);
      } else {
        setNeedsPlaid(false);
        setData(res.data);
        if (!linkToken) {
            generateLinkToken(idToken);
        }
      }
    } catch (err) {
      setError("Connection failed. Ensure API is running.");
      if (err.response && err.response.status === 401) {
          handleLogout();
      }
    }
    setLoading(false);
  };

  const loadDemoData = () => {
    setToken("demo");
    setNeedsPlaid(false);
    setData({
      equity: 1245890.50,
      ai_recommendation: {
        MACRO_EVENTS: [
           {type: "Trade Wars", text: "Escalating tariff discussions in semiconductor logistics lines indicating extreme supply shock vulnerability.", impact: "negative"},
           {type: "IPO Watch", text: "Stripe files highly anticipated confidential S-1. Market projects monumental $80B+ valuation causing liquidity displacement.", impact: "positive"},
           {type: "Geopolitical Conflict", text: "Rising tensions in the oil-transit corridors causing 8% week-over-week friction in energy futures.", impact: "negative"}
        ],
        SELL: [
          {symbol: "TSLA", insight: "Overextended RSI and weakening demand models indicate a local top."},
          {symbol: "AMC", insight: "Fundamentals diverge severely from derivative volume trends."}
        ],
        BUY_MORE: [
          {symbol: "NVDA", insight: "Compute demand trajectory outperforms current market pricing by 40% amidst new AI chip embargo rumors."},
          {symbol: "MSFT", insight: "Cloud division margins expanding significantly faster than baseline projections."}
        ],
        BUY_NEW: [
          {symbol: "ETH", insight: "On-chain velocity suggesting heavy institutional accumulation layer at current levels."}
        ]
      },
      holdings: [
        { symbol: "NVDA", type: "Stock", institution: "Robinhood", quantity: 450, average_buy_price: 230.50, current_price: 890.20, equity: 400590.00, percent_change: 286.20 },
        { symbol: "BTC", type: "Crypto", institution: "Coinbase", quantity: 7.25, average_buy_price: 28000.00, current_price: 68500.00, equity: 496625.00, percent_change: 144.64 },
        { symbol: "MSFT", type: "Stock", institution: "Fidelity", quantity: 500, average_buy_price: 310.00, current_price: 420.00, equity: 210000.00, percent_change: 35.48 },
        { symbol: "TSLA", type: "Stock", institution: "Charles Schwab", quantity: 800, average_buy_price: 260.00, current_price: 173.34, equity: 138675.00, percent_change: -33.33 },
      ]
    });
  };

  const renderAISection = (title, items, className, icon) => {
    if (!items || items.length === 0) return null;
    return (
      <div className={`figma-card ai-category ${className} fade-in`}>
        <h3>{icon} {title}</h3>
        {items.map((item, i) => (
          <div key={i} className="insight-item">
            <span className="insight-sym">{item.symbol}</span>
            <span className="insight-text">{item.insight}</span>
          </div>
        ))}
      </div>
    );
  };

  if (!token) {
    return (
      <div className="login-page">
        <div className="figma-card login-box fade-in">
          <h1 style={{textTransform: 'uppercase', letterSpacing: '4px', background: 'linear-gradient(to right, #10b981, #047857)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent'}}>Vibe Trader</h1>
          <p>Connect your multi-brokerage portfolio securely to generate quantitative, mathematically-driven investment & macro-environmental insights.</p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexDirection: 'column', alignItems: 'center' }}>
            <GoogleLogin onSuccess={handleSuccess} onError={() => setError('Authentication Failed')} />
            <div style={{color: 'var(--text-muted)', fontSize: '0.85rem', margin: '0.5rem 0'}}>OR</div>
            <button className="figma-btn" style={{width: '240px', padding: '0.6rem', background: 'rgba(99, 102, 241, 0.2)', color: 'var(--primary)', border: '1px solid rgba(99, 102, 241, 0.4)'}} onClick={loadDemoData}>
              Preview Demo Dashboard
            </button>
          </div>
          {error && <p style={{color: "var(--danger)", marginTop: "1.5rem", fontWeight: "500"}}>{error}</p>}
        </div>
      </div>
    );
  }

  if (token && needsPlaid) {
      return (
      <div className="login-page">
        <div className="figma-card login-box fade-in" style={{padding: '3rem', textAlign: 'center', maxWidth: '600px'}}>
          <div style={{display: 'flex', justifyContent: 'center', marginBottom: '1.5rem'}}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </div>
          <h1 style={{marginBottom: '1rem', fontSize: '1.8rem'}}>Secure Multi-Bank Sync</h1>
          <p style={{marginBottom: '2.5rem', color: 'var(--text-muted)'}}>Vibe Trader uses Plaid to securely connect your brokerages (Robinhood, Fidelity, Charles Schwab) in read-only mode for aggregate tracking.</p>
          {linkToken ? (
              <PlaidConnect linkToken={linkToken} onPublicToken={handlePlaidSuccess} label="Connect Primary Brokerage" />
          ) : (
              <div style={{display: 'flex', justifyContent: 'center', marginTop: '2rem'}}>
                 <div className="spinner"></div>
              </div>
          )}
          {error && <p style={{color: "var(--danger)", marginTop: "1.5rem", fontWeight: "500"}}>{error}</p>}
        </div>
      </div>
      );
  }

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo-circle" style={{background: 'linear-gradient(135deg, #10b981, #047857)'}}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
          </div>
          <h2 style={{textTransform: 'uppercase', letterSpacing: '2px', fontWeight: '800'}}>Vibe Trader</h2>
        </div>
        
        <nav className="nav-menu">
          <div className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
            Overview
          </div>
          <div className="nav-item">
             <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
             Live Intel
          </div>
          <div className={`nav-item ${activeTab === 'roadmap' ? 'active' : ''}`} onClick={() => setActiveTab('roadmap')}>
             <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
             Prod Scale Architecture
          </div>
        </nav>

        <div className="sidebar-footer">
          <button className="figma-btn" onClick={handleLogout}>End Session</button>
        </div>
      </aside>

      <main className="main-content">
        <div className="top-bar fade-in">
          <div className="page-title">
            <h1>Command Center</h1>
            <p>Welcome to Vibe Trader. AI-synchronized asset dominance across {plaidTokens.length || 1} institutions.</p>
          </div>
          {token !== "demo" && linkToken && (
             <PlaidConnect linkToken={linkToken} onPublicToken={handlePlaidSuccess} label="+ Link More Brokerages" isMini={true} />
          )}
        </div>

        {loading && (
          <div className="loader fade-in">
            <div className="spinner"></div>
            Connecting to Quantum AI Sub-layers...
          </div>
        )}

        {error && <div className="figma-card" style={{borderColor: "var(--danger)", color: "var(--danger)"}}>{error}</div>}

        {data && !loading && (
          <div className="content-layers">
            {activeTab === 'roadmap' ? (
              <div className="fade-in">
                <h2 className="section-heading" style={{margin: '0 0 2rem 0'}}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                  Scaling to Enterprise Production
                </h2>
                
                <div className="figma-card" style={{marginBottom: '2rem'}}>
                  <h3 style={{color: 'var(--text-main)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px'}}><span style={{color: 'var(--primary)'}}>1.</span> High-Frequency Data Architecture</h3>
                  <p style={{color: 'var(--text-muted)', lineHeight: '1.6'}}>Migrate from rigid REST API polling to <strong>real-time secure WebSockets (WSS)</strong>. By connecting directly to the exchanges' order book feeds, the platform can process sub-millisecond price changes, immediately updating the React frontend without constantly exhausting rate-limits.</p>
                </div>

                <div className="figma-card" style={{marginBottom: '2rem'}}>
                  <h3 style={{color: 'var(--text-main)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px'}}><span style={{color: 'var(--primary)'}}>2.</span> Asynchronous AI Processing (Celery & Redis)</h3>
                  <p style={{color: 'var(--text-muted)', lineHeight: '1.6'}}>Currently, the API blocks HTTP responses until the Google Gemini AI finishes inferring multi-modal predictions. For production, AI prompts must be offloaded into <strong>Celery message queues backed by Redis</strong>. Users will see instant portfolio loads, while AI insights generate dynamically in the background via Server-Sent Events (SSE).</p>
                </div>

                <div className="figma-card" style={{marginBottom: '2rem'}}>
                  <h3 style={{color: 'var(--text-main)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px'}}><span style={{color: 'var(--primary)'}}>3.</span> Distributed Kubernetes Deployments</h3>
                  <p style={{color: 'var(--text-muted)', lineHeight: '1.6'}}>When concurrent users hit the FastAPI backend, synchronous blocking limits output. Utilizing <strong>Horizontal Pod Autoscaling (HPA) within Kubernetes</strong> will ensure our Uvicorn/Gunicorn worker processes actively scale from 1 to 500 automatically in response to heavy market-day traffic spikes.</p>
                </div>

                <div className="figma-card" style={{marginBottom: '2rem'}}>
                  <h3 style={{color: 'var(--text-main)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px'}}><span style={{color: 'var(--primary)'}}>4.</span> OAuth & Zero-Trust Session Management</h3>
                  <p style={{color: 'var(--text-muted)', lineHeight: '1.6'}}>Transition the basic local-storage JWT handlers to strict, <strong>HttpOnly secure cookies</strong> with sliding-window expiration logic. Storing sensitive user broker tokens safely requires AWS KMS or Google Cloud KMS asymmetric encryption at rest within a high-availability PostgreSQL cluster.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="hero-stats fade-in">
                  <div className="figma-card equity-wrapper" style={{background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.05), rgba(16, 185, 129, 0.1))'}}>
                    <div className="equity-label" style={{color: 'var(--success)'}}>Aggregate Asset Value ({plaidTokens.length || 1} Accounts)</div>
                    <div className="equity-amount">${parseFloat(data.equity).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div>
                  </div>
                </div>

                {data.ai_recommendation && data.ai_recommendation.MACRO_EVENTS && (
                   <>
                      <h2 className="section-heading fade-in" style={{animationDelay: '0.05s'}}>
                         <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" strokeWidth="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
                         Global Macro Intelligence (Trade, War & IPOs)
                      </h2>
                      <div className="figma-card fade-in" style={{animationDelay: '0.1s', marginBottom: '3rem', padding: '1rem 2rem'}}>
                         {data.ai_recommendation.MACRO_EVENTS.map((evt, idx) => (
                            <div key={idx} style={{margin: '1rem 0', paddingBottom: '1rem', borderBottom: '1px solid rgba(255,255,255,0.05)'}}>
                               <div style={{display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px'}}>
                                  <span style={{background: 'rgba(255,255,255,0.1)', padding: '4px 10px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold'}}>{evt.type}</span>
                                  <span style={{color: evt.impact === 'positive' ? 'var(--success)' : 'var(--danger)', fontSize: '0.85rem', fontWeight: '600', textTransform: 'uppercase'}}>{evt.impact} IMPACT</span>
                               </div>
                               <p style={{margin: 0, fontSize: '1rem', lineHeight: '1.5', color: 'var(--text-main)'}}>{evt.text}</p>
                            </div>
                         ))}
                      </div>
                   </>
                )}

                <h2 className="section-heading fade-in" style={{animationDelay: '0.15s'}}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                  Quantitative AI Actions
                </h2>
                
                {data.ai_recommendation && !data.ai_recommendation.error ? (
                  <div className="ai-grid">
                     {renderAISection("Take Profits", data.ai_recommendation.SELL, "sell", <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/></svg>)}
                     {renderAISection("Double Down", data.ai_recommendation.BUY_MORE, "buy-more", <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>)}
                     {renderAISection("New Holdings", data.ai_recommendation.BUY_NEW, "buy-new", <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>)}
                  </div>
                ) : (
                  <div className="figma-card fade-in" style={{color: "var(--danger)", marginBottom: "3rem"}}>
                     {data.ai_recommendation?.error || "AI models unavailable."}
                  </div>
                )}

                <h2 className="section-heading fade-in" style={{animationDelay: '0.2s'}}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>
                  Unified Multi-Broker Ledger
                </h2>
                <div className="figma-card table-container fade-in" style={{animationDelay: '0.3s'}}>
                  <table>
                    <thead>
                      <tr>
                        <th>Asset Profile</th>
                        <th>Institution</th>
                        <th>Volume</th>
                        <th>Cost Basis</th>
                        <th>Market Value</th>
                        <th>Total Eq</th>
                        <th>Unrealized Gains</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.holdings && data.holdings.sort((a,b) => b.equity - a.equity).map((h, i) => (
                        <tr key={h.symbol + i + h.institution}>
                          <td>
                            <span className="sym-name">{h.symbol}</span>
                            <span className="type-badge">{h.type}</span>
                          </td>
                          <td style={{color: 'var(--text-muted)', fontSize: '0.9rem'}}>{h.institution}</td>
                          <td>{h.quantity.toLocaleString(undefined, {maximumFractionDigits: 4})}</td>
                          <td>${h.average_buy_price.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                          <td>${h.current_price.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                          <td>${h.equity.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                          <td className={h.gain_dollars >= 0 ? "positive" : "negative"}>
                             <div style={{fontWeight: '700'}}>{h.gain_dollars >= 0 ? "+" : ""}${h.gain_dollars.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div>
                             <div style={{fontSize: '0.8rem', opacity: 0.8}}>{h.percent_change >= 0 ? "+" : ""}{h.percent_change.toFixed(2)}%</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <button className="figma-btn mobile-logout fade-in" style={{marginTop: '2rem', animationDelay: '0.5s'}} onClick={handleLogout}>End Session (Mobile)</button>
          </div>
        )}
      </main>
    </div>
  )
}
export default App
