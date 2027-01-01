
import { useState, type FormEvent } from 'react';
import { login, register, submitBankApplication, type AuthUser } from './lib/api';
import './AuthScreen.css';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
  onBack: () => void;
}

export default function AuthScreen({
  onAuthenticated,
  onBack,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<'DONOR' | 'RESEARCHER' | 'BANK'>('DONOR');
  const [institutionName, setInstitutionName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [address, setAddress] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);

    try {
      const result =
        mode === 'login'
          ? await login(email.trim(), password)
          : role === 'BANK'
            ? await submitBankApplication({ email: email.trim(), password, institutionName, registrationNumber, address, contactName, contactPhone }).then(result => { setNotice(result.message); return null; })
            : await register(email.trim(), password, role);

      if (result) onAuthenticated(result.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Authentication failed.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <button className="auth-back" onClick={onBack} type="button">
        ← Back to STEMORA
      </button>

      <section className="auth-card">
        <div className="auth-mark">S</div>
        <div className="auth-eyebrow">STEMORA · SECURE WORKSPACE</div>

        <h1>
          {mode === 'login' ? (
            <>Welcome <span>back.</span></>
          ) : (
            <>Join <span>STEMORA.</span></>
          )}
        </h1>

        <p className="auth-description">
          {mode === 'login'
            ? 'Sign in to access your stem cell banking workspace.'
            : 'Create an account to access the STEMORA platform.'}
        </p>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="auth-field">
              <label htmlFor="auth-role">Account type</label>
              <select
                id="auth-role"
                value={role}
                onChange={(event) =>
                  setRole(event.target.value as 'DONOR' | 'RESEARCHER' | 'BANK')
                }
              >
                <option value="DONOR">Donor</option>
                <option value="RESEARCHER">Researcher</option>
                <option value="BANK">Stem cell bank</option>
              </select>
            </div>
          )}

          {mode === 'register' && role === 'BANK' && <>
            <div className="auth-field"><label htmlFor="bank-institution">Institution name</label><input id="bank-institution" required value={institutionName} onChange={e => setInstitutionName(e.target.value)} /></div>
            <div className="auth-field"><label htmlFor="bank-registration">Registration number</label><input id="bank-registration" required value={registrationNumber} onChange={e => setRegistrationNumber(e.target.value)} /></div>
            <div className="auth-field"><label htmlFor="bank-address">Institution address</label><input id="bank-address" required value={address} onChange={e => setAddress(e.target.value)} /></div>
            <div className="auth-field"><label htmlFor="bank-contact">Contact person</label><input id="bank-contact" required value={contactName} onChange={e => setContactName(e.target.value)} /></div>
            <div className="auth-field"><label htmlFor="bank-phone">Contact phone</label><input id="bank-phone" required value={contactPhone} onChange={e => setContactPhone(e.target.value)} /></div>
            <p>Bank accounts remain inactive until an administrator approves the application.</p>
          </>}
          <div className="auth-field">
            <label htmlFor="auth-email">Email address</label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={254}
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              autoComplete={
                mode === 'login' ? 'current-password' : 'new-password'
              }
              placeholder={
                mode === 'register'
                  ? 'At least 8 characters'
                  : 'Enter your password'
              }
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={mode === 'register' ? 8 : undefined}
              maxLength={72}
              required
            />
          </div>

          {notice && <div className="review-success" role="status">{notice}</div>}
          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <button className="auth-submit" type="submit" disabled={busy}>
            {busy
              ? 'Please wait…'
              : mode === 'login'
                ? 'Sign in securely →'
                : 'Create account →'}
          </button>
        </form>

        <div className="auth-security">
          <span>◆</span>
          Your credentials are verified by the STEMORA API.
        </div>
      </section>

      <p className="auth-footer">
        TRACEABILITY <span>·</span> CONSENT <span>·</span> INTEGRITY
      </p>
    </main>
  );
}
