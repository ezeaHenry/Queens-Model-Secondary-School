import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, CircleAlert, ClipboardCheck, FileText, Trash2 } from 'lucide-react';
import './student-management.css';
import './admissions-management.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const filters = [
  { value: 'pending', label: 'Pending approval' },
  { value: 'reviewed', label: 'In review' },
  { value: 'approved', label: 'Permitted' },
  { value: 'declined', label: 'Declined' },
  { value: 'all', label: 'All requests' }
];

export default function AccessRequestsDashboard({ onNavigate, onRequestsChange }) {
  const [records, setRecords] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadRequests = async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const token = sessionStorage.getItem('qmsToken');
      const response = await fetch(`${API}/account-requests`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || `Unable to load access requests (${response.status}).`);
      if (!Array.isArray(data)) throw new Error('The access-request service returned an unexpected response.');
      setRecords(data);
      onRequestsChange?.(data);
    } catch (loadError) {
      setError(loadError.message === 'Failed to fetch' ? 'Cannot reach the school API. Check that the server is running and try again.' : loadError.message);
    } finally {
      if (!quiet) setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
    // Load once when the standalone access-request page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateStatus = async (item, status) => {
    if (status === 'declined' && !window.confirm(`Decline ${item.name}'s sign-in request?`)) return;
    setBusy(item._id);
    setError('');
    setNotice('');
    try {
      const token = sessionStorage.getItem('qmsToken');
      const response = await fetch(`${API}/account-requests/${item._id}/status`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || 'The request could not be updated.');
      await loadRequests({ quiet: true });
      setNotice(status === 'approved'
        ? 'Sign-in approved. The applicant can now use their requested password.'
        : status === 'reviewed'
          ? 'Request marked in review.'
          : 'Request declined.');
    } catch (actionError) {
      setError(actionError.message === 'Failed to fetch' ? 'Cannot reach the school API. Check that the server is running and try again.' : actionError.message);
    } finally {
      setBusy('');
    }
  };

  const deleteRequest = async item => {
    const accountNote = item.status === 'approved' ? ' The applicant’s already-approved portal account will remain active.' : '';
    if (!window.confirm(`Permanently delete the access request from ${item.name}? This cannot be undone.${accountNote}`)) return;
    setBusy(item._id);
    setError('');
    setNotice('');
    try {
      const token = sessionStorage.getItem('qmsToken');
      const response = await fetch(`${API}/account-requests/${item._id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || 'The access request could not be deleted.');
      await loadRequests({ quiet: true });
      setNotice(result.message || 'Access request deleted.');
    } catch (deleteError) {
      setError(deleteError.message === 'Failed to fetch' ? 'Cannot reach the school API. Check that the server is running and try again.' : deleteError.message);
    } finally {
      setBusy('');
    }
  };

  const pendingCount = records.filter(item => ['new', 'reviewed'].includes(item.status)).length;
  const reviewedCount = records.filter(item => item.status === 'reviewed').length;
  const approvedCount = records.filter(item => item.status === 'approved').length;
  const declinedCount = records.filter(item => item.status === 'declined').length;
  const countFor = value => value === 'all'
    ? records.length
    : value === 'pending'
      ? pendingCount
      : records.filter(item => item.status === value).length;
  const visibleRecords = filter === 'all'
    ? records
    : filter === 'pending'
      ? records.filter(item => ['new', 'reviewed'].includes(item.status))
      : records.filter(item => item.status === filter);

  return <section className="dash-module access-dashboard-page">
    <div className="access-dashboard-hero">
      <div><span className="access-dashboard-kicker">ACCOUNT APPROVAL WORKSPACE</span><h2>Access requests</h2><p>Review applications and approve verified sign-ins from one place.</p></div>
      <div className="access-dashboard-hero-actions"><button className="button button-outline" type="button" onClick={() => loadRequests()} disabled={loading}>Refresh requests</button><button className="button button-blue" onClick={() => onNavigate('User accounts')} type="button">Create an account manually <ArrowRight size={15}/></button></div>
    </div>
    <div className="access-summary-grid" aria-label="Access request summary">
      <Summary icon={ClipboardCheck} tone="pending" label="Needs attention" value={pendingCount} note="New and in-review"/>
      <Summary icon={FileText} tone="review" label="In review" value={reviewedCount} note="Awaiting your decision"/>
      <Summary icon={Check} tone="approved" label="Sign-in approved" value={approvedCount} note="Accounts activated"/>
      <Summary icon={CircleAlert} tone="declined" label="Declined" value={declinedCount} note="Requests closed"/>
    </div>
    <section className="dash-panel module-panel access-queue-panel">
      <div className="module-panel-heading access-list-heading"><div><h3>Applicant queue</h3><span>Verify the applicant and active student record before granting sign-in.</span></div><span>{countFor(filter)} shown</span></div>
      <div className="request-filter-bar" role="group" aria-label="Filter access requests">{filters.map(item => <button key={item.value} className={filter === item.value ? 'selected' : ''} type="button" aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}<span>{countFor(item.value)}</span></button>)}</div>
      {notice && <div className="module-alert success"><Check size={16}/>{notice}</div>}
      {error && <div className="module-alert error" role="alert"><CircleAlert size={16}/><span>{error}</span><button className="button button-outline" type="button" onClick={() => loadRequests()} disabled={loading}>Try again</button></div>}
      {loading ? <div className="access-requests-loading"><span className="spinner"/>Loading access requests…</div> : visibleRecords.length ? <div className="access-request-list">{visibleRecords.map((item, index) => <RequestCard key={item._id || `${item.email || 'request'}-${index}`} item={item} busy={busy === item._id} onStatus={updateStatus} onDelete={deleteRequest} onNavigate={onNavigate}/>)}</div> : <div className="dash-empty">{records.length ? `There are no ${filter === 'pending' ? 'pending' : filter === 'reviewed' ? 'in-review' : filter} access requests.` : 'No access requests have been submitted yet. New student and parent requests will appear here.'}</div>}
    </section>
  </section>;
}

function Summary({ icon: Icon, tone, label, value, note }) {
  return <article><span className={`access-summary-icon ${tone}`}><Icon size={18}/></span><div><small>{label}</small><strong>{value}</strong><span>{note}</span></div></article>;
}

function RequestCard({ item, busy, onStatus, onDelete, onNavigate }) {
  const applicant = String(item.name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
  const pending = ['new', 'reviewed'].includes(item.status);
  const statusClass = item.status === 'declined' ? 'unpaid' : ['reviewed', 'approved'].includes(item.status) ? 'paid' : 'partial';
  return <article className="access-request-card">
    <div className="access-request-card-top"><span className="access-applicant-avatar">{applicant}</span><div className="access-applicant"><h4>{item.name || 'Applicant'}</h4><a href={`mailto:${encodeURIComponent(String(item.email || ''))}`}>{item.email || 'No email provided'}</a></div><span className={`status-pill ${statusClass}`}>{item.status === 'approved' ? 'Sign-in approved' : item.status || 'Unknown status'}</span></div>
    <div className="access-request-details"><div><small>REQUESTED ACCOUNT</small><b>{item.requestedRole === 'parent' ? 'Parent / guardian' : 'Student'}</b></div><div><small>PHONE</small><b>{item.phone || 'Not provided'}</b></div><div><small>ADMISSION REFERENCE{item.requestedRole === 'parent' ? 'S' : ''}</small><b>{item.admissionNumber || item.studentAdmissionNumbers?.join(', ') || 'Not provided'}</b></div><div><small>SUBMITTED</small><b>{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '—'}</b></div></div>
    {item.message && <p className="access-request-message">{item.message}</p>}
    {pending && <div className={`access-provision-note ${item.canProvision ? 'ready' : 'manual'}`}>{item.canProvision ? 'Applicant supplied a password. Approval will activate sign-in after the server verifies the admission reference.' : 'This request has no saved applicant password. Create a verified account manually to grant access.'}</div>}
    {pending ? <div className="access-request-actions">{item.status === 'new' && <button className="button button-outline" disabled={busy} onClick={() => onStatus(item, 'reviewed')} type="button">{busy ? 'Saving…' : 'Mark in review'}</button>}{item.canProvision ? <button className="button button-blue" disabled={busy} onClick={() => onStatus(item, 'approved')} type="button">{busy ? 'Approving…' : 'Approve sign-in'}</button> : <button className="button button-blue" onClick={() => onNavigate('User accounts')} type="button">Create verified account</button>}<button className="button button-outline access-decline-action" disabled={busy} onClick={() => onStatus(item, 'declined')} type="button">Decline</button><button className="button button-outline access-delete-action" disabled={busy} onClick={() => onDelete(item)} type="button"><Trash2 size={14}/>{busy ? 'Deleting…' : 'Delete request'}</button></div> : <><div className="access-request-closed">{item.status === 'approved' ? 'This applicant can now sign in with their requested password.' : 'This access request was declined.'}</div><div className="access-request-actions access-closed-actions"><button className="button button-outline access-delete-action" disabled={busy} onClick={() => onDelete(item)} type="button"><Trash2 size={14}/>{busy ? 'Deleting…' : 'Delete request'}</button></div></>}
  </article>;
}
