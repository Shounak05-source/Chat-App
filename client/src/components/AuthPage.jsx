import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export default function AuthPage() {
  const { login, register, verifyOtp } = useAuth();
  const [mode, setMode] = useState('login');         // 'login' | 'register' | 'otp'
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [otp, setOtp] = useState(['', '', '', '', '', '']); // 6 individual digit boxes
  const [pendingEmail, setPendingEmail] = useState('');     // email waiting for OTP
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);        // countdown for resend button
  const otpRefs = useRef([]);                               // refs for each OTP input box

  // Start 30-second countdown when OTP screen appears
  useEffect(() => {
    if (mode !== 'otp') return;
    setResendTimer(30);
    const interval = setInterval(() => {
      setResendTimer(t => {
        if (t <= 1) { clearInterval(interval); return 0; }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [mode]);

  function set(k) {
    return (e) => {
      setForm(f => ({ ...f, [k]: e.target.value }));
      if (fieldErrors[k]) setFieldErrors(fe => ({ ...fe, [k]: '' }));
    };
  }

  function handleEmailBlur() {
    if (form.email && !isValidEmail(form.email))
      setFieldErrors(fe => ({ ...fe, email: 'Please enter a valid email address' }));
    else
      setFieldErrors(fe => ({ ...fe, email: '' }));
  }

  function validate() {
    const errors = {};
    if (mode === 'register' && form.username.trim().length < 3)
      errors.username = 'Username must be at least 3 characters';
    if (!form.email.trim()) errors.email = 'Email is required';
    else if (!isValidEmail(form.email)) errors.email = 'Please enter a valid email address';
    if (form.password.length < 6) errors.password = 'Password must be at least 6 characters';
    return errors;
  }

  // ── Handle OTP digit input ──────────────────
  function handleOtpChange(index, value) {
    // Only allow single digit
    const digit = value.replace(/\D/, '').slice(-1);
    const next = [...otp];
    next[index] = digit;
    setOtp(next);
    setError('');

    // Auto-focus next box when a digit is entered
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpKeyDown(index, e) {
    // On backspace with empty box, go back to previous box
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  }

  function handleOtpPaste(e) {
    // Allow pasting a full 6-digit code at once
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const next = [...otp];
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setOtp(next);
    otpRefs.current[Math.min(pasted.length, 5)]?.focus();
  }

  // ── Submit register / login form ────────────
  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const errors = validate();
    if (Object.keys(errors).length > 0) { setFieldErrors(errors); return; }

    setLoading(true);
    try {
      if (mode === 'login') {
        await login(form.email, form.password);
      } else {
        // register returns the email to verify
        const email = await register(form.username, form.email, form.password);
        setPendingEmail(email);
        setMode('otp');
      }
    } catch (err) {
      // If login says needsVerification, go to OTP screen
      if (err.needsVerification) {
        setPendingEmail(form.email);
        setMode('otp');
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }

  // ── Submit OTP ──────────────────────────────
  async function handleVerify(e) {
    e.preventDefault();
    const code = otp.join('');
    if (code.length < 6) { setError('Please enter the full 6-digit code'); return; }

    setLoading(true);
    setError('');
    try {
      await verifyOtp(pendingEmail, code);
    } catch (err) {
      setError(err.message);
      setOtp(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  }

  // ── Resend OTP ──────────────────────────────
  async function handleResend() {
    if (resendTimer > 0) return;
    setError('');
    try {
      await fetch('/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: pendingEmail }),
      });
      setResendTimer(30);
      setOtp(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
    } catch {
      setError('Failed to resend. Please try again.');
    }
  }

  function switchMode() {
    setMode(m => m === 'login' ? 'register' : 'login');
    setError(''); setFieldErrors({});
    setForm({ username: '', email: '', password: '' });
  }

  // ── OTP Screen ──────────────────────────────
  if (mode === 'otp') {
    return (
      <div style={s.wrap}>
        <div style={s.card}>
          <div style={s.logo}>
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="10" fill="var(--accent)" opacity="0.15"/>
              <path d="M8 10h16M8 16h10M8 22h13" stroke="var(--accent2)" strokeWidth="2" strokeLinecap="round"/>
              <circle cx="25" cy="22" r="3" fill="var(--accent)"/>
            </svg>
            <span style={s.logoText}>convey</span>
          </div>

          <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
            <div style={s.otpIcon}>✉️</div>
            <h1 style={s.heading}>Check your email</h1>
            <p style={s.sub}>
              We sent a 6-digit code to<br/>
              <strong style={{ color: 'var(--text)' }}>{pendingEmail}</strong>
            </p>
          </div>

          <form onSubmit={handleVerify} style={s.form}>
            {/* 6 individual digit boxes */}
            <div style={s.otpRow} onPaste={handleOtpPaste}>
              {otp.map((digit, i) => (
                <input
                  key={i}
                  ref={el => otpRefs.current[i] = el}
                  style={{
                    ...s.otpBox,
                    borderColor: error ? 'var(--danger)' : digit ? 'var(--accent)' : 'var(--border)',
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={e => handleOtpChange(i, e.target.value)}
                  onKeyDown={e => handleOtpKeyDown(i, e)}
                  autoFocus={i === 0}
                />
              ))}
            </div>

            {error && <p style={s.error}>{error}</p>}

            <button style={{ ...s.btn, opacity: loading ? 0.6 : 1 }} type="submit" disabled={loading}>
              {loading ? 'Verifying…' : 'Verify email'}
            </button>
          </form>

          <p style={{ ...s.toggle, marginTop: '1.25rem' }}>
            Didn't receive it?{' '}
            <button
              style={{ ...s.link, opacity: resendTimer > 0 ? 0.4 : 1, cursor: resendTimer > 0 ? 'default' : 'pointer' }}
              onClick={handleResend}
              disabled={resendTimer > 0}
            >
              {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend code'}
            </button>
          </p>

          <p style={{ ...s.toggle, marginTop: '0.5rem' }}>
            <button style={s.link} onClick={() => { setMode('register'); setError(''); }}>
              ← Back
            </button>
          </p>
        </div>
      </div>
    );
  }

  // ── Login / Register Screen ─────────────────
  return (
    <div style={s.wrap}>
      <div style={s.card}>
        <div style={s.logo}>
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
            <rect width="32" height="32" rx="10" fill="var(--accent)" opacity="0.15"/>
            <path d="M8 10h16M8 16h10M8 22h13" stroke="var(--accent2)" strokeWidth="2" strokeLinecap="round"/>
            <circle cx="25" cy="22" r="3" fill="var(--accent)"/>
          </svg>
          <span style={s.logoText}>convey</span>
        </div>

        <h1 style={s.heading}>{mode === 'login' ? 'Welcome back' : 'Create account'}</h1>
        <p style={s.sub}>{mode === 'login' ? 'Sign in to continue chatting' : 'Join the conversation'}</p>

        <form onSubmit={handleSubmit} style={s.form} noValidate>
          {mode === 'register' && (
            <div style={s.field}>
              <label style={s.label}>Username</label>
              <input style={{ ...s.input, borderColor: fieldErrors.username ? 'var(--danger)' : undefined }}
                type="text" placeholder="your_handle" value={form.username}
                onChange={set('username')} autoComplete="username" />
              {fieldErrors.username && <span style={s.fieldError}>{fieldErrors.username}</span>}
            </div>
          )}

          <div style={s.field}>
            <label style={s.label}>Email</label>
            <input style={{ ...s.input, borderColor: fieldErrors.email ? 'var(--danger)' : undefined }}
              type="email" placeholder="you@example.com" value={form.email}
              onChange={set('email')} onBlur={handleEmailBlur} autoComplete="email" />
            {fieldErrors.email && <span style={s.fieldError}>{fieldErrors.email}</span>}
          </div>

          <div style={s.field}>
            <label style={s.label}>Password</label>
            <input style={{ ...s.input, borderColor: fieldErrors.password ? 'var(--danger)' : undefined }}
              type="password" placeholder={mode === 'register' ? 'min 6 characters' : '••••••••'}
              value={form.password} onChange={set('password')}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            {fieldErrors.password && <span style={s.fieldError}>{fieldErrors.password}</span>}
          </div>

          {error && <p style={s.error}>{error}</p>}

          <button style={{ ...s.btn, opacity: loading ? 0.6 : 1 }} type="submit" disabled={loading}>
            {loading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Continue'}
          </button>
        </form>

        <p style={s.toggle}>
          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          <button style={s.link} onClick={switchMode}>
            {mode === 'login' ? 'Sign up' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
}

const s = {
  wrap: { height: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', padding: '1rem' },
  card: { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '2.5rem 2rem', width: '100%', maxWidth: '400px', animation: 'fadeUp 0.3s ease' },
  logo: { display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1.5rem' },
  logoText: { fontFamily: 'var(--mono)', fontSize: '1.2rem', fontWeight: 500, color: 'var(--accent2)', letterSpacing: '-0.02em' },
  heading: { fontSize: '1.5rem', fontWeight: 500, color: 'var(--text)', marginBottom: '0.25rem', letterSpacing: '-0.02em' },
  sub: { color: 'var(--muted)', fontSize: '0.9rem', marginBottom: '1.75rem', lineHeight: 1.6 },
  form: { display: 'flex', flexDirection: 'column', gap: '1rem' },
  field: { display: 'flex', flexDirection: 'column', gap: '4px' },
  label: { fontSize: '0.8rem', color: 'var(--muted)', fontFamily: 'var(--mono)', letterSpacing: '0.04em' },
  input: { background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '8px', padding: '0.65rem 0.875rem', color: 'var(--text)', fontSize: '0.95rem', outline: 'none', transition: 'border-color 0.15s' },
  fieldError: { fontSize: '0.78rem', color: 'var(--danger)', paddingLeft: '2px' },
  error: { color: 'var(--danger)', fontSize: '0.85rem', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.2)', borderRadius: '8px', padding: '0.5rem 0.75rem' },
  btn: { background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: '8px', padding: '0.7rem', fontSize: '0.95rem', fontWeight: 500, cursor: 'pointer', transition: 'opacity 0.15s', marginTop: '0.25rem' },
  toggle: { color: 'var(--muted)', fontSize: '0.875rem', textAlign: 'center', marginTop: '1.5rem' },
  link: { background: 'none', border: 'none', color: 'var(--accent2)', cursor: 'pointer', fontSize: 'inherit', fontWeight: 500, padding: 0 },
  otpIcon: { fontSize: '2.5rem', marginBottom: '0.75rem' },
  otpRow: { display: 'flex', gap: '8px', justifyContent: 'center', margin: '0.5rem 0' },
  otpBox: { width: '46px', height: '56px', textAlign: 'center', fontSize: '1.4rem', fontWeight: 600, fontFamily: 'var(--mono)', background: 'var(--surface2)', border: '1.5px solid', borderRadius: '10px', color: 'var(--text)', outline: 'none', transition: 'border-color 0.15s', caretColor: 'transparent' },
};
