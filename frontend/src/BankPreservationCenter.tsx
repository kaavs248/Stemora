import { useEffect, useState, type FormEvent } from 'react';
import { apiGet, apiPatch, apiPost } from './lib/api';

type Bank = { id: string; bankCode: string; organization: { name: string } };
type BankApplication = { id: string; institutionName: string; registrationNumber: string; address: string; contactName: string; contactPhone: string; status: string; user?: { email: string }; createdAt: string };
type Preservation = { id: string; sampleType: string; notes?: string | null; status: string; requestedAt: string; appointmentAt?: string | null; decisionReason?: string | null; bank?: { organization?: { name: string } }; donor?: { donorCode: string } };
type ResearchRequest = { id: string; purpose: string; status: string; sample?: { sampleCode: string; sampleType: string }; researcher?: { user?: { email: string }; organization?: { name: string } }; decisionReason?: string | null };

export default function BankPreservationCenter({ role }: { role: string }) {
  const [banks, setBanks] = useState<Bank[]>([]);
  const [applications, setApplications] = useState<BankApplication[]>([]);
  const [preservation, setPreservation] = useState<Preservation[]>([]);
  const [research, setResearch] = useState<ResearchRequest[]>([]);
  const [bankId, setBankId] = useState('');
  const [sampleType, setSampleType] = useState('CORD_BLOOD');
  const [notes, setNotes] = useState('');
  const [appointments, setAppointments] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');
    const jobs: Promise<unknown>[] = [];
    if (role === 'DONOR') jobs.push(apiGet<Bank[]>('/preservation-requests/banks'), apiGet<Preservation[]>('/preservation-requests'));
    if (role === 'BANK') jobs.push(apiGet<Preservation[]>('/preservation-requests'), apiGet<ResearchRequest[]>('/access-requests'));
    if (role === 'ADMIN') jobs.push(apiGet<BankApplication[]>('/banks/applications'));
    Promise.all(jobs).then(results => {
      if (!active) return;
      if (role === 'DONOR') { setBanks(results[0] as Bank[]); setPreservation(results[1] as Preservation[]); }
      if (role === 'BANK') { setPreservation(results[0] as Preservation[]); setResearch(results[1] as ResearchRequest[]); }
      if (role === 'ADMIN') setApplications(results[0] as BankApplication[]);
      if (role === 'DONOR' && (results[0] as Bank[]).length) setBankId((results[0] as Bank[])[0].id);
    }).catch(e => { if (active) setError(e instanceof Error ? e.message : 'Unable to load bank workflows'); });
    return () => { active = false; };
  }, [role, reload]);

  const submitPreservation = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try { await apiPost('/preservation-requests', { bankId, sampleType, notes }); setNotes(''); setNotice('Preservation request submitted to the selected bank.'); setReload(v => v + 1); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to submit request'); }
    finally { setBusy(false); }
  };
  const reviewPreservation = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusy(true); setError(''); setNotice('');
    try { await apiPatch('/preservation-requests/' + id + '/review', { decision, decisionReason: reasons[id] ?? '', ...(decision === 'APPROVED' ? { appointmentAt: appointments[id] } : {}) }); setNotice('Preservation request reviewed.'); setReload(v => v + 1); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to review request'); }
    finally { setBusy(false); }
  };
  const reviewBank = async (id: string, decision: string) => {
    setBusy(true); setError(''); setNotice('');
    try { await apiPatch('/banks/applications/' + id + '/review', { decision, note: reasons[id] ?? '' }); setNotice('Bank application review saved.'); setReload(v => v + 1); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to review bank'); }
    finally { setBusy(false); }
  };
  const reviewResearch = async (id: string, decision: 'approve' | 'reject') => {
    setBusy(true); setError(''); setNotice('');
    try { await apiPatch('/access-requests/' + id + '/' + decision, { decisionReason: reasons[id] ?? '' }); setNotice('Research access request reviewed.'); setReload(v => v + 1); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to review research request'); }
    finally { setBusy(false); }
  };

  return <section className="workspace-panel section-view">
    <span className="section-kicker">BANK OPERATIONS · PRESERVATION · RESEARCH GOVERNANCE</span>
    <h2>{role === 'ADMIN' ? 'Bank onboarding approvals' : role === 'DONOR' ? 'Preserve your sample' : 'Bank operations'}</h2>
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {notice && <p className="review-success" role="status">{notice}</p>}
    {role === 'ADMIN' && (applications.length === 0 ? <p>No bank applications are waiting for review.</p> : <div className="data-table-wrap"><table className="workspace-data-table"><thead><tr><th>Institution</th><th>Registration</th><th>Contact</th><th>Email</th><th>Status</th><th>Review</th></tr></thead><tbody>{applications.map(a => <tr key={a.id}><td>{a.institutionName}<br />{a.address}</td><td>{a.registrationNumber}</td><td>{a.contactName}<br />{a.contactPhone}</td><td>{a.user?.email ?? '—'}</td><td>{a.status}</td><td><textarea rows={2} value={reasons[a.id] ?? ''} onChange={e => setReasons(v => ({...v,[a.id]:e.target.value}))} />{a.status !== 'APPROVED' && a.status !== 'REJECTED' && <div className="request-review-controls"><button disabled={busy} onClick={() => void reviewBank(a.id,'APPROVED')}>Approve bank</button><button disabled={busy} onClick={() => void reviewBank(a.id,'NEEDS_INFORMATION')}>Request information</button><button disabled={busy} onClick={() => void reviewBank(a.id,'REJECTED')}>Reject</button></div>}</td></tr>)}</tbody></table></div>)}
    {role === 'DONOR' && <>
      {banks.length === 0 ? <p>No approved banks are currently available.</p> : <form className="family-form" onSubmit={submitPreservation}>
        <label>Choose an approved bank<select required value={bankId} onChange={e => setBankId(e.target.value)}>{banks.map(b => <option key={b.id} value={b.id}>{b.organization.name} · {b.bankCode}</option>)}</select></label>
        <label>Sample type<select value={sampleType} onChange={e => setSampleType(e.target.value)}><option value="CORD_BLOOD">Cord blood</option><option value="BONE_MARROW">Bone marrow</option><option value="PERIPHERAL_BLOOD">Peripheral blood</option><option value="ADIPOSE_TISSUE">Adipose tissue</option><option value="OTHER">Other</option></select></label>
        <label>Additional notes<textarea rows={3} maxLength={1500} value={notes} onChange={e => setNotes(e.target.value)} /></label>
        <button type="submit" disabled={busy || !bankId}>Submit preservation request</button>
      </form>}
      <h3>Your preservation requests</h3>
      {preservation.length === 0 ? <p>You have not submitted a preservation request.</p> : <div className="data-table-wrap"><table className="workspace-data-table"><thead><tr><th>Bank</th><th>Sample type</th><th>Requested</th><th>Status</th><th>Appointment</th><th>Bank note</th></tr></thead><tbody>{preservation.map(p => <tr key={p.id}><td>{p.bank?.organization?.name ?? '—'}</td><td>{p.sampleType}</td><td>{new Date(p.requestedAt).toLocaleString()}</td><td>{p.status}</td><td>{p.appointmentAt ? new Date(p.appointmentAt).toLocaleString() : '—'}</td><td>{p.decisionReason ?? '—'}</td></tr>)}</tbody></table></div>}
    </>}
    {role === 'BANK' && <>
      <h3>Donor preservation requests</h3>
      {preservation.length === 0 ? <p>No preservation requests are assigned to your bank.</p> : <div className="data-table-wrap"><table className="workspace-data-table"><thead><tr><th>Donor reference</th><th>Sample type</th><th>Notes</th><th>Status</th><th>Appointment (local time)</th><th>Decision</th></tr></thead><tbody>{preservation.map(p => <tr key={p.id}><td>{p.donor?.donorCode ?? '—'}</td><td>{p.sampleType}</td><td>{p.notes ?? '—'}</td><td>{p.status}</td><td>{p.status === 'PENDING' ? <input type="datetime-local" value={appointments[p.id] ?? ''} onChange={e => setAppointments(v => ({...v,[p.id]:e.target.value}))} /> : p.appointmentAt ? new Date(p.appointmentAt).toLocaleString() : '—'}</td><td>{p.status === 'PENDING' ? <><textarea rows={2} value={reasons[p.id] ?? ''} onChange={e => setReasons(v => ({...v,[p.id]:e.target.value}))} /><button disabled={busy || !appointments[p.id]} onClick={() => void reviewPreservation(p.id,'APPROVED')}>Accept & schedule</button><button disabled={busy} onClick={() => void reviewPreservation(p.id,'REJECTED')}>Reject</button></> : p.decisionReason ?? '—'}</td></tr>)}</tbody></table></div>}
      <h3>Research sample access requests</h3>
      {research.length === 0 ? <p>No research access requests are assigned to your bank.</p> : <div className="data-table-wrap"><table className="workspace-data-table"><thead><tr><th>Sample</th><th>Researcher</th><th>Purpose</th><th>Status</th><th>Decision</th></tr></thead><tbody>{research.map(r => <tr key={r.id}><td>{r.sample?.sampleCode ?? r.sample?.sampleType ?? '—'}</td><td>{r.researcher?.user?.email ?? r.researcher?.organization?.name ?? '—'}</td><td>{r.purpose}</td><td>{r.status}</td><td>{r.status === 'PENDING' ? <><textarea rows={2} value={reasons[r.id] ?? ''} onChange={e => setReasons(v => ({...v,[r.id]:e.target.value}))} /><button disabled={busy} onClick={() => void reviewResearch(r.id,'approve')}>Approve</button><button disabled={busy} onClick={() => void reviewResearch(r.id,'reject')}>Reject</button></> : r.decisionReason ?? '—'}</td></tr>)}</tbody></table></div>}
    </>}
  </section>;
}
