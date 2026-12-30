import { useState, type FormEvent } from 'react';
import { apiPublicPost } from './lib/api';
import './AuthScreen.css';

interface Props {
  token: string;
  onBack: () => void;
}

export default function FamilyInvitationScreen({ token, onBack }: Props) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [accepted, setAccepted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiPublicPost('/family-invitations/accept', { token, password });
      setAccepted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify this invitation.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <button className="auth-back" onClick={onBack} type="button">← Back to STEMORA</button>
      <section className="auth-card">
        <div className="auth-mark">S</div>
        <div className="auth-eyebrow">STEMORA · FAMILY ACCESS</div>
        <h1>{accepted ? <>Invitation <span>verified.</span></> : <>Verify your <span>invitation.</span></>}</h1>
        {accepted ? (
          <>
            <p className="auth-description">Your account is linked to the family profile. The donor can now grant you access.</p>
            <button className="auth-submit" type="button" onClick={onBack}>Continue to STEMORA</button>
          </>
        ) : (
          <>
            <p className="auth-description">Set a password to verify the invitation and link your family account.</p>
            <form onSubmit={(event) => void handleSubmit(event)}>
              <div className="auth-field">
                <label htmlFor="family-invite-password">Create password</label>
                <input id="family-invite-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} required />
              </div>
              {error && <div className="auth-error" role="alert">{error}</div>}
              <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Verifying…' : 'Verify invitation →'}</button>
            </form>
          </>
        )}
      </section>
      <p className="auth-footer">TRACEABILITY <span>·</span> CONSENT <span>·</span> INTEGRITY</p>
    </main>
  );
}
