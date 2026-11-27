import React, { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowRight, Bell, BookOpen, CalendarDays, Check, CircleAlert, ClipboardCheck, FileText, Plus, Printer, Trash2, Wallet } from 'lucide-react';
import './student-management.css';
import AdmissionApplicationsManager from './AdmissionApplicationsManager.jsx';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const money = value => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value || 0);
const grade = score => score >= 70 ? 'A' : score >= 60 ? 'B' : score >= 50 ? 'C' : score >= 45 ? 'D' : score >= 40 ? 'E' : 'F';
const subjectClassLabel = subject => {
  if (subject.academicLevel === 'junior') return 'Junior Secondary';
  if (subject.academicLevel === 'senior') return 'Senior Secondary';
  const classes = subject.availableClasses || [subject.className || ''];
  if (classes.some(name => /^JSS\s?\d/i.test(name))) return 'Junior Secondary';
  if (classes.some(name => /^SS\s?\d/i.test(name))) return 'Senior Secondary';
  return subject.className || '—';
};

export default function DashboardModules({ active, user, initialAccessRequests, onAccessRequestsChange }) {
  const [records, setRecords] = useState(() => active === 'Access requests' && Array.isArray(initialAccessRequests) ? initialAccessRequests : []);
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [unlinkedStudentAccounts, setUnlinkedStudentAccounts] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [accountError, setAccountError] = useState('');
  const role = user?.role;
  const token = sessionStorage.getItem('qmsToken');
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  const request = async (path, options = {}) => {
    const response = await fetch(`${API}${path}`, { ...options, headers: { ...headers, ...options.headers } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || 'The request could not be completed.');
    return data;
  };

  const load = async () => {
    setLoading(true); setError(''); setNotice('');
    try {
      const paths = { Students: '/students', Subjects: '/subjects', Results: '/results', 'Fees & payments': '/fees', Announcements: '/announcements', Attendance: '/attendance', 'Access requests': '/account-requests', 'Admission Applications': '/admissions/applications' };
      if (active === 'Calendar' || active === 'User accounts') { setRecords([]); return; }
      if (active === 'Fees & payments') {
        const reference = new URLSearchParams(window.location.search).get('reference') || new URLSearchParams(window.location.search).get('trxref');
        if (reference) {
          const verified = await request(`/payments/verify/${encodeURIComponent(reference)}`);
          window.history.replaceState({}, document.title, window.location.pathname);
          setNotice(verified.status === 'success' ? `Payment ${verified.reference} verified successfully.` : `Payment status: ${verified.status}.`);
        }
      }
      const tasks = [request(paths[active])];
      if (active === 'Students' && role === 'administrator') tasks.push(request('/users?role=student&unlinked=true'));
      if (['Results', 'Fees & payments', 'Attendance'].includes(active) && role !== 'student' && role !== 'parent') tasks.push(request('/students'));
      if (['Results'].includes(active)) tasks.push(request('/subjects'));
      if (active === 'Subjects' && role === 'administrator') tasks.push(request('/users?role=teacher'));
      const values = await Promise.all(tasks);
      if (active === 'Access requests' && !Array.isArray(values[0])) throw new Error('The access-request service returned an unexpected response. Refresh the section or check the API service.');
      setRecords(values[0]);
      if (active === 'Access requests' && Array.isArray(values[0])) onAccessRequestsChange?.(values[0]);
      if (active === 'Students' && role === 'administrator' && values[1]) setUnlinkedStudentAccounts(values[1]);
      if (['Results', 'Fees & payments', 'Attendance'].includes(active) && tasks.length > 1) setStudents(values[1]);
      if (active === 'Results' && values[2]) setSubjects(values[2]);
      if (active === 'Fees & payments' && values[2]) setPayments(values[2]);
      if (active === 'Subjects' && role === 'administrator' && values[1]) setTeachers(values[1]);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    if (active === 'Access requests' && Array.isArray(initialAccessRequests)) setRecords(initialAccessRequests);
    load(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, role]);

  const submit = async (event, path, transform = data => data) => {
    event.preventDefault(); const formElement = event.currentTarget; setSubmitting(true); setError(''); setNotice('');
    try {
      const form = Object.fromEntries(new FormData(event.currentTarget).entries());
      await request(path, { method: 'POST', body: JSON.stringify(transform(form)) });
      formElement.reset(); await load(); setNotice('Saved successfully.');
    } catch (e) { setError(e.message); }
    finally { setSubmitting(false); }
  };

  const publish = async result => {
    try { await request(`/results/${result._id}/publish`, { method: 'PATCH', body: JSON.stringify({ published: !result.published }) }); await load(); setNotice(result.published ? 'Result unpublished.' : 'Result published.'); }
    catch (e) { setError(e.message); }
  };
  const startPayment = async fee => {
    try {
      const result = await request('/payments/initialize', { method: 'POST', body: JSON.stringify({ feeId: fee._id, email: user.email }) });
      window.location.assign(result.authorizationUrl);
    } catch (e) { setError(e.message); }
  };
  const createAccount = async event => {
    event.preventDefault(); const formElement = event.currentTarget; setAccountError(''); setSubmitting(true);
    try {
      const form = Object.fromEntries(new FormData(formElement).entries());
      if (form.role === 'parent') form.linkedStudents = [...formElement.querySelector('[name="linkedStudents"]').selectedOptions].map(option => option.value);
      if (form.role === 'student' && !form.studentProfile) throw new Error('Choose a student profile to link.');
      await request('/users', { method: 'POST', body: JSON.stringify(form) }); formElement.reset(); setNotice('Portal account created. Share the temporary password securely.');
    } catch (e) { setAccountError(e.message); }
    finally { setSubmitting(false); }
  };
  const assignTeachers = async (event, subjectId) => {
    event.preventDefault(); const teacherIds = [...event.currentTarget.querySelector('select').selectedOptions].map(option => option.value);
    try { await request(`/subjects/${subjectId}/teachers`, { method: 'PATCH', body: JSON.stringify({ teacherIds }) }); await load(); setNotice('Teacher assignments updated.'); }
    catch (e) { setError(e.message); }
  };
  const updateStudent = async (studentId, updates) => {
    setError(''); setNotice('');
    try { await request(`/students/${studentId}`, { method: 'PATCH', body: JSON.stringify(updates) }); await load(); setNotice('Student profile updated.'); return true; }
    catch (e) { setError(e.message); return false; }
  };
  const assignStudentClass = async (studentId, className) => {
    setError(''); setNotice('');
    try { await request(`/students/${studentId}/class`, { method: 'PATCH', body: JSON.stringify({ className }) }); await load(); setNotice(`Student assigned to ${className}.`); return true; }
    catch (e) { setError(e.message); return false; }
  };
  const promoteStudent = async studentId => {
    setError(''); setNotice('');
    try { const updated = await request(`/students/${studentId}/promote`, { method: 'POST', body: JSON.stringify({}) }); await load(); setNotice(`Student promoted to ${updated.className}.`); }
    catch (e) { setError(e.message); }
  };
  const linkStudentAccount = async (studentId, accountId) => {
    setError(''); setNotice('');
    try { await request(`/students/${studentId}/account`, { method: 'PATCH', body: JSON.stringify({ accountId }) }); await load(); setNotice('Student portal account linked to the existing profile.'); }
    catch (e) { setError(e.message); }
  };
  const setStudentActive = async student => {
    const active = student.active === false;
    if (!window.confirm(`${active ? 'Reactivate' : 'Deactivate'} ${student.firstName} ${student.lastName}?`)) return;
    setError(''); setNotice('');
    try { await request(`/students/${student._id}/status`, { method: 'PATCH', body: JSON.stringify({ active }) }); await load(); setNotice(`Student ${active ? 'reactivated' : 'deactivated'}.`); }
    catch (e) { setError(e.message); }
  };
  const updateSubject = async (subjectId, updates) => {
    setError(''); setNotice('');
    try { await request(`/subjects/${subjectId}`, { method: 'PATCH', body: JSON.stringify(updates) }); await load(); setNotice('Subject updated.'); }
    catch (e) { setError(e.message); }
  };
  const deleteSubject = async subject => {
    if (!window.confirm(`Remove ${subject.name}? Subjects with saved results cannot be removed.`)) return;
    setError(''); setNotice('');
    try { await request(`/subjects/${subject._id}`, { method: 'DELETE' }); await load(); setNotice('Subject removed.'); }
    catch (e) { setError(e.message); }
  };
  const title = active === 'Calendar' ? 'Academic calendar' : active;
  return <section className="dash-module">
    <div className="dash-module-heading"><div><div className="eyebrow">QUEENS SCHOOL PORTAL</div><h2>{title}</h2><p>{moduleDescription(active, role)}</p></div><button className="button button-blue" onClick={load} type="button">Refresh <ArrowRight size={15}/></button></div>
    {notice && <div className="module-alert success"><Check size={16}/>{notice}</div>}{error && <div className="module-alert error"><CircleAlert size={16}/>{error}</div>}
    {loading && active !== 'Access requests' ? <div className="module-loading">Loading your records…</div> : <>
      {active === 'Students' && <Students records={records} admin={role === 'administrator'} submit={submit} submitting={submitting} updateStudent={updateStudent} setStudentActive={setStudentActive} assignStudentClass={assignStudentClass} promoteStudent={promoteStudent} linkStudentAccount={linkStudentAccount} unlinkedAccounts={unlinkedStudentAccounts}/>}
      {active === 'User accounts' && <Accounts students={students} loadStudents={async () => { try { setStudents(await request('/students')); } catch (e) { setAccountError(e.message); } }} submit={createAccount} submitting={submitting} error={accountError}/>}
      {active === 'Access requests' && <AccessRequestsErrorBoundary onRetry={load}><AccountRequests records={records} request={request} reload={load} onNavigate={setActive} loading={loading} loadError={error}/></AccessRequestsErrorBoundary>}
      {active === 'Admission Applications' && <AdmissionApplicationsManager/>}
      {active === 'Subjects' && <Subjects records={records} teachers={teachers} admin={role === 'administrator'} submit={submit} assignTeachers={assignTeachers} updateSubject={updateSubject} deleteSubject={deleteSubject} submitting={submitting}/>}
      {active === 'Results' && <Results records={records} students={students} subjects={subjects} role={role} submit={submit} submitting={submitting} publish={publish}/>}
      {active === 'Fees & payments' && <Fees records={records} payments={payments} students={students} role={role} submit={submit} submitting={submitting} pay={startPayment}/>}
      {active === 'Announcements' && <Announcements records={records} admin={role === 'administrator'} submit={submit} submitting={submitting}/>}
      {active === 'Attendance' && <Attendance records={records} students={students} admin={role === 'administrator'} submit={submit} submitting={submitting}/>}
      {active === 'Calendar' && <Calendar/>}
    </>}
  </section>;
}
function moduleDescription(active, role) {
  const descriptions = {
    Students: role === 'teacher' ? 'Student lists are limited to classes assigned to you.' : 'Register learners and keep admission records up to date.',
    'User accounts': 'Provision role-specific school portal logins for existing records.',
    'Access requests': 'Verify student and parent requests before provisioning portal access.',
    'Admission Applications': 'Search and review submitted applications, schedule entrance examinations, manage decisions, and configure application dates.',
    Subjects: 'Explore subjects and learning pathways for each class.', Results: 'Review assessment scores, grades and publication status.',
    'Fees & payments': 'Review balances and verified payment history.', Announcements: 'School notices visible to your account role.',
    Attendance: 'Record and review daily attendance for authorised classes.', Calendar: 'Key dates for the current school year.'
  };
  return descriptions[active];
}
function Panel({ children }) { return <div className="dash-panel module-panel">{children}</div>; }
function Empty({ children }) { return <div className="dash-empty">{children}</div>; }
function Table({ headers, children }) { return <div className="table-wrap"><table><thead><tr>{headers.map(head => <th key={head}>{head}</th>)}</tr></thead><tbody>{children}</tbody></table></div>; }
function AccountRequests({ records, request, reload, onNavigate, loading, loadError }) {
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('pending');
  const filters = [
    { value: 'pending', label: 'Pending approval' },
    { value: 'reviewed', label: 'In review' },
    { value: 'approved', label: 'Permitted' },
    { value: 'declined', label: 'Declined' },
    { value: 'all', label: 'All requests' }
  ];
  const requestRecords = Array.isArray(records) ? records : [];
  const filteredRecords = filter === 'all' ? requestRecords : filter === 'pending' ? requestRecords.filter(item => ['new', 'reviewed'].includes(item.status)) : requestRecords.filter(item => item.status === filter);
  const countForFilter = value => value === 'all'
    ? requestRecords.length
    : value === 'pending'
      ? requestRecords.filter(item => ['new', 'reviewed'].includes(item.status)).length
      : requestRecords.filter(item => item.status === value).length;
  const pendingCount = requestRecords.filter(item => ['new', 'reviewed'].includes(item.status)).length;
  const reviewedCount = requestRecords.filter(item => item.status === 'reviewed').length;
  const approvedCount = requestRecords.filter(item => item.status === 'approved').length;
  const declinedCount = requestRecords.filter(item => item.status === 'declined').length;
  const updateStatus = async (item, status) => {
    if (status === 'declined' && !window.confirm(`Decline ${item.name}'s sign-in request?`)) return;
    setBusy(item._id); setError(''); setMessage('');
    try { await request(`/account-requests/${item._id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); await reload(); setMessage(status === 'reviewed' ? 'Request marked in review. You can approve sign-in once the details are verified.' : status === 'approved' ? 'Sign-in approved. The applicant can now sign in using the password they requested.' : 'Request declined.'); }
    catch (e) { setError(e.message); }
    finally { setBusy(''); }
  };
  return <div className="access-dashboard">
    <div className="access-dashboard-hero"><div><span className="access-dashboard-kicker">ACCOUNT APPROVAL WORKSPACE</span><h2>Access requests</h2><p>Review applications and approve verified sign-ins from one place.</p></div><button className="button button-blue" onClick={() => onNavigate('User accounts')} type="button">Create an account manually <ArrowRight size={15}/></button></div>
    <div className="access-summary-grid" aria-label="Access request summary">
      <article><span className="access-summary-icon pending"><ClipboardCheck size={18}/></span><div><small>Needs attention</small><strong>{pendingCount}</strong><span>New and in-review</span></div></article>
      <article><span className="access-summary-icon review"><FileText size={18}/></span><div><small>In review</small><strong>{reviewedCount}</strong><span>Awaiting your decision</span></div></article>
      <article><span className="access-summary-icon approved"><Check size={18}/></span><div><small>Sign-in approved</small><strong>{approvedCount}</strong><span>Accounts activated</span></div></article>
      <article><span className="access-summary-icon declined"><CircleAlert size={18}/></span><div><small>Declined</small><strong>{declinedCount}</strong><span>Requests closed</span></div></article>
    </div>
    <Panel><div className="module-panel-heading access-list-heading"><div><h3>Applicant queue</h3><span>Approve only after checking the applicant identity and active student admission reference.</span></div><span>{countForFilter(filter)} shown</span></div>
      <div className="request-filter-bar" role="group" aria-label="Filter access requests">{filters.map(item => <button key={item.value} className={filter === item.value ? 'selected' : ''} type="button" aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}<span>{countForFilter(item.value)}</span></button>)}</div>
      {message && <div className="module-alert success"><Check size={16}/>{message}</div>}{loadError && <div className="module-alert error" role="alert"><CircleAlert size={16}/>{loadError}<button className="button button-outline" type="button" onClick={reload}>Try again</button></div>}{error && <div className="module-alert error" role="alert"><CircleAlert size={16}/>{error}</div>}
      {loading ? <div className="access-requests-loading"><span className="spinner"/>Loading access requests from the school API…</div> : filteredRecords.length ? <div className="access-request-list">{filteredRecords.map((item, index) => <article className="access-request-card" key={item._id || `${item.email || 'request'}-${index}`}>
        <div className="access-request-card-top"><span className="access-applicant-avatar">{String(item.name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase()}</span><div className="access-applicant"><h4>{item.name || 'Applicant'}</h4><a href={`mailto:${encodeURIComponent(String(item.email || ''))}`}>{item.email || 'No email provided'}</a></div><span className={`status-pill ${item.status === 'declined' ? 'unpaid' : ['reviewed', 'approved'].includes(item.status) ? 'paid' : 'partial'}`}>{item.status === 'approved' ? 'Sign-in approved' : item.status || 'Unknown status'}</span></div>
        <div className="access-request-details"><div><small>REQUESTED ACCOUNT</small><b>{item.requestedRole === 'parent' ? 'Parent / guardian' : 'Student'}</b></div><div><small>PHONE</small><b>{item.phone || 'Not provided'}</b></div><div><small>ADMISSION REFERENCE{item.requestedRole === 'parent' ? 'S' : ''}</small><b>{item.admissionNumber || item.studentAdmissionNumbers?.join(', ') || 'Not provided'}</b></div><div><small>SUBMITTED</small><b>{new Date(item.createdAt).toLocaleDateString()}</b></div></div>
        {item.message && <p className="access-request-message">{item.message}</p>}
        {['new', 'reviewed'].includes(item.status) && <div className={`access-provision-note ${item.canProvision ? 'ready' : 'manual'}`}>{item.canProvision ? 'Applicant supplied a password. Approval will activate sign-in after the server verifies the admission reference.' : 'This request has no saved applicant password. Create a verified account manually to grant access.'}</div>}
        {['new', 'reviewed'].includes(item.status) ? <div className="access-request-actions">{item.status === 'new' && <button className="button button-outline" disabled={busy === item._id} onClick={() => updateStatus(item, 'reviewed')} type="button">{busy === item._id ? 'Saving…' : 'Mark in review'}</button>}{item.canProvision ? <button className="button button-blue" disabled={busy === item._id} onClick={() => updateStatus(item, 'approved')} type="button">{busy === item._id ? 'Approving…' : 'Approve sign-in'}</button> : <button className="button button-blue" onClick={() => onNavigate('User accounts')} type="button">Create verified account</button>}<button className="button button-outline access-decline-action" disabled={busy === item._id} onClick={() => updateStatus(item, 'declined')} type="button">Decline</button></div> : <div className="access-request-closed">{item.status === 'approved' ? 'This applicant can now sign in with their requested password.' : 'This access request was declined.'}</div>}
      </article>)}</div> : <Empty>{requestRecords.length ? `There are no ${filter === 'pending' ? 'pending' : filter === 'reviewed' ? 'in-review' : filter} access requests.` : loadError ? 'Requests could not be loaded. Use Try again above after checking the API connection.' : 'No access requests have been submitted yet. New student and parent requests will appear here.'}</Empty>}
    </Panel>
  </div>;
}
  class AccessRequestsErrorBoundary extends React.Component {
    state = { hasError: false };
    static getDerivedStateFromError() { return { hasError: true }; }
    componentDidCatch(error) { console.error('Access request dashboard failed to render:', error); }
    render() {
      if (this.state.hasError) return <div className="module-alert error" role="alert"><CircleAlert size={17}/>The access-request dashboard hit a display error. Refresh this section to try again.<button className="button button-outline" type="button" onClick={() => { this.setState({ hasError: false }); this.props.onRetry(); }}>Refresh requests</button></div>;
      return this.props.children;
    }
  }
function AdmissionsManagement({ records, request, reload, setError, setNotice, deleteEnquiry }) {
  const [busy, setBusy] = useState('');
  const [notes, setNotes] = useState({});
  const statusLabels = { new: 'Awaiting review', 'in-progress': 'In review', approved: 'Approved', declined: 'Declined', closed: 'Closed' };
  const updateDecision = async (item, status) => {
    setBusy(item._id); setError(''); setNotice('');
    try {
      await request(`/enquiries/${item._id}/status`, { method: 'PATCH', body: JSON.stringify({ status, reviewNotes: notes[item._id] ?? item.reviewNotes ?? '' }) });
      await reload();
      setNotice(`Admissions enquiry ${statusLabels[status].toLowerCase()}.`);
    } catch (error) { setError(error.message); }
    finally { setBusy(''); }
  };
  return <Panel><div className="module-panel-heading"><div><h3>Admissions management</h3><span>Review applicants, make admission decisions, and issue student admission numbers.</span></div><span>{records.length} enquiries</span></div>
    <div className="module-alert">Admission numbers are generated by the server when Admissions Management admits an approved applicant. They cannot be typed or assigned manually, and an enquiry can only create one student profile.</div>
    {records.length ? <div className="admissions-review-list">{records.map(item => <article className="admissions-review-card" key={item._id}>
      <div className="module-panel-heading"><div><h3>{item.name}</h3><span>{item.yearGroup || 'Year group not specified'} · Received {new Date(item.createdAt).toLocaleDateString()}</span></div><span className={`status-pill ${item.status === 'approved' ? 'paid' : item.status === 'declined' ? 'unpaid' : item.status === 'in-progress' ? 'partial' : ''}`}>{statusLabels[item.status] || item.status}</span></div>
      <div className="admissions-review-contact"><a href={`mailto:${encodeURIComponent(item.email)}`}>{item.email}</a>{item.phone && <a href={`tel:${encodeURIComponent(item.phone)}`}>{item.phone}</a>}</div>
      {item.message && <p className="admissions-review-message">{item.message}</p>}
      {item.reviewedBy && <small className="admissions-review-meta">Last reviewed by {item.reviewedBy.name || 'administrator'}{item.reviewedAt ? ` · ${new Date(item.reviewedAt).toLocaleString()}` : ''}</small>}
      <label className="admissions-review-notes">Review notes<textarea rows="2" maxLength="1000" value={notes[item._id] ?? item.reviewNotes ?? ''} onChange={event => setNotes(current => ({ ...current, [item._id]: event.target.value }))} placeholder="Optional internal decision notes"/></label>
      <div className="request-actions"><button className="button button-outline" disabled={busy === item._id} type="button" onClick={() => updateDecision(item, 'in-progress')}>Mark in review</button><button className="button button-blue" disabled={busy === item._id} type="button" onClick={() => updateDecision(item, 'approved')}>Approve enquiry</button><button className="button button-outline" disabled={busy === item._id} type="button" onClick={() => updateDecision(item, 'declined')}>Decline</button><button className="button button-outline" disabled={busy === item._id} type="button" onClick={() => updateDecision(item, 'closed')}>Close</button>{!item.student?.admissionNumber && <button className="button button-outline enquiry-delete-button" type="button" onClick={() => deleteEnquiry(item)} aria-label={`Delete enquiry from ${item.name}`}><Trash2 size={14}/> Delete enquiry</button>}</div>
      {item.student?.admissionNumber ? <div className="admission-issued-number"><Check size={16}/><span>Admitted student · Admission number <b>{item.student.admissionNumber}</b> · {item.student.className}</span></div> : item.status === 'approved' && <AdmissionEnrollment item={item} request={request} reload={reload} setError={setError} setNotice={setNotice}/>}
    </article>)}</div> : <Empty>No admissions enquiries have been received yet.</Empty>}
  </Panel>;
}
function AdmissionEnrollment({ item, request, reload, setError, setNotice }) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [className, setClassName] = useState('');
  const [academicSession, setAcademicSession] = useState(`${new Date().getFullYear()}/${new Date().getFullYear() + 1}`);
  const [busy, setBusy] = useState(false);
  const admit = async event => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = await request(`/enquiries/${item._id}/admit`, { method: 'POST', body: JSON.stringify({ firstName, lastName, className, academicSession }) });
      await reload();
      setNotice(`${result.message} Admission number: ${result.student.admissionNumber}.`);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  };
  return <form className="admission-enrollment" onSubmit={admit}>
    <div><b>Complete admission</b><small>Enter the student’s name, entry class and session. Admissions Management assigns the admission number automatically. The enquiry contact is retained as guardian.</small></div>
    <label>Student first name<input value={firstName} onChange={event => setFirstName(event.target.value)} required maxLength="80" autoComplete="given-name"/></label>
    <label>Student last name<input value={lastName} onChange={event => setLastName(event.target.value)} required maxLength="80" autoComplete="family-name"/></label>
    <label>Entry class<select value={className} onChange={event => setClassName(event.target.value)} required><option value="">Select class</option><optgroup label="Early years"><option>Nursery</option><option>Reception</option></optgroup><optgroup label="Primary"><option>Primary 1</option><option>Primary 2</option><option>Primary 3</option><option>Primary 4</option><option>Primary 5</option><option>Primary 6</option></optgroup><optgroup label="Junior Secondary"><option>JSS 1</option><option>JSS 2</option><option>JSS 3</option></optgroup><optgroup label="Senior Secondary"><option>SS 1</option><option>SS 2</option><option>SS 3</option></optgroup></select></label>
    <label>Academic session<input value={academicSession} onChange={event => setAcademicSession(event.target.value)} required maxLength="20" placeholder="2026/2027"/></label>
    <button className="button button-blue" disabled={busy || !className} type="submit">{busy ? 'Admitting…' : 'Admit & generate admission number'}</button>
  </form>;
}
function Accounts({ students, loadStudents, submit, submitting, error }) {
  useEffect(() => { loadStudents(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [role, setRole] = useState('student');
  return <Panel><h3 className="module-form-title"><Plus size={17}/> Create a school login</h3><p className="module-help">Temporary passwords should be shared privately. Ask users to change them after sign-in.</p><form className="module-form" onSubmit={submit}>
    <label>Full name<input name="name" required maxLength="160"/></label><label>Email address<input name="email" type="email" required/></label><label>Temporary password<input name="password" type="password" minLength="12" required autoComplete="new-password"/></label><label>Account role<select name="role" value={role} onChange={event => setRole(event.target.value)}><option value="student">Student</option><option value="parent">Parent</option><option value="teacher">Teacher</option></select></label>
    {role === 'student' && <label>Student profile<select name="studentProfile" required defaultValue=""><option value="" disabled>Select student</option>{students.map(student => <option key={student._id} value={student._id}>{student.firstName} {student.lastName} · {student.admissionNumber}</option>)}</select></label>}
    {role === 'parent' && <label>Linked children<select name="linkedStudents" multiple required size="3">{students.map(student => <option key={student._id} value={student._id}>{student.firstName} {student.lastName} · {student.admissionNumber}</option>)}</select><small>Hold Ctrl (Windows) or Command (Mac) to select multiple.</small></label>}
    <button className="button button-blue" disabled={submitting}>Create account</button></form>{error && <div className="module-alert error account-alert"><CircleAlert size={16}/>{error}</div>}</Panel>;
}
function Students({ records, admin, submit, submitting, updateStudent, setStudentActive, assignStudentClass, promoteStudent, linkStudentAccount, unlinkedAccounts = [] }) {
  const [editing, setEditing] = useState(null);
  const [linking, setLinking] = useState(null);
  const [levelFilter, setLevelFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [assignmentFilter, setAssignmentFilter] = useState('all');
  const secondaryClasses = ['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'];
  const filtered = records.filter(student => {
    const level = student.academicLevel || (student.className?.startsWith('JSS') ? 'junior' : student.className?.startsWith('SS') ? 'senior' : '');
    const assigned = secondaryClasses.includes(student.className);
    return (levelFilter === 'all' || level === levelFilter) && (classFilter === 'all' || student.className === classFilter) && (assignmentFilter === 'all' || (assignmentFilter === 'unassigned' ? !assigned : assigned));
  });
  return <>
    {admin && <Panel><h3 className="module-form-title"><Plus size={17}/> Register a student</h3><form className="module-form" onSubmit={event => submit(event, '/students')}>
      <label>First name<input name="firstName" required/></label><label>Last name<input name="lastName" required/></label><label>Class / year group<input name="className" required placeholder="JSS 1, SS 1, Primary 4"/></label><label>Academic session<input name="academicSession" required defaultValue={`${new Date().getFullYear()}/${new Date().getFullYear() + 1}`} placeholder="2026/2027"/></label>
      <p className="module-help form-wide">Admission number is generated automatically when a student record is created.</p>
      <label>Date of birth<input name="dateOfBirth" type="date"/></label><label>Guardian name<input name="guardianName" maxLength="160"/></label><label>Guardian email<input name="guardianEmail" type="email"/></label><label>Guardian phone<input name="guardianPhone" type="tel" maxLength="40"/></label><label>Previous school<input name="previousSchool" maxLength="160"/></label><button className="button button-blue" disabled={submitting}>Add student</button>
    </form></Panel>}
    <Panel><div className="module-panel-heading"><h3>Student directory</h3><span>{filtered.length} of {records.length} records</span></div>{admin && <div className="student-directory-filters"><label>Academic level<select value={levelFilter} onChange={event => setLevelFilter(event.target.value)}><option value="all">All levels</option><option value="junior">Junior Secondary</option><option value="senior">Senior Secondary</option></select></label><label>Class<select value={classFilter} onChange={event => setClassFilter(event.target.value)}><option value="all">All classes</option>{secondaryClasses.map(name => <option key={name}>{name}</option>)}</select></label><label>Assignment<select value={assignmentFilter} onChange={event => setAssignmentFilter(event.target.value)}><option value="all">All students</option><option value="assigned">Assigned secondary classes</option><option value="unassigned">Missing secondary class</option></select></label></div>}{filtered.length ? <Table headers={['STUDENT', 'ADMISSION NO.', 'ACADEMIC LEVEL', 'CLASS', ...(admin ? ['SESSION', 'PORTAL ACCOUNT'] : []), 'STATUS', ...(admin ? ['MANAGE'] : [])]}>
      {filtered.map(student => { const hasSecondaryClass = secondaryClasses.includes(student.className); const seniorFinal = student.className === 'SS 3'; const portalAccount = student.portalAccount || student.account; return <React.Fragment key={student._id}><tr><td><b>{student.firstName} {student.lastName}</b>{student.guardianName && <small className="table-subtext">Guardian: {student.guardianName}</small>}{admin && !hasSecondaryClass && <small className="student-missing-class">Secondary class not assigned</small>}</td><td>{student.admissionNumber}</td><td>{student.academicLevel === 'junior' || student.className?.startsWith('JSS') ? 'Junior Secondary' : student.academicLevel === 'senior' || student.className?.startsWith('SS') ? 'Senior Secondary' : '—'}</td><td>{student.className || 'Not assigned'}</td>{admin && <><td>{student.academicSession || '—'}</td><td><span className={`status-pill ${portalAccount?.active ? 'paid' : portalAccount ? 'unpaid' : 'partial'}`}>{portalAccount ? portalAccount.active ? 'Linked · Active' : 'Linked · Inactive' : 'No portal login'}</span></td></>}<td><span className={`status-pill ${student.active === false ? 'unpaid' : 'paid'}`}>{student.active === false ? 'Inactive' : 'Active'}</span></td>{admin && <td><div className="request-actions"><button className="button button-blue" type="button" onClick={() => { setEditing(editing?._id === student._id ? null : student); setLinking(null); }}>{hasSecondaryClass ? 'Edit class' : 'Assign Class'}</button>{hasSecondaryClass && !seniorFinal && <button className="button button-outline" type="button" onClick={() => promoteStudent(student._id)}>Promote</button>}{!portalAccount && unlinkedAccounts.length > 0 && <button className="button button-outline" type="button" onClick={() => { setLinking(linking?._id === student._id ? null : student); setEditing(null); }}>Link portal account</button>}<button className="button button-outline" type="button" onClick={() => setEditing(editing?._id === student._id ? null : student)}>Edit profile</button><button className="button button-outline" type="button" onClick={() => setStudentActive(student)}>{student.active === false ? 'Reactivate' : 'Deactivate'}</button></div></td>}</tr>{admin && editing?._id === student._id && <tr><td colSpan="8"><StudentEditForm student={student} save={async updates => { if (await updateStudent(student._id, updates)) setEditing(null); }} assignClass={async className => { if (await assignStudentClass(student._id, className)) setEditing(null); }} cancel={() => setEditing(null)}/></td></tr>}{admin && linking?._id === student._id && <tr><td colSpan="8"><LinkStudentAccount accounts={unlinkedAccounts} link={accountId => { linkStudentAccount(student._id, accountId); setLinking(null); }} cancel={() => setLinking(null)}/></td></tr>}</React.Fragment>; })}
    </Table> : <Empty>{records.length ? 'No students match these filters.' : 'No student records are available to your account.'}</Empty>}</Panel>
  </>;
}
function StudentEditForm({ student, save, assignClass, cancel }) {
  const [values, setValues] = useState({ firstName: student.firstName, lastName: student.lastName, className: student.className || '', academicSession: student.academicSession || '2026/2027', dateOfBirth: student.dateOfBirth?.slice(0, 10) || '', guardianName: student.guardianName || '', guardianEmail: student.guardianEmail || '', guardianPhone: student.guardianPhone || '', previousSchool: student.previousSchool || '' });
  const change = event => setValues(current => ({ ...current, [event.target.name]: event.target.value }));
  return <form className="module-form student-edit-form" onSubmit={event => { event.preventDefault(); save(values); }}>
    <label>First name<input name="firstName" value={values.firstName} onChange={change} required/></label><label>Last name<input name="lastName" value={values.lastName} onChange={change} required/></label><label>Secondary class<select name="className" value={values.className} onChange={change} required><option value="" disabled>Select class</option>{values.className && !['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'].includes(values.className) && <option value={values.className}>{values.className} (other school level)</option>}{['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'].map(name => <option key={name}>{name}</option>)}</select></label><label>Academic session<input name="academicSession" value={values.academicSession} onChange={change} required placeholder="2026/2027"/></label><label>Date of birth<input name="dateOfBirth" type="date" value={values.dateOfBirth} onChange={change}/></label><label>Guardian name<input name="guardianName" value={values.guardianName} onChange={change}/></label><label>Guardian email<input name="guardianEmail" type="email" value={values.guardianEmail} onChange={change}/></label><label>Guardian phone<input name="guardianPhone" value={values.guardianPhone} onChange={change}/></label><label>Previous school<input name="previousSchool" value={values.previousSchool} onChange={change}/></label><div className="request-actions"><button className="button button-blue" type="submit">Save profile</button><button className="button button-outline" type="button" onClick={() => assignClass(values.className)}>Assign Class</button><button className="button button-outline" type="button" onClick={cancel}>Cancel</button></div>
  </form>;
}
function LinkStudentAccount({ accounts, link, cancel }) {
  const [accountId, setAccountId] = useState('');
  return <form className="student-link-account" onSubmit={event => { event.preventDefault(); if (accountId) link(accountId); }}><label>Existing unlinked student portal account<select value={accountId} onChange={event => setAccountId(event.target.value)} required><option value="" disabled>Select account to link</option>{accounts.map(account => <option key={account._id} value={account._id}>{account.name} · {account.email}</option>)}</select></label><div className="request-actions"><button className="button button-blue" disabled={!accountId} type="submit">Link account</button><button className="button button-outline" type="button" onClick={cancel}>Cancel</button></div></form>;
}
function Subjects({ records, teachers, admin, submit, assignTeachers, updateSubject, deleteSubject, submitting }) {
  const [editing, setEditing] = useState(null);
  return <>
    {admin && <Panel><h3 className="module-form-title"><Plus size={17}/> Add a subject</h3><form className="module-form" onSubmit={event => submit(event, '/subjects')}>
      <label>Subject name<input name="name" required/></label><label>Subject code<input name="code" required placeholder="MAT-04"/></label><label>Class<input name="className" required placeholder="Primary 4"/></label><label>Description<input name="description" placeholder="Optional overview"/></label><button className="button button-blue" disabled={submitting}>Create subject</button>
    </form></Panel>}
    <Panel><div className="module-panel-heading"><h3>Subjects & courses</h3><span>{records.length} subjects</span></div>{records.length ? <Table headers={['SUBJECT', 'CODE', 'CLASS', admin ? 'ASSIGN TEACHERS' : 'TEACHER', ...(admin ? ['MANAGE'] : [])]}>
      {records.map(subject => <React.Fragment key={subject._id}><tr><td><b>{subject.name}</b>{subject.description && <small className="table-subtext">{subject.description}</small>}</td><td>{subject.code}</td><td>{subjectClassLabel(subject)}</td><td>{admin ? <form className="teacher-assignment" onSubmit={event => assignTeachers(event, subject._id)}><select multiple size="2" aria-label={`Teachers assigned to ${subject.name}`} defaultValue={subject.teachers?.map(person => person._id) || []}>{teachers.map(person => <option key={person._id} value={person._id}>{person.name}</option>)}</select><button className="button button-outline" type="submit">Save</button></form> : subject.teachers?.map(person => person.name).join(', ') || 'To be assigned'}</td>{admin && <td><div className="request-actions"><button className="button button-outline" type="button" onClick={() => setEditing(editing?._id === subject._id ? null : subject)}>{editing?._id === subject._id ? 'Cancel' : 'Edit'}</button><button className="button button-outline" type="button" onClick={() => deleteSubject(subject)}>Remove</button></div></td>}</tr>{admin && editing?._id === subject._id && <tr><td colSpan="5"><SubjectEditForm subject={subject} save={values => { updateSubject(subject._id, values); setEditing(null); }} cancel={() => setEditing(null)}/></td></tr>}</React.Fragment>)}
    </Table> : <Empty>No subjects are assigned or registered yet.</Empty>}</Panel>
  </>;
}
function SubjectEditForm({ subject, save, cancel }) {
  const [values, setValues] = useState({ name: subject.name, code: subject.code, className: subject.className, description: subject.description || '' });
  const change = event => setValues(current => ({ ...current, [event.target.name]: event.target.value }));
  return <form className="module-form" onSubmit={event => { event.preventDefault(); save(values); }}>
    <label>Subject<input name="name" value={values.name} onChange={change} required/></label><label>Code<input name="code" value={values.code} onChange={change} required/></label><label>Class<input name="className" value={values.className} onChange={change} required/></label><label>Description<input name="description" value={values.description} onChange={change}/></label><div className="request-actions"><button className="button button-blue" type="submit">Save changes</button><button className="button button-outline" type="button" onClick={cancel}>Cancel</button></div>
  </form>;
}
function Results({ records, students, subjects, role, submit, submitting, publish }) {
  const canEnter = role === 'administrator' || role === 'teacher';
  return <>
    {canEnter && <Panel><h3 className="module-form-title"><Plus size={17}/> Enter assessment scores</h3><form className="module-form" onSubmit={event => submit(event, '/results')}>
      <label>Student<select name="student" required defaultValue=""><option value="" disabled>Select student</option>{students.map(student => <option key={student._id} value={student._id}>{student.firstName} {student.lastName} · {student.admissionNumber}</option>)}</select></label>
      <label>Subject<select name="subject" required defaultValue=""><option value="" disabled>Select subject</option>{subjects.map(subject => <option key={subject._id} value={subject._id}>{subject.name} · {subject.className}</option>)}</select></label>
      <label>Session<input name="session" required placeholder="2025/2026"/></label><label>Term<select name="term" required defaultValue=""><option value="" disabled>Select term</option><option>First term</option><option>Second term</option><option>Third term</option></select></label>
      <label>Continuous assessment (0–40)<input name="caScore" type="number" min="0" max="40" step="0.5" required/></label><label>Examination (0–60)<input name="examScore" type="number" min="0" max="60" step="0.5" required/></label><button className="button button-blue" disabled={submitting}>Save result</button>
    </form></Panel>}
    <Panel><div className="module-panel-heading"><h3>Academic results</h3><button className="button button-outline" onClick={() => window.print()} type="button"><Printer size={15}/> Print</button></div>{records.length ? <Table headers={['STUDENT', 'SUBJECT', 'SESSION / TERM', 'CA', 'EXAM', 'TOTAL / GRADE', 'STATUS']}>
      {records.map(result => { const total = Number(result.caScore) + Number(result.examScore); return <tr key={result._id}><td>{result.student ? `${result.student.firstName} ${result.student.lastName}` : 'My result'}</td><td>{result.subject?.name || '—'}</td><td>{result.session} · {result.term}</td><td>{result.caScore}</td><td>{result.examScore}</td><td><b>{total}% · {grade(total)}</b></td><td>{role === 'administrator' ? <button className={`status-pill ${result.published ? 'paid' : 'partial'}`} onClick={() => publish(result)}>{result.published ? 'Published' : 'Publish'}</button> : <span className={`status-pill ${result.published ? 'paid' : 'partial'}`}>{result.published ? 'Published' : 'Draft'}</span>}</td></tr>; })}
    </Table> : <Empty>Results will appear here when available.</Empty>}</Panel>
  </>;
}
function Fees({ records, payments, students, role, submit, submitting, pay }) {
  const admin = role === 'administrator';
  return <>
    {admin && <Panel><h3 className="module-form-title"><Plus size={17}/> Create a fee record</h3><form className="module-form" onSubmit={event => submit(event, '/fees')}>
      <label>Student<select name="student" required defaultValue=""><option value="" disabled>Select student</option>{students.map(student => <option key={student._id} value={student._id}>{student.firstName} {student.lastName} · {student.admissionNumber}</option>)}</select></label>
      <label>Category<input name="category" required placeholder="Tuition"/></label><label>Academic session<input name="session" required placeholder="2025/2026"/></label><label>Term<input name="term" required placeholder="First term"/></label><label>Amount due (NGN)<input name="amountDue" type="number" min="1" step="1" required/></label><button className="button button-blue" disabled={submitting}>Create fee</button>
    </form></Panel>}
    <Panel><div className="module-panel-heading"><h3>Fee statements</h3><button className="button button-outline" onClick={() => window.print()} type="button"><Printer size={15}/> Print statement</button></div>{records.length ? <Table headers={['STUDENT', 'CATEGORY', 'SESSION / TERM', 'AMOUNT DUE', 'PAID', 'BALANCE', 'STATUS', ...(admin ? [] : ['ACTION'])]}>
      {records.map(fee => { const remaining = Math.max(fee.amountDue - fee.amountPaid, 0); const status = remaining === 0 ? 'Paid' : fee.amountPaid > 0 ? 'Partially paid' : 'Unpaid'; return <tr key={fee._id}><td>{fee.student ? `${fee.student.firstName} ${fee.student.lastName}` : 'My account'}</td><td>{fee.category}</td><td>{fee.session} · {fee.term}</td><td>{money(fee.amountDue)}</td><td>{money(fee.amountPaid)}</td><td>{money(remaining)}</td><td><span className={`status-pill ${remaining === 0 ? 'paid' : fee.amountPaid > 0 ? 'partial' : 'unpaid'}`}>{status}</span></td>{!admin && <td>{remaining > 0 ? <button className="button button-blue button-small" onClick={() => pay(fee)} type="button">Pay securely <ArrowRight size={13}/></button> : <Check size={17}/>}</td>}</tr>; })}
    </Table> : <Empty>No fee records are linked to your account.</Empty>}</Panel>
    <Panel><div className="module-panel-heading"><h3>Payment history</h3><span>{payments.length} payments</span></div>{payments.length ? <Table headers={['REFERENCE', 'DATE', 'AMOUNT', 'STATUS', 'RECEIPT']}>
      {payments.map(payment => <tr key={payment._id}><td>{payment.reference}</td><td>{new Date(payment.createdAt).toLocaleDateString()}</td><td>{money(payment.amount)}</td><td><span className={`status-pill ${payment.status === 'success' ? 'paid' : payment.status === 'failed' ? 'unpaid' : 'partial'}`}>{payment.status}</span></td><td>{payment.status === 'success' && <button className="icon-button" type="button" title="Print receipt" onClick={() => window.print()}><ArrowDownToLine size={16}/></button>}</td></tr>)}
    </Table> : <Empty>Verified payments will appear here once they have been processed.</Empty>}</Panel>
  </>;
}
function Announcements({ records, admin, submit, submitting }) {
  return <>
    {admin && <Panel><h3 className="module-form-title"><Plus size={17}/> Post an announcement</h3><form className="module-form" onSubmit={event => submit(event, '/announcements', form => ({ ...form, audience: form.audience ? [form.audience] : ['student', 'parent', 'teacher'], publish: true }))}>
      <label>Title<input name="title" required/></label><label>Audience<select name="audience"><option value="">All school community</option><option value="student">Students</option><option value="parent">Parents</option><option value="teacher">Teachers</option></select></label><label className="form-wide">Announcement<textarea name="body" required rows="3"/></label><button className="button button-blue" disabled={submitting}>Publish announcement</button>
    </form></Panel>}
    <Panel><div className="module-panel-heading"><h3>School announcements</h3><span>{records.length} notices</span></div>{records.length ? <div className="module-announcements">{records.map(item => <article key={item._id}><span><Bell size={17}/></span><div><h4>{item.title}</h4><p>{item.body}</p><small>{item.publishedAt ? new Date(item.publishedAt).toLocaleString() : 'Draft'} · {item.audience?.join(', ') || 'School community'}</small></div></article>)}</div> : <Empty>There are no announcements for your account.</Empty>}</Panel>
  </>;
}
function Attendance({ records, students, admin, submit, submitting }) {
  return <>
    <Panel><h3 className="module-form-title"><ClipboardCheck size={17}/> Record attendance</h3><form className="module-form" onSubmit={event => submit(event, '/attendance')}>
      <label>Student<select name="student" required defaultValue=""><option value="" disabled>Select student</option>{students.map(student => <option key={student._id} value={student._id}>{student.firstName} {student.lastName} · {student.className}</option>)}</select></label>
      <label>Date<input name="date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)}/></label><label>Status<select name="status"><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="excused">Excused</option></select></label><button className="button button-blue" disabled={submitting}>Save attendance</button>
    </form></Panel>
    <Panel><div className="module-panel-heading"><h3>Attendance records</h3><span>{records.length} records</span></div>{records.length ? <Table headers={['STUDENT', 'CLASS', 'DATE', 'STATUS', 'RECORDED BY']}>
      {records.map(record => <tr key={record._id}><td>{record.student ? `${record.student.firstName} ${record.student.lastName}` : '—'}</td><td>{record.student?.className || '—'}</td><td>{new Date(record.date).toLocaleDateString()}</td><td><span className={`status-pill ${record.status === 'present' ? 'paid' : 'partial'}`}>{record.status}</span></td><td>{admin ? record.recordedBy?.name || 'Staff' : 'You'}</td></tr>)}
    </Table> : <Empty>No attendance entries yet.</Empty>}</Panel>
  </>;
}
function Calendar() {
  const dates = [{ date: '15 Sep 2025', title: 'First term begins', category: 'TERM DATE' }, { date: '12 Dec 2025', title: 'First term ends', category: 'TERM DATE' }, { date: '12 Jan 2026', title: 'Second term begins', category: 'TERM DATE' }, { date: '27 Mar 2026', title: 'Second term ends', category: 'TERM DATE' }, { date: '20 Apr 2026', title: 'Third term begins', category: 'TERM DATE' }, { date: '24 Jul 2026', title: 'Academic year ends', category: 'TERM DATE' }];
  return <Panel><div className="module-panel-heading"><h3><CalendarDays size={18}/> 2025–2026 school year</h3><span>Illustrative dates · confirm with the school office</span></div><div className="calendar-events">{dates.map(item => <article key={item.date}><span>{item.date}</span><div><small>{item.category}</small><b>{item.title}</b></div></article>)}</div></Panel>;
}
