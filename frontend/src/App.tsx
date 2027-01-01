import { useEffect, useState, type FormEvent } from 'react';
import AuthScreen from './AuthScreen';
import FamilyInvitationScreen from './FamilyInvitationScreen';
import VerificationCenter from './VerificationCenter';
import BankPreservationCenter from './BankPreservationCenter';
import {
  apiGet,
  apiPatch,
  apiPost,
  apiDelete,
  getMe,
  getToken,
  logout,
  type AuthUser,
} from './lib/api';
import './App.css';

const features = [
  {
    number: '01',
    title: 'Biological traceability',
    description:
      'Follow sample lifecycle events through a structured, auditable record.',
    icon: '↗',
  },
  {
    number: '02',
    title: 'Consent by design',
    description:
      'Keep donor permissions central to decisions about research access.',
    icon: '◇',
  },
  {
    number: '03',
    title: 'Governed research',
    description:
      'Support controlled access requests with explicit review workflows.',
    icon: '⇄',
  },
  {
    number: '04',
    title: 'Blockchain integrity',
    description:
      'Anchor supported events on-chain while keeping sensitive records off-chain.',
    icon: '⌘',
  },
];

const navigation = [
  'Overview',
  'Sample Inventory',
  'Donors',
  'Consent Management',
  'Access Requests',
  'Lifecycle Tracking',
  'Audit Trail',
];

const navIcons = ['◈', '▤', '♙', '◇', '⇄', '⌁', '◎'];

