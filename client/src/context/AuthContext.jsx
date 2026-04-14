import { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);
const API = '/api/auth';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) { setLoading(false); return; }
    fetch(`${API}/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(data => setUser(data.user))
      .catch(() => { localStorage.removeItem('token'); setToken(null); })
      .finally(() => setLoading(false));
  }, [token]);

  // STEP 1 — sends registration data, gets back email to verify
  // Returns the email so AuthPage can show the OTP screen
  async function register(username, email, password) {
    let r;
    try {
      r = await fetch(`${API}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password }),
      });
    } catch {
      throw new Error('Cannot reach server — is it running on port 3001?');
    }
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); } catch { throw new Error(`Server error (${r.status})`); }
    if (!r.ok) throw new Error(data.message || 'Registration failed');
    return data.email; // return email so AuthPage knows where OTP was sent
  }

  // STEP 2 — submits the OTP, gets back JWT if correct
  async function verifyOtp(email, otp) {
    let r;
    try {
      r = await fetch(`${API}/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp }),
      });
    } catch {
      throw new Error('Cannot reach server — is it running on port 3001?');
    }
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); } catch { throw new Error(`Server error (${r.status})`); }
    if (!r.ok) throw new Error(data.message || 'Verification failed');
    localStorage.setItem('token', data.token);
    setToken(data.token);
    setUser(data.user);
  }

  async function login(email, password) {
    let r;
    try {
      r = await fetch(`${API}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
    } catch {
      throw new Error('Cannot reach server — is it running on port 3001?');
    }
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); } catch { throw new Error(`Server error (${r.status})`); }
    if (!r.ok) {
      const err = new Error(data.message || 'Login failed');
      err.needsVerification = data.needsVerification || false;
      err.email = data.email;
      throw err;
    }
    localStorage.setItem('token', data.token);
    setToken(data.token);
    setUser(data.user);
  }

  function logout() {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, verifyOtp, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
