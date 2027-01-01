import { useEffect, useState, type FormEvent } from 'react';
import { apiGet, apiPatch, apiPost } from './lib/api';

type Application = {
  id: string; userId: string; applicantType: 'RESEARCHER' | 'PATIENT';
  status: string; institutionName?: string | null; submittedAt: string;
  reviewedAt?: string | null; reviewNote?: string | null; user?: { email: string };
};
type MyApplication = Pick<Application, 'id' | 'applicantType' | 'status' | 'institutionName' | 'submittedAt' | 'reviewedAt' | 'reviewNote'> & { blockchainTxHash?: string | null };

export default function VerificationCenter({ role }: { role: string }) {
  const [items, setItems] = useState<Application[]>([]);
  const [mine, setMine] = useState<MyApplication | null>(null);
  const [type, setType] = useState(role === 'RESEARCHER' ? 'RESEARCHER' : 'PATIENT');
  const [institution, setInstitution] = useState('');
  const [docs, setDocs] = useState([{ documentType: 'IDENTITY', fileHash: '', storageKey: '' }]);
  const [note, setNote] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    if (role === 'ADMIN' || role === 'MEDICAL_VERIFIER') setItems(await apiGet<Application[]>('/verifications'));
    else { const result = await apiGet<{ application: MyApplication | null }>('/verifications/me'); setMine(result.application); }
  };
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : 'Unable to load verification data')); }, [role]);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await apiPost('/verifications', { applicantType: type, institutionName: institution, documents: docs });
      setNotice('Application submitted. Your documents are awaiting review.'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Submission failed'); } finally { setBusy(false); }
  };
  const review = async (id: string, decision: string) => {
    setBusy(true); setError(''); setNotice('');
    try { await apiPatch(`/verifications/${id}/review`, { decision, note: note[id] ?? '' }); setNotice('Review recorded with blockchain transaction proof.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Review failed'); } finally { setBusy(false); }
  };
  return <section className="workspace-panel section-view">
    <span className="section-kicker">IDENTITY · ELIGIBILITY · AUDITABILITY</span>
    <h2>{role === 'ADMIN' ? 'Applicant verification queue' : role === 'MEDICAL_VERIFIER' ? 'Clinical review queue' : role === 'DONOR' ? 'Donor verification' : 'Researcher verification'}</h2>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    {notice && <p role="status" className="review-success">{notice}</p>}
    {role === 'ADMIN' || role === 'MEDICAL_VERIFIER' ? <div className="data-table-wrap"><table className="workspace-data-table">
      <thead><tr><th>Applicant</th><th>Type</th><th>Institution</th><th>Status</th><th>Submitted</th><th>Review note</th><th>Decision</th></tr></thead>
      <tbody>{items.map(item => <tr key={item.id}><td>{item.user?.email ?? item.userId}</td><td>{item.applicantType === 'PATIENT' ? 'DONOR' : item.applicantType}</td><td>{item.institutionName ?? '—'}</td><td>{item.status}</td><td>{new Date(item.submittedAt).toLocaleString()}</td><td><textarea rows={2} value={note[item.id] ?? ''} onChange={e => setNote(v => ({...v,[item.id]:e.target.value}))} /></td><td><div className="request-review-controls">
        {item.status !== 'APPROVED' && item.status !== 'REJECTED' && <>
          {role === 'MEDICAL_VERIFIER' ? <>{item.applicantType === 'PATIENT' && <button disabled={busy || item.status !== 'IDENTITY_VERIFIED'} onClick={() => void review(item.id,'MEDICAL_CLEARED')}>Record medical clearance</button>}</> : <>{item.applicantType === 'RESEARCHER' ? <><button disabled={busy} onClick={() => void review(item.id,'IDENTITY_VERIFIED')}>Verify identity</button><button disabled={busy || item.status !== 'IDENTITY_VERIFIED'} onClick={() => void review(item.id,'APPROVED')}>Approve</button></> : <><button disabled={busy} onClick={() => void review(item.id,'IDENTITY_VERIFIED')}>Identity verified</button><button disabled={busy || item.status !== 'IDENTITY_VERIFIED'} onClick={() => void review(item.id,'MEDICAL_CLEARED')}>Medical cleared</button><button disabled={busy || item.status !== 'MEDICAL_CLEARED'} onClick={() => void review(item.id,'APPROVED')}>Approve</button></>}</>}
          {role === 'ADMIN' && <><button disabled={busy} onClick={() => void review(item.id,'NEEDS_INFORMATION')}>Request documents</button><button disabled={busy} onClick={() => void review(item.id,'REJECTED')}>Reject</button></>}
        </>}</div></td></tr>)}</tbody></table></div> : <>
      {mine ? <div><p>Current application: <strong>{mine.status}</strong></p><p>Type: {mine.applicantType === 'PATIENT' ? 'Donor' : 'Researcher'}</p><p>Submitted: {new Date(mine.submittedAt).toLocaleString()}</p>{mine.reviewNote && <p>Reviewer note: {mine.reviewNote}</p>}{mine.blockchainTxHash && <p>Blockchain proof: <code>{mine.blockchainTxHash}</code></p>}</div> : <form onSubmit={submit} className="family-form">
        <label>Applicant type<select value={type} onChange={e => setType(e.target.value)}><option value="RESEARCHER">Researcher</option><option value="PATIENT">Donor</option></select></label>
        {type === 'RESEARCHER' && <label>Institution<input required value={institution} onChange={e => setInstitution(e.target.value)} /></label>}
        <p>Enter the private storage reference and SHA-256 hash generated by your approved secure document-storage process. Do not paste medical or identity documents into this form.</p>
        {docs.map((doc,i) => <fieldset key={i}><label>Document type<input value={doc.documentType} onChange={e => setDocs(v => v.map((d,j)=>j===i?{...d,documentType:e.target.value}:d))} /></label><label>SHA-256 hash<input required pattern="[a-fA-F0-9]{64}" value={doc.fileHash} onChange={e => setDocs(v => v.map((d,j)=>j===i?{...d,fileHash:e.target.value}:d))} /></label><label>Private storage key<input required value={doc.storageKey} onChange={e => setDocs(v => v.map((d,j)=>j===i?{...d,storageKey:e.target.value}:d))} /></label></fieldset>)}
        <button type="button" disabled={docs.length>=8} onClick={() => setDocs(v=>[...v,{documentType:'SUPPORTING',fileHash:'',storageKey:''}])}>Add document</button>
        <button type="submit" disabled={busy}>{busy?'Submitting…':'Submit for verification'}</button>
      </form>}
    </>}
  </section>;
}