interface FamilyGrant {
  id: string;
  permissions: string[];
  status: string;
  grantedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

interface FamilyMember {
  id: string;
  fullName: string;
  relationship: string;
  userId: string | null;
  createdAt: string;
  accessGrants: FamilyGrant[];
  invitations?: FamilyInvitation[];
}

interface FamilyInvitation {
  id: string;
  email: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
}

interface ConsentImpact {
  sampleCode: string;
  pendingRequests: number;
  activeApprovals: number;
  researchAllowed: boolean;
}

interface ResearchMatch {
  id: string;
  sampleCode: string;
  sampleType: string;
  currentStatus: string;
}

interface ResearchMatchAlert {
  id: string;
  sampleType: string | null;
  status: string | null;
  createdAt: string;
  matches: ResearchMatch[];
}

interface FamilyMemberSelf {
  familyMember: { id: string; fullName: string; relationship: string };
  access: { permissions: string[]; grants: Array<{ grantedAt: string; expiresAt: string | null }> };
  donor?: { donorCode: string };
}

interface FamilySampleStatus {
  sampleCode: string;
  currentStatus: string;
}

interface SampleRecord {
  id?: string;
  sampleCode?: string;
  sampleType?: string;
  currentStatus?: string;
  storageLocation?: string;
  donorId?: string;
  donor?: { donorCode?: string };
  consents?: ConsentRecord[];
  lifecycleEvents?: LifecycleEventRecord[];
}

interface ConsentRecord {
  id: string;
  donorId?: string;
  sampleId: string;
  researchAllowed: boolean;
  clinicalUseAllowed: boolean;
  commercialUseAllowed: boolean;
  dataSharingAllowed: boolean;
  status: string;
  version: number;
  createdAt: string;
  blockchainSyncStatus: string;
  blockchainTxHash?: string | null;
  blockchainRevocationTxHash?: string | null;
}

interface DonorRecord {
  id: string;
  donorCode: string;
  userId?: string;
  user?: { email?: string; createdAt?: string };
  samples?: SampleRecord[];
  consents?: ConsentRecord[];
}

interface LifecycleEventRecord {
  id: string;
  sampleId: string;
  fromStatus: string;
  toStatus: string;
  performedBy: string;
  timestamp: string;
  reason?: string | null;
  blockchainTxHash?: string | null;
}

interface AuditRecord {
  id: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  timestamp: string;
  ipAddress?: string | null;
  metadata?: unknown;
  blockchainTxHash?: string | null;
}

interface AccessRequestRecord {
  id?: string;
  status?: string;
  purpose?: string;
  sample?: {
    sampleCode?: string;
    sampleType?: string;
  };
  researcher?: {
    user?: {
      email?: string;
    };
    organization?: {
      name?: string;
    };
  };
  decisionReason?: string | null;
  reviewedAt?: string | null;
  accessGrant?: {
    expiresAt: string;
    revokedAt: string | null;
  } | null;
}

function App() {
  const invitationToken = new URLSearchParams(window.location.search).get('familyInvite') ?? '';
  const [view, setView] = useState<'home' | 'auth' | 'workspace'>('home');
  const [activePage, setActivePage] = useState('Overview');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [samples, setSamples] = useState<SampleRecord[]>([]);
  const [donors, setDonors] = useState<DonorRecord[]>([]);
  const [donorProfile, setDonorProfile] = useState<DonorRecord | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditRecord[]>([]);
  const [lifecycleHistory, setLifecycleHistory] = useState<LifecycleEventRecord[]>([]);
  const [selectedLifecycleSample, setSelectedLifecycleSample] = useState('');
  const [lifecycleLoading, setLifecycleLoading] = useState(false);
  const [viewError, setViewError] = useState('');
  const [consentBusyId, setConsentBusyId] = useState<string | null>(null);
  const [consentNotice, setConsentNotice] = useState('');
  const [accessRequests, setAccessRequests] = useState<AccessRequestRecord[]>([]);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [reviewReasons, setReviewReasons] = useState<Record<string, string>>({});
  const [reviewingRequestId, setReviewingRequestId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState('');
  const [reviewNotice, setReviewNotice] = useState('');
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [familyName, setFamilyName] = useState('');
  const [familyRelationship, setFamilyRelationship] = useState('');
  const [familyEmail, setFamilyEmail] = useState('');
  const [familyBusy, setFamilyBusy] = useState(false);
  const [familyError, setFamilyError] = useState('');
  const [familyNotice, setFamilyNotice] = useState('');
  const [familyInviteLink, setFamilyInviteLink] = useState('');
  const [pendingConsentEdit, setPendingConsentEdit] = useState<{
    consent: ConsentRecord;
    field: 'researchAllowed' | 'clinicalUseAllowed' | 'commercialUseAllowed' | 'dataSharingAllowed';
    value: boolean;
  } | null>(null);
  const [pendingConsentImpact, setPendingConsentImpact] = useState<ConsentImpact | null>(null);
  const [consentImpactLoading, setConsentImpactLoading] = useState(false);
  const [researchAlerts, setResearchAlerts] = useState<ResearchMatchAlert[]>([]);
  const [researchAlertType, setResearchAlertType] = useState('');
  const [researchAlertStatus, setResearchAlertStatus] = useState('');
  const [researchAlertError, setResearchAlertError] = useState('');
  const [researchAlertBusy, setResearchAlertBusy] = useState(false);
  const [familySelf, setFamilySelf] = useState<FamilyMemberSelf | null>(null);
  const [familySampleStatuses, setFamilySampleStatuses] = useState<FamilySampleStatus[]>([]);
  const [familySelfError, setFamilySelfError] = useState('');

  // Restore an existing authenticated session on page refresh.
  useEffect(() => {
    let active = true;

    async function restoreSession() {
      if (!getToken()) {
        if (active) setAuthChecking(false);
        return;
      }

      try {
        const currentUser = await getMe();

        if (active) {
          setUser(currentUser);
          if (currentUser.role === 'FAMILY_MEMBER') setActivePage('My Family Access');
          setView('workspace');
        }
      } catch {
        logout();

        if (active) {
          setUser(null);
          setView('home');
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    }

    void restoreSession();

    return () => {
      active = false;
    };
  }, []);

  // Load live sample and access-request data using the existing API.
  useEffect(() => {
    if (view !== 'workspace' || !user) return;
    const currentUser = user;

    let active = true;

    async function loadDashboard() {
      setDashboardLoading(true);
      setDashboardError('');

      try {
        const samplePromise = currentUser.role === 'FAMILY_MEMBER'
          ? Promise.resolve([] as SampleRecord[])
          : apiGet<SampleRecord[]>('/samples');

        const accessPromise =
          user?.role === 'DONOR' || user?.role === 'FAMILY_MEMBER'
            ? Promise.resolve(null)
            : apiGet<AccessRequestRecord[]>('/access-requests');

        const donorPromise = currentUser.role === 'ADMIN'
          ? apiGet<DonorRecord[]>('/donors')
          : currentUser.role === 'DONOR'
            ? apiGet<DonorRecord>('/donors/me')
            : Promise.resolve(null);
        const auditPromise = currentUser.role === 'ADMIN'
          ? apiGet<AuditRecord[]>('/audit')
          : Promise.resolve(null);

        const [sampleResult, accessResult, donorResult, auditResult] = await Promise.all([
          samplePromise,
          accessPromise,
          donorPromise,
          auditPromise,
        ]);

        if (!active) return;

        if (!Array.isArray(sampleResult)) {
          throw new Error('The sample API returned an unexpected response.');
        }

        setSamples(
          currentUser.role === 'DONOR' && donorResult && !Array.isArray(donorResult)
            ? (donorResult.samples ?? [])
            : sampleResult,
        );

        if (Array.isArray(donorResult)) {
          setDonors(donorResult);
          setDonorProfile(null);
        } else if (donorResult) {
          setDonorProfile(donorResult);
          setDonors([]);
        } else {
          setDonors([]);
          setDonorProfile(null);
        }
        setAuditLogs(Array.isArray(auditResult) ? auditResult : []);

        if (accessResult === null) {
          setAccessRequests([]);
        } else if (Array.isArray(accessResult)) {
          setAccessRequests(accessResult);
        } else {
          throw new Error(
            'The access-request API returned an unexpected response.',
          );
        }
      } catch (error) {
        if (active) {
          setDashboardError(
            error instanceof Error
              ? error.message
              : 'Unable to load dashboard data.',
          );
        }
      } finally {
        if (active) setDashboardLoading(false);
      }
    }

    void loadDashboard();

    return () => {
      active = false;
    };
  }, [view, user, refreshKey]);

  useEffect(() => {
    if (view !== 'workspace' || user?.role !== 'FAMILY_MEMBER') return;
    let active = true;
    setFamilySelfError('');
    Promise.all([
      apiGet<FamilyMemberSelf>('/family-member/me'),
      apiGet<{ samples: FamilySampleStatus[] }>('/family-member/samples').catch((error: unknown) => {
        if (error instanceof Error && error.message.toLowerCase().includes('permission')) return { samples: [] };
        throw error;
      }),
    ]).then(([profile, result]) => {
      if (active) { setFamilySelf(profile); setFamilySampleStatuses(result.samples ?? []); }
    }).catch((error: unknown) => {
      if (active) setFamilySelfError(error instanceof Error ? error.message : 'Unable to load your family access.');
    });
    return () => { active = false; };
  }, [view, user, refreshKey]);

  useEffect(() => {
    if (view !== 'workspace' || user?.role !== 'DONOR' || activePage !== 'Family Access Inbox') return;
    let active = true;
    setFamilyError('');
    apiGet<FamilyMember[]>('/family')
      .then((members) => { if (active) setFamilyMembers(Array.isArray(members) ? members : []); })
      .catch((error) => { if (active) setFamilyError(error instanceof Error ? error.message : 'Unable to load family access.'); });
    return () => { active = false; };
  }, [view, user, activePage, refreshKey]);

  useEffect(() => {
    if (view !== 'workspace' || user?.role !== 'RESEARCHER' || activePage !== 'Research Match Alerts') return;
    let active = true;
    setResearchAlertError('');
    apiGet<ResearchMatchAlert[]>('/research-match-alerts')
      .then((alerts) => { if (active) setResearchAlerts(Array.isArray(alerts) ? alerts : []); })
      .catch((error) => { if (active) setResearchAlertError(error instanceof Error ? error.message : 'Unable to load research alerts.'); });
    return () => { active = false; };
  }, [view, user, activePage, refreshKey]);

  const saveResearchAlert = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setResearchAlertBusy(true); setResearchAlertError('');
    try {
      await apiPost('/research-match-alerts', {
        sampleType: researchAlertType || null,
        status: researchAlertStatus || null,
      });
      setResearchAlertType(''); setResearchAlertStatus('');
      setRefreshKey((current) => current + 1);
    } catch (error) { setResearchAlertError(error instanceof Error ? error.message : 'Unable to save this research alert.'); }
    finally { setResearchAlertBusy(false); }
  };

  const deleteResearchAlert = async (alertId: string) => {
    setResearchAlertBusy(true); setResearchAlertError('');
    try {
      await apiDelete(`/research-match-alerts/${alertId}`);
      setResearchAlerts((current) => current.filter((alert) => alert.id !== alertId));
    } catch (error) { setResearchAlertError(error instanceof Error ? error.message : 'Unable to remove this research alert.'); }
    finally { setResearchAlertBusy(false); }
  };

  const previewConsentChange = async (
    consent: ConsentRecord,
    field: 'researchAllowed' | 'clinicalUseAllowed' | 'commercialUseAllowed' | 'dataSharingAllowed',
    value: boolean,
  ) => {
    setPendingConsentEdit({ consent, field, value });
    setPendingConsentImpact(null);
    setConsentImpactLoading(true);
    try {
      const impact = await apiGet<ConsentImpact>(`/consents/${consent.id}/impact`);
      setPendingConsentImpact(impact);
    } catch (error) {
      setViewError(error instanceof Error ? error.message : 'Unable to preview this consent change.');
    } finally { setConsentImpactLoading(false); }
  };

  const revokeFamilyInvitation = async (invitationId: string) => {
    setFamilyBusy(true); setFamilyError(''); setFamilyNotice('');
    try {
      await apiPatch(`/family/invitations/${invitationId}/revoke`);
      setFamilyNotice('Invitation revoked.');
      setRefreshKey((current) => current + 1);
    } catch (error) { setFamilyError(error instanceof Error ? error.message : 'Unable to revoke invitation.'); }
    finally { setFamilyBusy(false); }
  };

  const createFamilyMember = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFamilyBusy(true); setFamilyError(''); setFamilyNotice('');
    try {
      await apiPost('/family', { fullName: familyName, relationship: familyRelationship });
      setFamilyName(''); setFamilyRelationship(''); setFamilyNotice('Family member added.');
      setRefreshKey((current) => current + 1);
    } catch (error) { setFamilyError(error instanceof Error ? error.message : 'Unable to add family member.'); }
    finally { setFamilyBusy(false); }
  };

  const grantFamilyPermissions = async (memberId: string) => {
    setFamilyBusy(true); setFamilyError(''); setFamilyNotice('');
    try {
      await apiPost(`/family/${memberId}/access-grants`, { permissions: ['VIEW_PROFILE', 'VIEW_SAMPLE_STATUS'] });
      setFamilyNotice('Profile and sample status access granted.');
      setRefreshKey((current) => current + 1);
    } catch (error) { setFamilyError(error instanceof Error ? error.message : 'Unable to grant family access.'); }
    finally { setFamilyBusy(false); }
  };

  const inviteFamilyMember = async (memberId: string) => {
    setFamilyBusy(true); setFamilyError(''); setFamilyNotice('');
    setFamilyInviteLink('');
    try {
      const result = await apiPost<{ invitation: { email: string; expiresAt: string }; invitationToken?: string; emailSent?: boolean }>(`/family/${memberId}/invitations`, { email: familyEmail });
      setFamilyEmail('');
      if (result.emailSent) {
        setFamilyNotice(`Invitation email sent to ${result.invitation.email}. Ask them to check their inbox and spam folder.`);
      } else if (result.invitationToken) {
        setFamilyInviteLink(`${window.location.origin}/?familyInvite=${result.invitationToken}`);
        setFamilyNotice(`Invitation created for ${result.invitation.email}. No email was sent; share the link below manually.`);
      } else {
        setFamilyNotice(`Invitation created for ${result.invitation.email}, but SendGrid did not confirm delivery. Check backend configuration and logs.`);
      }
      setRefreshKey((current) => current + 1);
    } catch (error) { setFamilyError(error instanceof Error ? error.message : 'Unable to create invitation.'); }
    finally { setFamilyBusy(false); }
  };

  const revokeFamilyGrant = async (grantId: string) => {
    setFamilyBusy(true); setFamilyError(''); setFamilyNotice('');
    try {
      await apiPatch(`/family/access-grants/${grantId}/revoke`);
      setFamilyNotice('Family access revoked.');
      setRefreshKey((current) => current + 1);
    } catch (error) { setFamilyError(error instanceof Error ? error.message : 'Unable to revoke access.'); }
    finally { setFamilyBusy(false); }
  };

  useEffect(() => {
    if (view !== 'workspace' || activePage !== 'Lifecycle Tracking' || !selectedLifecycleSample) return;
    let active = true;
    apiGet<LifecycleEventRecord[]>(`/lifecycle/${selectedLifecycleSample}`)
      .then((events) => {
        if (active) setLifecycleHistory(Array.isArray(events) ? events : []);
      })
      .catch((error) => {
        if (active) setViewError(error instanceof Error ? error.message : 'Unable to load lifecycle history.');
      })
      .finally(() => { if (active) setLifecycleLoading(false); });
    return () => { active = false; };
  }, [view, activePage, selectedLifecycleSample, refreshKey]);

  const handleConsentUpdate = async (
    consent: ConsentRecord,
    field: 'researchAllowed' | 'clinicalUseAllowed' | 'commercialUseAllowed' | 'dataSharingAllowed',
    value: boolean,
  ) => {
    if (user?.role !== 'DONOR' || consent.status !== 'ACTIVE') return;
    setConsentBusyId(consent.id);
    setViewError('');
    setConsentNotice('');
    try {
      const result = await apiPatch<{ message?: string; reconciliationRequired?: boolean }>(`/consents/${consent.id}`, {
        researchAllowed: field === 'researchAllowed' ? value : consent.researchAllowed,
        clinicalUseAllowed: field === 'clinicalUseAllowed' ? value : consent.clinicalUseAllowed,
        commercialUseAllowed: field === 'commercialUseAllowed' ? value : consent.commercialUseAllowed,
        dataSharingAllowed: field === 'dataSharingAllowed' ? value : consent.dataSharingAllowed,
      });
      setConsentNotice(result.message ?? (result.reconciliationRequired
        ? 'Consent update requires administrator reconciliation.'
        : 'Consent updated successfully.'));
      setPendingConsentEdit(null);
      setPendingConsentImpact(null);
      setRefreshKey((current) => current + 1);
    } catch (error) {
      setViewError(error instanceof Error ? error.message : 'Unable to update consent.');
    } finally {
      setConsentBusyId(null);
    }
  };

  const handleReview = async (
    request: AccessRequestRecord,
    decision: 'approve' | 'reject',
  ) => {
    if (!request.id || !['ADMIN', 'BANK'].includes(user?.role ?? '') || request.status !== 'PENDING') {
      return;
    }

    const actionLabel = decision === 'approve' ? 'approve' : 'reject';
    const confirmed = window.confirm(
      `Are you sure you want to ${actionLabel} this access request?`,
    );

    if (!confirmed) return;

    setReviewingRequestId(request.id);
    setReviewError('');
    setReviewNotice('');

    try {
      const decisionReason = (reviewReasons[request.id] ?? '').trim();

      const result = await apiPatch<{
        message?: string;
        accessRequest?: AccessRequestRecord;
      }>(`/access-requests/${request.id}/${decision}`, { decisionReason });

      setReviewNotice(
        result.message ??
          `Access request ${decision === 'approve' ? 'approved' : 'rejected'} successfully.`,
      );
      setReviewReasons((current) => {
        const next = { ...current };
        delete next[request.id!];
        return next;
      });
      setRefreshKey((current) => current + 1);
    } catch (error) {
      setReviewError(
        error instanceof Error
          ? error.message
          : 'Unable to review this access request.',
      );
    } finally {
      setReviewingRequestId(null);
    }
  };

  const enterWorkspace = () => {
    setView(user ? 'workspace' : 'auth');
  };

  const handleAuthenticated = (authenticatedUser: AuthUser) => {
    setUser(authenticatedUser);
    setActivePage(authenticatedUser.role === 'FAMILY_MEMBER' ? 'My Family Access' : 'Overview');
    setDashboardError('');
    setView('workspace');
  };

  const handleLogout = () => {
    logout();
    setUser(null);
    setSamples([]);
    setDonors([]);
    setDonorProfile(null);
    setAuditLogs([]);
    setLifecycleHistory([]);
    setSelectedLifecycleSample('');
    setAccessRequests([]);
    setActivePage('Overview');
    setDashboardError('');
    setReviewError('');
    setReviewNotice('');
    setView('home');
  };

  const pendingAccessCount = accessRequests.filter(
    (request) => request.status === 'PENDING',
  ).length;
  const consentRecords = user?.role === 'DONOR'
    ? (donorProfile?.consents ?? [])
    : samples.flatMap((sample) => sample.consents ?? []);
  const activeConsentCount = consentRecords.filter((consent) => consent.status === 'ACTIVE').length;
  // Navigation is an explicit capability boundary: each account sees only
  // the workflows relevant to its role. API authorization remains authoritative.
  const workspaceNavigation = user?.role === 'FAMILY_MEMBER'
    ? ['My Family Access']
    : user?.role === 'DONOR'
      ? ['Overview', 'Sample Inventory', 'Consent Management', 'Lifecycle Tracking', 'Consent Timeline', 'Family Access Inbox', 'Applicant Verification', 'Preservation Requests']
      : user?.role === 'RESEARCHER'
        ? ['Overview', 'Sample Inventory', 'Access Requests', 'Research Match Alerts', 'Applicant Verification']
         : user?.role === 'BANK'
          ? ['Overview', 'Preservation Requests', 'Access Requests', 'Sample Inventory']
          : user?.role === 'ADMIN'
          ? [...navigation, 'Applicant Verification', 'Bank Applications']
          : user?.role === 'MEDICAL_VERIFIER'
            ? ['Overview', 'Applicant Verification']
            : [...navigation, 'Applicant Verification'];

  if (invitationToken) {
    return <FamilyInvitationScreen token={invitationToken} onBack={() => {
      const url = new URL(window.location.href);
      url.searchParams.delete('familyInvite');
      window.history.replaceState({}, '', url);
      setView('auth');
    }} />;
  }

  if (authChecking) {
    return (
      <div className="auth-loading">
        <span className="brand-symbol">S</span>
        <p>Preparing your STEMORA workspace…</p>
      </div>
    );
  }

  if (view === 'auth') {
    return (
      <AuthScreen
        onAuthenticated={handleAuthenticated}
        onBack={() => setView('home')}
      />
    );
  }

  if (view === 'workspace') {
    return (
      <div className="workspace-shell">
        <aside className="workspace-sidebar">
          <button
            className="brand brand-button"
            onClick={() => setView('home')}
            type="button"
          >
            <span className="brand-symbol">S</span>
            <span>
              <strong>STEMORA</strong>
              <small>STEM CELL BANK</small>
            </span>
          </button>

          <div className="sidebar-label">WORKSPACE</div>

          {workspaceNavigation.map((item, index) => (
            <button
              key={item}
              type="button"
              className={`workspace-nav ${
                activePage === item ? 'selected' : ''
              }`}
              onClick={() => setActivePage(item)}
            >
              <span>{({ 'Overview': '◈', 'Sample Inventory': '▤', 'Donors': '♙', 'Consent Management': '◇', 'Access Requests': '⇄', 'Lifecycle Tracking': '⌁', 'Audit Trail': '◎', 'Consent Timeline': '◷', 'Family Access Inbox': '♧', 'Research Match Alerts': '⌕', 'Applicant Verification': '✓', 'My Family Access': '♧' } as Record<string, string>)[item] ?? '•'}</span>
              {item}
            </button>
          ))}

          <div className="sidebar-bottom">
            <span className="online-dot" />
            <span className="sidebar-user">
              <strong>{user?.role ?? 'USER'}</strong>
              <small>{user?.email ?? 'Signed-in user'}</small>
              <button
                className="text-link"
                onClick={handleLogout}
                type="button"
              >
                Sign out
              </button>
            </span>
          </div>
        </aside>

        <main className="workspace-main">
          <header className="workspace-topbar">
            <span>
              Workspace <i>/</i> {activePage}
            </span>
            <button
              className="text-link"
              onClick={() => setView('home')}
              type="button"
            >
              ← Back to website
            </button>
          </header>

          <section className={`workspace-content workspace-page-${activePage.toLowerCase().replace(/\s+/g, '-')}`}>
            <div className="section-kicker">
              STEM CELL BANK MANAGEMENT
            </div>

            <h1>
              {activePage === 'Overview'
                ? 'Your research, in perspective.'
                : activePage}
            </h1>

            <p className="workspace-intro">
              A centralized view of biological samples, donor consent and
              research access.
            </p>

            {dashboardError && (
              <div className="workspace-error" role="alert">
                <p>{dashboardError}</p>
                <button
                  className="text-link"
                  onClick={() => setRefreshKey((current) => current + 1)}
                  type="button"
                >
                  Retry loading
                </button>
              </div>
            )}

            {activePage === 'Applicant Verification' ? (
              <VerificationCenter role={user?.role ?? ''} />
            ) : activePage === 'Bank Applications' || activePage === 'Preservation Requests' ? (
              <BankPreservationCenter role={user?.role ?? ''} />
            ) : activePage === 'Bank Applications' || activePage === 'Preservation Requests' ? (
              <BankPreservationCenter role={user?.role ?? ''} />
            ) : activePage === 'Overview' ? (
              <>
                <div className="workspace-metrics">
                  {[
                    [
                      'SAMPLES',
                      dashboardLoading && samples.length === 0
                        ? '…'
                        : dashboardError && samples.length === 0
                          ? '—'
                          : String(samples.length),
                      'Registered inventory',
                    ],
                    [
                      'CONSENT',
                      dashboardLoading && consentRecords.length === 0 ? '…' : String(activeConsentCount),
                      'Active consent records',
                    ],
                    [
                      'PENDING ACCESS',
                      dashboardLoading && accessRequests.length === 0
                        ? '…'
                        : user?.role === 'DONOR'
                          ? 'N/A'
                          : String(pendingAccessCount),
                      user?.role === 'RESEARCHER'
                        ? 'Your access requests'
                        : 'Requests awaiting review',
                    ],
                    [
                      'ACCOUNT',
                      user?.role ?? '—',
                      'Authenticated account',
                    ],
                  ].map(([label, value, caption]) => (
                    <article className="workspace-metric" key={label}>
                      <span>{label}</span>
                      <strong>{value}</strong>
                      <small>{caption}</small>
                    </article>
                  ))}
                </div>

                <div className="workspace-panels">
                  <article className="workspace-panel">
                    <span className="section-kicker">
                      BIOLOGICAL ASSETS
                    </span>
                    <h2>Sample inventory</h2>
                    <p>
                      View registered samples and their current lifecycle
                      status from the STEMORA database.
                    </p>
                    <button
                      className="dark-button"
                      onClick={() => setActivePage('Sample Inventory')}
                      type="button"
                    >
                      Explore inventory →
                    </button>
                  </article>

                  <article className="workspace-panel">
                    <span className="section-kicker">
                      TRUST & GOVERNANCE
                    </span>
                    <h2>Research with accountability.</h2>
                    <p>
                      Review access requests and their current approval
                      status.
                    </p>
                    <button
                      className="dark-button"
                      onClick={() => setActivePage('Access Requests')}
                      type="button"
                    >
                      Explore access →
                    </button>
                  </article>
                </div>

                <p className="preview-disclaimer">
                  Sample, consent and access counts come from the authenticated API.
                </p>
              </>
            ) : activePage === 'Sample Inventory' ? (
              <section className="workspace-panel section-view">
                <span className="section-kicker">BIOLOGICAL ASSETS</span>
                <h2>Registered samples</h2>

                {dashboardLoading ? (
                  <p>Loading sample inventory…</p>
                ) : samples.length === 0 ? (
                  <p>
                    No samples are available to display, or the API returned
                    an empty inventory.
                  </p>
                ) : (
                  <div className="data-table-wrap">
                    <table className="workspace-data-table">
                      <thead>
                        <tr>
                          <th>Sample code</th>
                          <th>Sample type</th>
                          <th>Status</th>
                          <th>Storage location</th>
                        </tr>
                      </thead>
                      <tbody>
                        {samples.map((sample, index) => (
                          <tr key={sample.id ?? sample.sampleCode ?? index}>
                            <td>{sample.sampleCode ?? '—'}</td>
                            <td>{sample.sampleType ?? '—'}</td>
                            <td>{sample.currentStatus ?? '—'}</td>
                            <td>{sample.storageLocation ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <button
                  className="dark-button"
                  onClick={() => setActivePage('Overview')}
                  type="button"
                >
                  ← Return to overview
                </button>
              </section>
            ) : activePage === 'Donors' ? (
              <section className="workspace-panel section-view">
                <span className="section-kicker">DONOR DIRECTORY</span>
                <h2>{user?.role === 'DONOR' ? 'Your donor profile' : 'Registered donors'}</h2>
                {user?.role === 'ADMIN' ? (
                  dashboardLoading ? <p>Loading donor records…</p> : donors.length === 0 ? <p>No donor records are available.</p> : (
                    <div className="data-table-wrap"><table className="workspace-data-table">
                      <thead><tr><th>Donor code</th><th>Account</th><th>Samples</th><th>Registered</th></tr></thead>
                      <tbody>{donors.map((donor) => <tr key={donor.id}>
                        <td>{donor.donorCode}</td><td>{donor.user?.email ?? '—'}</td>
                        <td>{donor.samples?.length ?? 0}</td>
                        <td>{donor.user?.createdAt ? new Date(donor.user.createdAt).toLocaleDateString() : '—'}</td>
                      </tr>)}</tbody>
                    </table></div>
                  )
                ) : user?.role === 'DONOR' ? (
                  dashboardLoading ? <p>Loading your donor profile…</p> : donorProfile ? (
                    <div className="workspace-metrics">
                      <article className="workspace-metric"><span>DONOR CODE</span><strong>{donorProfile.donorCode}</strong><small>Your pseudonymous bank reference</small></article>
                      <article className="workspace-metric"><span>REGISTERED SAMPLES</span><strong>{donorProfile.samples?.length ?? 0}</strong><small>Samples associated with your profile</small></article>
                      <article className="workspace-metric"><span>CONSENT VERSIONS</span><strong>{donorProfile.consents?.length ?? 0}</strong><small>Your consent history</small></article>
                    </div>
                  ) : <p>Your donor profile could not be found.</p>
                ) : <p>The donor directory is available to donor and administrator accounts.</p>}
              </section>
            ) : activePage === 'My Family Access' && user?.role === 'FAMILY_MEMBER' ? (
              <section className="workspace-panel section-view">
                <span className="section-kicker">YOUR VERIFIED FAMILY ACCOUNT</span>
                <h2>My family access</h2>
                {familySelfError && <div className="workspace-error" role="alert">{familySelfError}</div>}
                {!familySelf ? <p>Loading your profile and permissions…</p> : <>
                  <div className="family-member-card"><div className="family-member-heading"><div><strong>{familySelf.familyMember.fullName}</strong><small>{familySelf.familyMember.relationship}</small></div><span className={`request-status ${familySelf.access.permissions.length ? 'status-active' : 'status-pending'}`}>{familySelf.access.permissions.length ? 'ACCESS GRANTED' : 'AWAITING DONOR ACCESS'}</span></div>
                    {familySelf.donor && <p>Donor reference: {familySelf.donor.donorCode}</p>}
                    <p>Permissions: {familySelf.access.permissions.length ? familySelf.access.permissions.map((permission) => permission === 'VIEW_PROFILE' ? 'Donor profile' : permission === 'VIEW_SAMPLE_STATUS' ? 'Sample status' : permission).join(', ') : 'None yet'}</p>
                    {familySelf.access.grants[0]?.expiresAt && <p>Current access expires {new Date(familySelf.access.grants[0].expiresAt).toLocaleDateString()}.</p>}
                  </div>
                  {familySelf.access.permissions.includes('VIEW_SAMPLE_STATUS') ? <>{familySampleStatuses.length ? <div className="match-sample-list">{familySampleStatuses.map((sample) => <div className="match-sample-row" key={sample.sampleCode}><strong>{sample.sampleCode}</strong><span>{sample.currentStatus.replaceAll('_', ' ')}</span></div>)}</div> : <p>No sample statuses are available yet.</p>}</> : <p className="family-waiting">Your donor has not granted sample status access. Your permissions update here after they do.</p>}
                </>}
              </section>
            ) : activePage === 'Family Access Inbox' && user?.role === 'DONOR' ? (
              <section className="workspace-panel section-view">
                <span className="section-kicker">VERIFICATION & PERMISSIONS</span>
                <h2>Family access inbox</h2>
                <p>Verify family accounts through an invitation before granting access. Review active permissions and invitations here.</p>
                {familyError && <div className="workspace-error" role="alert">{familyError}</div>}
                {familyNotice && <div className="review-success family-notice" role="status"><span>{familyNotice}</span>{familyInviteLink && <><code>{familyInviteLink}</code><button className="text-link" type="button" onClick={() => void navigator.clipboard.writeText(familyInviteLink).then(() => setFamilyNotice('Verification link copied. No email was sent; share it manually.')).catch(() => setFamilyNotice('Copy failed. Select the verification link above and copy it manually.'))}>Copy verification link</button></>}</div>}
                <form className="family-add-form" onSubmit={(event) => void createFamilyMember(event)}>
                  <label>Full name<input value={familyName} onChange={(event) => setFamilyName(event.target.value)} maxLength={120} required /></label>
                  <label>Relationship<input value={familyRelationship} onChange={(event) => setFamilyRelationship(event.target.value)} maxLength={60} placeholder="For example, parent" required /></label>
                  <button className="dark-button" disabled={familyBusy}>Add family member</button>
                </form>
                {familyMembers.length === 0 ? <p>No family profiles yet.</p> : <div className="family-member-list">
                  {familyMembers.map((member) => {
                    const activeGrant = member.accessGrants.find((grant) => grant.status === 'ACTIVE' && !grant.revokedAt && (!grant.expiresAt || new Date(grant.expiresAt).getTime() > Date.now()));
                    const pendingInvitation = member.invitations?.find((invitation) => !invitation.acceptedAt && !invitation.revokedAt && new Date(invitation.expiresAt).getTime() > Date.now());
                    const expiringSoon = activeGrant?.expiresAt && new Date(activeGrant.expiresAt).getTime() - Date.now() < 30 * 24 * 60 * 60 * 1000;
                    return <article className="family-member-card" key={member.id}>
                      <div className="family-member-heading"><div><strong>{member.fullName}</strong><small>{member.relationship} · {member.userId ? 'Verified account linked' : pendingInvitation ? 'Verification invitation pending' : 'Not verified yet'}</small></div><span className={`request-status ${activeGrant ? 'status-active' : 'status-pending'}`}>{activeGrant ? 'ACCESS ACTIVE' : member.userId ? 'VERIFIED · ACCESS OFF' : 'VERIFY FIRST'}</span></div>
                      {activeGrant ? <><p>Allowed: {activeGrant.permissions.map((permission) => permission === 'VIEW_PROFILE' ? 'Profile' : permission === 'VIEW_SAMPLE_STATUS' ? 'Sample status' : permission).join(', ')}</p>{expiringSoon && <div className="expiry-alert" role="status">Access expires {new Date(activeGrant.expiresAt!).toLocaleDateString()}. Review or renew it before then.</div>}<button className="review-reject-button" type="button" disabled={familyBusy} onClick={() => void revokeFamilyGrant(activeGrant.id)}>Revoke access</button></> : member.userId ? <button className="dark-button" type="button" disabled={familyBusy} onClick={() => void grantFamilyPermissions(member.id)}>Grant profile and sample access</button> : <p className="family-waiting">They can receive access after accepting their verification invitation.</p>}
                      {pendingInvitation && <div className="family-invitation-row"><span>Invitation to {pendingInvitation.email} · expires {new Date(pendingInvitation.expiresAt).toLocaleDateString()}</span><button className="text-link" type="button" disabled={familyBusy} onClick={() => void revokeFamilyInvitation(pendingInvitation.id)}>Revoke invitation</button></div>}
                      {!member.userId && <form className="family-invite-form" onSubmit={(event) => { event.preventDefault(); void inviteFamilyMember(member.id); }}><label>Invitation email<input type="email" value={familyEmail} onChange={(event) => setFamilyEmail(event.target.value)} required /></label><button className="dark-button" disabled={familyBusy}>Create verification link</button><small>Email delivery is not configured. You can share the link manually.</small></form>}
                    </article>;
                  })}
                </div>}
              </section>
            ) : activePage === 'Consent Management' ? (
              <section className="workspace-panel section-view">
                <span className="section-kicker">PERMISSIONS & GOVERNANCE</span>
                <h2>Consent records</h2>
                {viewError && <div className="workspace-error" role="alert">{viewError}</div>}
                {consentNotice && <div className="review-success" role="status">{consentNotice}</div>}
                {user?.role === 'DONOR' || user?.role === 'ADMIN' ? (() => {
                  const consentRows = user?.role === 'DONOR'
                    ? (donorProfile?.consents ?? []).map((consent) => ({
                        consent,
                        sample: donorProfile?.samples?.find((item) => item.id === consent.sampleId),
                      }))
                    : samples.flatMap((sample) => (sample.consents ?? []).map((consent) => ({ sample, consent })));
                  if (dashboardLoading) return <p>Loading consent records…</p>;
                  if (consentRows.length === 0) return <p>No consent records are available for the samples returned by the API.</p>;
                  return <div className="consent-record-list">{consentRows.map(({ sample, consent }) => (
                    <article className="consent-record" key={consent.id}>
                      <div className="consent-record-heading">
                        <div><strong>{sample?.sampleCode ?? 'Sample'}</strong><small>Version {consent.version} · {new Date(consent.createdAt).toLocaleDateString()}</small></div>
                        <span className={`request-status status-${consent.status.toLowerCase()}`}>{consent.status}</span>
                      </div>
                      <p className="consent-sync">Blockchain sync: {consent.blockchainSyncStatus}</p>
                      <div className="consent-permissions">
                        {([
                          ['researchAllowed', 'Research use'],
                          ['clinicalUseAllowed', 'Clinical use'],
                          ['commercialUseAllowed', 'Commercial use'],
                          ['dataSharingAllowed', 'Data sharing'],
                        ] as const).map(([field, label]) => (
                          <label key={field}>
                            <input type="checkbox" checked={consent[field]} disabled={user.role !== 'DONOR' || consent.status !== 'ACTIVE' || consentBusyId === consent.id}
                              onChange={(event) => void previewConsentChange(consent, field, event.target.checked)} />
                            <span>{label}</span>
                          </label>
                        ))}
                      </div>
                      {pendingConsentEdit?.consent.id === consent.id && <div className="impact-preview" role="region" aria-label="Consent impact preview">
                        <strong>Review the impact before saving</strong>
                        {consentImpactLoading ? <p>Checking current access requests…</p> : pendingConsentImpact ? <p>{pendingConsentImpact.sampleCode} has {pendingConsentImpact.pendingRequests} pending research request{pendingConsentImpact.pendingRequests === 1 ? '' : 's'} and {pendingConsentImpact.activeApprovals} active approval{pendingConsentImpact.activeApprovals === 1 ? '' : 's'}. {pendingConsentEdit.field === 'researchAllowed' && !pendingConsentEdit.value ? 'Turning off research use blocks new requests. Existing approvals should be reviewed by an administrator.' : 'This creates a new consent version and requires blockchain synchronization before it is treated as verified.'}</p> : <p>Impact details could not be loaded. You can retry by changing the selection again.</p>}
                        <div className="impact-actions"><button className="dark-button" type="button" disabled={consentImpactLoading || consentBusyId === consent.id || !pendingConsentImpact} onClick={() => void handleConsentUpdate(consent, pendingConsentEdit.field, pendingConsentEdit.value)}>{consentBusyId === consent.id ? 'Saving…' : 'Confirm consent change'}</button><button className="text-link" type="button" onClick={() => { setPendingConsentEdit(null); setPendingConsentImpact(null); }}>Cancel</button></div>
                      </div>}
                      {consent.blockchainTxHash && <small className="record-hash">Transaction: {consent.blockchainTxHash}</small>}
                    </article>
                  ))}</div>;
                })() : <p>Consent details are available to donor and administrator accounts.</p>}
                {user?.role === 'DONOR' && <p className="preview-disclaimer">Each confirmed change creates a new consent version. It is not considered verified until blockchain synchronization completes.</p>}
              </section>
            ) : activePage === 'Consent Timeline' && user?.role === 'DONOR' ? (
              <section className="workspace-panel section-view">
                <span className="section-kicker">CONSENT HISTORY</span>
                <h2>Your consent timeline</h2>
                {dashboardLoading ? <p>Loading consent history…</p> : (donorProfile?.consents ?? []).length === 0 ? <p>No consent versions have been recorded yet.</p> : <div className="event-timeline">
                  {[...(donorProfile?.consents ?? [])].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((consent) => {
                    const sample = donorProfile?.samples?.find((item) => item.id === consent.sampleId);
                    const allowed = [consent.researchAllowed && 'Research', consent.clinicalUseAllowed && 'Clinical', consent.commercialUseAllowed && 'Commercial', consent.dataSharingAllowed && 'Data sharing'].filter(Boolean);
                    return <article className="event-timeline-item" key={consent.id}>
                      <span className="event-timeline-dot" />
                      <div className="event-timeline-card"><div className="event-timeline-meta"><strong>{sample?.sampleCode ?? 'Sample'}</strong><span>Version {consent.version} · {new Date(consent.createdAt).toLocaleString()}</span></div><p>{allowed.length ? `Allowed: ${allowed.join(', ')}` : 'No optional uses allowed'}</p><div className="event-timeline-foot"><span className={`request-status status-${consent.status.toLowerCase()}`}>{consent.status}</span><span>Chain: {consent.blockchainSyncStatus}</span></div>{consent.blockchainTxHash && <small className="record-hash">Transaction: {consent.blockchainTxHash}</small>}</div>
                    </article>;
                  })}
                </div>}
              </section>
            ) : activePage === 'Research Match Alerts' && user?.role === 'RESEARCHER' ? (
              <section className="workspace-panel section-view">
                <span className="section-kicker">MATCHING SAMPLES WITH APPROVED CONSENT</span>
                <h2>Research match alerts</h2>
                <p>Save sample criteria and see currently available matches whose active donor consent permits research use.</p>
                {researchAlertError && <div className="workspace-error" role="alert">{researchAlertError}</div>}
                <form className="family-add-form research-alert-form" onSubmit={(event) => void saveResearchAlert(event)}>
                  <label>Sample type<select value={researchAlertType} onChange={(event) => setResearchAlertType(event.target.value)}><option value="">Any type</option><option value="CORD_BLOOD">Cord blood</option><option value="BONE_MARROW">Bone marrow</option><option value="PERIPHERAL_BLOOD">Peripheral blood</option><option value="ADIPOSE_TISSUE">Adipose tissue</option><option value="OTHER">Other</option></select></label>
                  <label>Sample status<select value={researchAlertStatus} onChange={(event) => setResearchAlertStatus(event.target.value)}><option value="">Any status</option><option value="COLLECTED">Collected</option><option value="PROCESSING">Processing</option><option value="TESTING">Testing</option><option value="STORED">Stored</option><option value="TRANSFERRED">Transferred</option><option value="RELEASED">Released</option></select></label>
                  <button className="dark-button" disabled={researchAlertBusy || (!researchAlertType && !researchAlertStatus)}>{researchAlertBusy ? 'Saving…' : 'Save alert'}</button>
                </form>
                {researchAlerts.length === 0 ? <p>No saved alerts yet. Choose a sample type or status to start matching.</p> : <div className="family-member-list">{researchAlerts.map((alert) => <article className="family-member-card match-alert-card" key={alert.id}><div className="family-member-heading"><div><strong>{[alert.sampleType?.replaceAll('_', ' '), alert.status].filter(Boolean).join(' · ') || 'All research eligible samples'}</strong><small>{alert.matches.length} current match{alert.matches.length === 1 ? '' : 'es'} · saved {new Date(alert.createdAt).toLocaleDateString()}</small></div><button className="review-reject-button" type="button" disabled={researchAlertBusy} onClick={() => void deleteResearchAlert(alert.id)}>Remove alert</button></div>{alert.matches.length ? <div className="match-sample-list">{alert.matches.map((sample) => <div className="match-sample-row" key={sample.id}><strong>{sample.sampleCode}</strong><span>{sample.sampleType.replaceAll('_', ' ')} · {sample.currentStatus}</span><button className="text-link" type="button" onClick={() => setActivePage('Sample Inventory')}>View inventory</button></div>)}</div> : <p className="family-waiting">No samples currently match. The saved alert will update when eligible samples appear.</p>}</article>)}</div>}
              </section>
            ) : activePage === 'Lifecycle Tracking' ? (
              <section className="workspace-panel section-view">
                <span className="section-kicker">SAMPLE TRACEABILITY</span>
                <h2>Sample journey</h2>
                {viewError && <div className="workspace-error" role="alert">{viewError}</div>}
                {(user?.role === 'DONOR' ? (donorProfile?.samples ?? []) : samples).length === 0 ? <p>No samples are available to trace.</p> : <>
                  <label className="sample-select-label" htmlFor="lifecycle-sample">Select a sample</label>
                  <select id="lifecycle-sample" className="lifecycle-sample-select" value={selectedLifecycleSample}
                    onChange={(event) => { setSelectedLifecycleSample(event.target.value); setLifecycleHistory([]); setLifecycleLoading(Boolean(event.target.value)); setViewError(''); }}>
                    <option value="">Choose a sample</option>
                    {(user?.role === 'DONOR' ? (donorProfile?.samples ?? []) : samples).map((sample) => <option key={sample.id} value={sample.id}>{sample.sampleCode} · {sample.currentStatus}</option>)}
                  </select>
                  {lifecycleLoading ? <p>Loading lifecycle events…</p> : selectedLifecycleSample && lifecycleHistory.length === 0 ? <p>No lifecycle events are recorded for this sample.</p> : lifecycleHistory.length > 0 && (
                    <div className="event-timeline">{lifecycleHistory.map((event) => <article className="event-timeline-item" key={event.id}><span className="event-timeline-dot" /><div className="event-timeline-card"><div className="event-timeline-meta"><strong>{event.toStatus.replaceAll('_', ' ')}</strong><span>{new Date(event.timestamp).toLocaleString()}</span></div><p>{event.reason ?? `${event.fromStatus} → ${event.toStatus}`}</p><div className="event-timeline-foot"><span>{event.fromStatus} → {event.toStatus}</span><span>Recorded by {event.performedBy}</span></div>{event.blockchainTxHash && <small className="record-hash">Blockchain transaction: {event.blockchainTxHash}</small>}</div></article>)}</div>
                  )}
                </>}
                {user?.role === 'ADMIN' && <p className="preview-disclaimer">Status transitions are recorded through the backend lifecycle route; this view displays the returned history.</p>}
              </section>
            ) : activePage === 'Audit Trail' ? (
              <section className="workspace-panel section-view">
                <span className="section-kicker">SYSTEM ACCOUNTABILITY</span>
                <h2>Audit trail</h2>
                {user?.role !== 'ADMIN' ? <p>Audit records are restricted to administrator accounts.</p> : dashboardLoading ? <p>Loading audit records…</p> : auditLogs.length === 0 ? <p>No audit records are available.</p> : (
                  <div className="data-table-wrap"><table className="workspace-data-table">
                    <thead><tr><th>Recorded</th><th>Action</th><th>Entity</th><th>Actor</th><th>Blockchain transaction</th></tr></thead>
                    <tbody>{auditLogs.map((log) => <tr key={log.id}>
                      <td>{new Date(log.timestamp).toLocaleString()}</td><td>{log.action}</td>
                      <td>{log.entityType} · {log.entityId}</td><td>{log.actorId}</td><td>{log.blockchainTxHash ?? '—'}</td>
                    </tr>)}</tbody>
                  </table></div>
                )}
              </section>
            ) : activePage === 'Access Requests' ? (
              <section className="workspace-panel section-view">
                <span className="section-kicker">RESEARCH GOVERNANCE</span>
                <h2>Access requests</h2>

                {user?.role === 'RESEARCHER' && accessRequests.filter((request) => request.accessGrant && !request.accessGrant.revokedAt && new Date(request.accessGrant.expiresAt).getTime() > Date.now() && new Date(request.accessGrant.expiresAt).getTime() - Date.now() <= 30 * 24 * 60 * 60 * 1000).map((request) => <div className="expiry-alert" role="status" key={`expiry-${request.id}`}><strong>Access renewal coming up</strong><span>{request.sample?.sampleCode ?? 'A sample'} access expires {new Date(request.accessGrant!.expiresAt).toLocaleDateString()}.</span></div>)}

                {reviewError && (
                  <div className="workspace-error review-feedback" role="alert">
                    <p>{reviewError}</p>
                    <button
                      className="text-link"
                      type="button"
                      onClick={() => setReviewError('')}
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {reviewNotice && (
                  <div className="review-success" role="status">
                    <p>{reviewNotice}</p>
                    <button
                      className="text-link"
                      type="button"
                      onClick={() => setReviewNotice('')}
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {user?.role === 'DONOR' ? (
                  <p>
                    Access-request listing is not available for donor
                    accounts through the current API.
                  </p>
                ) : dashboardLoading ? (
                  <p>Loading access requests…</p>
                ) : accessRequests.length === 0 ? (
                  <p>No access requests are available to display.</p>
                ) : (
                  <div className="data-table-wrap">
                    <table className="workspace-data-table">
                      <thead>
                        <tr>
                          <th>Sample</th>
                          <th>Researcher</th>
                          <th>Purpose</th>
                          <th>Status</th>
                          <th>Decision details</th>
                          {(user?.role === 'ADMIN' || user?.role === 'BANK') && <th>Review</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {accessRequests.map((request, index) => (
                          <tr key={request.id ?? index}>
                            <td>
                              {request.sample?.sampleCode ??
                                request.sample?.sampleType ??
                                '—'}
                            </td>
                            <td>
                              {request.researcher?.user?.email ??
                                request.researcher?.organization?.name ??
                                '—'}
                            </td>
                            <td className="request-purpose">
                              {request.purpose ?? '—'}
                            </td>
                            <td>
                              <span
                                className={`request-status status-${(
                                  request.status ?? 'unknown'
                                ).toLowerCase()}`}
                              >
                                {request.status ?? 'UNKNOWN'}
                              </span>
                            </td>
                            <td>
                              {request.decisionReason ??
                                (request.reviewedAt
                                  ? `Reviewed ${new Date(
                                      request.reviewedAt,
                                    ).toLocaleDateString()}`
                                  : 'Awaiting review')}
                            </td>
                            {user?.role === 'ADMIN' && (
                              <td className="request-review-cell">
                                {request.status === 'PENDING' && request.id ? (
                                  <div className="request-review-controls">
                                    <textarea
                                      className="review-reason-input"
                                      rows={2}
                                      maxLength={1000}
                                      placeholder="Optional decision reason"
                                      aria-label={`Decision reason for request ${request.id}`}
                                      value={reviewReasons[request.id] ?? ''}
                                      disabled={reviewingRequestId === request.id}
                                      onChange={(event) =>
                                        setReviewReasons((current) => ({
                                          ...current,
                                          [request.id!]: event.target.value,
                                        }))
                                      }
                                    />
                                    <div className="review-action-row">
                                      <button
                                        className="review-approve-button"
                                        type="button"
                                        disabled={reviewingRequestId !== null}
                                        onClick={() =>
                                          void handleReview(request, 'approve')
                                        }
                                      >
                                        {reviewingRequestId === request.id
                                          ? 'Processing…'
                                          : 'Approve'}
                                      </button>
                                      <button
                                        className="review-reject-button"
                                        type="button"
                                        disabled={reviewingRequestId !== null}
                                        onClick={() =>
                                          void handleReview(request, 'reject')
                                        }
                                      >
                                        {reviewingRequestId === request.id
                                          ? 'Processing…'
                                          : 'Reject'}
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <span className="review-complete">
                                    No action available
                                  </span>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <button
                  className="dark-button"
                  onClick={() => setActivePage('Overview')}
                  type="button"
                >
                  ← Return to overview
                </button>
              </section>
            ) : (
              <article className="workspace-panel section-view">
                <span className="brand-symbol">S</span>
                <h2>{activePage}</h2>
                <p>
                  This section is not yet connected to a dedicated live
                  data view. The existing backend routes will be integrated
                  next.
                </p>
                <button
                  className="dark-button"
                  onClick={() => setActivePage('Overview')}
                  type="button"
                >
                  Return to overview
                </button>
              </article>
            )}
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <button
          className="brand brand-button"
          onClick={() =>
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }
          type="button"
          aria-label="STEMORA home"
        >
          <span className="brand-symbol">S</span>
          <span>
            <strong>STEMORA</strong>
            <small>STEM CELL BANK</small>
          </span>
        </button>

        <nav className="site-nav">
          <a href="#approach">Our approach</a>
          <a href="#platform">Platform</a>
          <a href="#trust">Trust & integrity</a>
        </nav>

        <button
          className="header-cta"
          onClick={enterWorkspace}
          type="button"
        >
          {user ? 'Open workspace' : 'Sign in'} <span>↗</span>
        </button>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="hero-eyebrow">
              <span /> BIOLOGY, RESPONSIBLY CONNECTED
            </div>

            <h1>
              Protecting
              <br />
              <span>potential.</span>
              <br />
              Enabling discovery.
            </h1>

            <p className="hero-description">
              A connected approach to stem cell banking, where sample
              traceability, donor consent and accountable research work
              together.
            </p>

            <div className="hero-actions">
              <button
                className="primary-cta"
                onClick={enterWorkspace}
                type="button"
              >
                {user ? 'Open STEMORA' : 'Explore STEMORA'} <span>↗</span>
              </button>

              <a className="secondary-cta" href="#approach">
                Discover our approach <span>↓</span>
              </a>
            </div>

            <div className="hero-footnote">
              <span className="footnote-line" />
              TRACEABILITY <span>·</span> CONSENT <span>·</span> INTEGRITY
            </div>
          </div>

          <div
            className="science-visual"
            aria-label="Abstract scientific illustration representing interconnected biological systems"
          >
            <div className="visual-label visual-label-top">
              <span /> SYSTEMS IN HARMONY
            </div>
            <div className="science-glow" />
            <div className="science-ring ring-a" />
            <div className="science-ring ring-b" />
            <div className="science-ring ring-c" />

            <div className="science-core">
              <span className="core-letter">S</span>
              <span className="core-caption">STEMORA</span>
            </div>

            {Array.from({ length: 12 }, (_, i) => (
              <span
                key={i}
                className="orbit-point"
                style={{ '--i': i } as React.CSSProperties}
              />
            ))}

            <div className="visual-note note-left">
              <span className="note-glyph">◇</span>
              <span>
                <strong>Consent first</strong>
                <small>Purpose-aware access</small>
              </span>
            </div>

            <div className="visual-note note-right">
              <span className="note-glyph">⌘</span>
              <span>
                <strong>Verifiable events</strong>
                <small>Blockchain-backed records</small>
              </span>
            </div>

            <div className="visual-label visual-label-bottom">
              DESIGNED AROUND TRUST <span>✳</span>
            </div>
          </div>

          <div className="hero-vertical-text">
            A MORE ACCOUNTABLE BIOBANKING ECOSYSTEM
          </div>
        </section>

        <section className="principles-strip" id="approach">
          <div>
            <span className="principle-number">01</span>
            <span>
              <strong>Trace every transition</strong>
              <small>Structured lifecycle records</small>
            </span>
          </div>
          <div>
            <span className="principle-number">02</span>
            <span>
              <strong>Respect every consent</strong>
              <small>Permission-aware workflows</small>
            </span>
          </div>
          <div>
            <span className="principle-number">03</span>
            <span>
              <strong>Record what matters</strong>
              <small>Auditable system events</small>
            </span>
          </div>
        </section>

        <section className="platform-section" id="platform">
          <div className="section-intro">
            <div>
              <div className="section-kicker">THE STEMORA APPROACH</div>
              <h2>
                More than storage.
                <br />
                <span>A system built on trust.</span>
              </h2>
            </div>
            <p>
              Responsible stem cell banking needs more than inventory.
              STEMORA brings together traceability, consent-aware access
              and an auditable record of important events.
            </p>
          </div>

          <div className="feature-grid">
            {features.map((feature) => (
              <article className="feature-card" key={feature.number}>
                <div className="feature-card-top">
                  <span>{feature.number}</span>
                  <span className="feature-card-icon">{feature.icon}</span>
                </div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
                <span className="feature-rule" />
              </article>
            ))}
          </div>
        </section>

        <section className="trust-section" id="trust">
          <div className="trust-ornament">
            <span>S</span>
            <i />
            <i />
            <i />
          </div>

          <div className="trust-copy">
            <div className="section-kicker">BUILT FOR ACCOUNTABILITY</div>
            <h2>
              Keep sensitive data
              <br />
              private. Make events
              <br />
              <span>verifiable.</span>
            </h2>
            <p>
              STEMORA's architecture is designed to keep sensitive
              information off-chain while using blockchain for supported
              integrity and audit operations.
            </p>
            <button
              className="light-cta"
              onClick={enterWorkspace}
              type="button"
            >
              Explore the workspace <span>↗</span>
            </button>
          </div>

          <div className="trust-details">
            <div>
              <span>01</span>
              <p>
                <strong>Off-chain records</strong>
                <small>
                  Application and database records hold operational
                  information.
                </small>
              </p>
            </div>
            <div>
              <span>02</span>
              <p>
                <strong>Consent-aware decisions</strong>
                <small>
                  Access workflows consider permissions and policy checks.
                </small>
              </p>
            </div>
            <div>
              <span>03</span>
              <p>
                <strong>Blockchain audit support</strong>
                <small>
                  Selected events can be recorded and verified on-chain.
                </small>
              </p>
            </div>
          </div>
        </section>

        <section className="closing-section">
          <div className="section-kicker">
            THE NEXT CHAPTER IN RESPONSIBLE BIOBANKING
          </div>
          <h2>Make every sample count.</h2>
          <p>
            Explore the STEMORA platform and its connected workflows.
          </p>
          <button
            className="primary-cta"
            onClick={enterWorkspace}
            type="button"
          >
            Enter STEMORA <span>↗</span>
          </button>
        </section>
      </main>

      <footer className="site-footer">
        <button
          className="brand brand-button"
          onClick={() =>
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }
          type="button"
        >
          <span className="brand-symbol">S</span>
          <span>
            <strong>STEMORA</strong>
            <small>STEM CELL BANK</small>
          </span>
        </button>

        <p>Traceability. Consent. Integrity.</p>
        <span>© STEMORA · Prototype</span>
      </footer>
    </div>
  );
}

export default App;
