import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowDownLeft, ArrowRight, Bell, BookOpen, CalendarDays, CheckCircle2, ChevronDown, CircleDollarSign, ClipboardList, GraduationCap, LayoutDashboard, LogOut, Menu, Settings, Shield, Users, Wallet } from 'lucide-react';
import { Brand } from './components/Brand.jsx';
import DashboardModules from './DashboardModules.jsx';
import AccessRequestsDashboard from './AccessRequestsDashboard.jsx';
import SubjectRegistration from './SubjectRegistration.jsx';
import { ParentDashboard, StaffDashboard, StudentDashboard } from './RoleDashboards.jsx';
import './dashboard.css';
import './dashboard-enhancements.css';
import './registration-dashboard.css';
import './admin-dashboard.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const money = value => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value || 0);
const roleNames = { super_admin: 'Super Admin', administrator: 'Administrator', teacher: 'Teacher', student: 'Student', parent: 'Parent' };
const portalMenu = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Students', icon: Users, roles: ['administrator', 'teacher'] },
  { label: 'User accounts', icon: Shield, roles: ['administrator'] },
  { label: 'Access requests', icon: ClipboardList, roles: ['administrator'] },
  { label: 'Subject Registration', icon: BookOpen, roles: ['administrator', 'student'] },
  { label: 'Subjects', icon: BookOpen },
  { label: 'Results', icon: ClipboardList },
  { label: 'Fees & payments', icon: Wallet, roles: ['administrator', 'student', 'parent'] },
  { label: 'Attendance', icon: CheckCircle2, roles: ['administrator', 'teacher'] },
  { label: 'Announcements', icon: Bell },
  { label: 'Calendar', icon: CalendarDays }
];
const adminMenu = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Access requests', icon: ClipboardList, roles: ['administrator', 'super_admin'] },
  { label: 'Admission Applications', icon: GraduationCap, roles: ['administrator', 'super_admin'] },
  { label: 'Student Management', icon: Users },
  { label: 'Teacher Management', icon: GraduationCap },
  { label: 'Parent Management', icon: Users },
  { label: 'Class Management', icon: BookOpen },
  { label: 'Subject Management', icon: BookOpen },
  { label: 'Subject Registration', icon: ClipboardList },
  { label: 'Academic Results', icon: ClipboardList },
  { label: 'Attendance Management', icon: CheckCircle2 },
  { label: 'School Fees and Payments', icon: Wallet },
  { label: 'Announcements', icon: Bell },
  { label: 'Academic Sessions and Terms', icon: CalendarDays },
  { label: 'User and Role Management', icon: Shield, roles: ['super_admin'] },
  { label: 'System Settings', icon: Settings }
];

export default function Dashboard({ adminOnly = false }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [summary, setSummary] = useState(null);
  const [accountRequests, setAccountRequests] = useState(null);
  const [pendingAccessRequests, setPendingAccessRequests] = useState(0);
  const [accessRequestStatus, setAccessRequestStatus] = useState('loading');
  const [accessRequestError, setAccessRequestError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(() => {
    const query = new URLSearchParams(window.location.search);
    return query.has('reference') || query.has('trxref') ? 'Fees & payments' : 'Overview';
  });
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem('qmsToken');
    let cancelled = false;
    if (!token) { navigate(adminOnly ? '/admin/login' : '/portal', { replace: true }); return undefined; }
    const headers = { Authorization: `Bearer ${token}` };
    (async () => {
      try {
        const userResponse = await fetch(`${API}/auth/me`, { headers });
        if (userResponse.status === 401) { sessionStorage.removeItem('qmsToken'); navigate(adminOnly ? '/admin/login' : '/portal', { replace: true }); return; }
        if (!userResponse.ok) throw new Error('Unable to verify your account. Please try again.');
        const userData = await userResponse.json();
        const isAdmin = ['administrator', 'super_admin'].includes(userData.user?.role);
        if (adminOnly && !isAdmin) { navigate('/dashboard', { replace: true }); return; }
        const summaryResponse = await fetch(`${API}/dashboard/summary`, { headers });
        if (!summaryResponse.ok) throw new Error('Your account is signed in, but the dashboard data could not be loaded. Please try again.');
        const summaryData = await summaryResponse.json();
        if (cancelled) return;
        setUser(userData.user);
        setSummary(summaryData);
        if (isAdmin) {
          try {
            const requestsResponse = await fetch(`${API}/account-requests`, { headers });
            const requests = await requestsResponse.json().catch(() => ({}));
            if (!requestsResponse.ok) throw new Error(requests.message || `Request service returned ${requestsResponse.status}.`);
            if (!Array.isArray(requests)) throw new Error('The access-request service returned an unexpected response.');
            if (!cancelled) {
              setAccountRequests(requests);
              setPendingAccessRequests(requests.filter(request => ['new', 'reviewed'].includes(request.status)).length);
              setAccessRequestStatus('loaded');
              setAccessRequestError('');
            }
          } catch (requestError) {
            if (!cancelled) {
              setAccessRequestStatus('failed');
              setAccessRequestError(requestError.message === 'Failed to fetch' ? 'The school API could not be reached.' : requestError.message);
            }
          }
        }
      } catch (loadError) {
        if (!cancelled) setError(loadError.message === 'Failed to fetch' ? 'The school portal is unavailable. Check that the API is running, then try again.' : loadError.message);
      } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [adminOnly, navigate]);

  const signOut = async () => {
    const token = sessionStorage.getItem('qmsToken');
    try { if (token) await fetch(`${API}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }); }
    finally { sessionStorage.removeItem('qmsToken'); navigate(adminOnly ? '/admin/login' : '/portal', { replace: true }); }
  };
  if (loading) return <div className="dash-loading"><span className="spinner"/>Loading your school dashboard…</div>;
  if (error) return <div className="dash-error"><Shield/><h2>Unable to load your dashboard</h2><p>{error}</p><Link className="button button-blue" to="/portal">Return to sign in</Link></div>;

  const role = user?.role;
  const isAdmin = ['administrator', 'super_admin'].includes(role);
  const visible = (isAdmin ? adminMenu : portalMenu).filter(item => !item.roles || item.roles.includes(role));
  return <div className="dashboard">
    <aside className={`dash-sidebar ${mobileMenu ? 'show' : ''}`}>
      <div className="dash-brand"><Brand/></div><div className="dash-side-label">SCHOOL PORTAL</div>
      <nav>{visible.map(item => <button key={item.label} className={active === item.label ? 'selected' : ''} onClick={() => { setActive(item.label); setMobileMenu(false); }}><item.icon size={17}/>{item.label}{item.label === 'Access requests' && pendingAccessRequests > 0 && <i>{pendingAccessRequests}</i>}</button>)}</nav>
      <div className="dash-sidebar-bottom"><button type="button" onClick={signOut}><LogOut size={17}/> Sign out</button><div className="school-mini"><span>Q</span><p><b>Queens Model School</b><small>2025 – 2026 academic year</small></p></div></div>
    </aside>
    <main className="dash-main">
      <header className="dash-header"><button className="dash-mobile-toggle" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle navigation"><Menu/></button><div><span>School portal</span><b>/ {active}</b></div><div className="dash-header-actions"><button aria-label="View school announcements" className="dash-bell" onClick={() => setActive('Announcements')}><Bell size={17}/>{summary?.announcements?.length > 0 && <i aria-label={`${summary.announcements.length} announcements`}/>}</button><div className="dash-user"><span>{user?.name?.split(' ').map(part => part[0]).slice(0, 2).join('')}</span><div><b>{user?.name}</b><small>{roleNames[role]}</small></div><ChevronDown size={14}/></div></div></header>
      <section className="dash-content">
        {active === 'Overview' && isAdmin && <div className="dash-welcome"><div><div className="eyebrow">QUEENS MODEL SCHOOL · ADMINISTRATION</div><h1>{`${new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening'}, ${user?.name?.split(' ')[0]}`}<span>.</span></h1><p>Here’s what’s happening across your school today.</p></div><button className="button button-blue" onClick={() => setActive('Student Management')}>Add a student <ArrowRight size={15}/></button></div>}
        {active === 'Overview' ? isAdmin ? <AdminPanel data={summary} pendingAccessRequests={pendingAccessRequests} accessRequestStatus={accessRequestStatus} accessRequestError={accessRequestError} onNavigate={setActive}/> : role === 'student' ? <StudentDashboard data={summary} user={user} onNavigate={setActive} registrationCard={<SubjectRegistrationCard profile={summary?.studentProfiles?.[0]} onNavigate={setActive}/>}/> : role === 'parent' ? <ParentDashboard data={summary} user={user} onNavigate={setActive}/> : <StaffDashboard data={summary} user={user} onNavigate={setActive}/> : active === 'Subject Registration' ? <SubjectRegistration user={user}/> : active === 'Access requests' ? <AccessRequestsDashboard onNavigate={setActive} onRequestsChange={requests => { setAccountRequests(requests); setPendingAccessRequests(requests.filter(request => ['new', 'reviewed'].includes(request.status)).length); }}/> : <DashboardModules active={active} user={user} initialAccessRequests={accountRequests}/>}
      </section>
    </main>
  </div>;
}

function AdminPanel({ data, pendingAccessRequests, accessRequestStatus, accessRequestError, onNavigate }) {
  const due = data?.fees?.due || 0;
  const paid = data?.fees?.paid || 0;
  return <>
    <div className="admin-overview-heading"><div><span className="admin-overview-kicker">ADMINISTRATOR OVERVIEW</span><h2>Your school at a glance</h2><p>Monitor daily operations and jump straight into the work that needs you.</p></div><div className="admin-date-chip"><CalendarDays size={16}/><span>{new Intl.DateTimeFormat('en-NG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</span></div></div>
    <div className="admin-work-queue"><div className="admin-queue-copy"><span className="admin-queue-icon"><ClipboardList size={18}/></span><div><b>Administrator action centre</b><span aria-live="polite">{accessRequestStatus === 'loading' ? 'Checking portal access requests…' : accessRequestStatus === 'failed' ? `Could not load requests: ${accessRequestError}` : pendingAccessRequests ? 'There are requests waiting for identity review.' : 'You’re all caught up on portal access requests.'}</span></div></div><div className="admin-queue-actions"><span className={pendingAccessRequests ? 'admin-queue-count is-pending' : 'admin-queue-count'}>{accessRequestStatus === 'loading' ? 'Checking…' : accessRequestStatus === 'failed' ? 'Unavailable' : `${pendingAccessRequests} pending`}</span><button type="button" onClick={() => onNavigate('Access requests')}>Review requests <ArrowRight size={14}/></button></div></div>
    <div className="dash-stats"><Stat icon={GraduationCap} label="Total students" value={data?.students ?? '—'} change="Active student profiles" tint="blue"/><Stat icon={Users} label="Total teachers" value={data?.teachers ?? '—'} change="Active teacher accounts" tint="gold"/><Stat icon={BookOpen} label="Total classes" value={data?.classes ?? '—'} change="Classes represented by students" tint="green"/><Stat icon={BookOpen} label="Total subjects" value={data?.subjects ?? '—'} change="Registered subject records" tint="purple"/><Stat icon={ClipboardList} label="Student registrations" value={data?.registrations ?? '—'} change="Subject registration records" tint="blue"/><Stat icon={CircleDollarSign} label="Fee payments" value={data?.payments?.count ?? '—'} change={money(data?.payments?.amount)} tint="green"/><Stat icon={Wallet} label="Outstanding fees" value={money(Math.max(due - paid, 0))} change={`${money(paid)} collected`} tint="gold"/></div>
    <div className="dash-panels"><section className="dash-panel students-panel"><div className="panel-heading"><div><h2>Recent registrations</h2><p>Latest students added to the school</p></div><button onClick={() => onNavigate('Students')}>View all <ArrowRight size={14}/></button></div>{data?.recentStudents?.length ? <div className="table-wrap"><table><thead><tr><th>STUDENT</th><th>ADMISSION NO.</th><th>CLASS</th><th>STATUS</th></tr></thead><tbody>{data.recentStudents.map(student => <tr key={student._id}><td><span className="student-avatar">{student.firstName?.[0]}{student.lastName?.[0]}</span><b>{student.firstName} {student.lastName}</b></td><td>{student.admissionNumber}</td><td>{student.className}</td><td><span className="status-pill">Active</span></td></tr>)}</tbody></table></div> : <EmptyState text="Student registrations will appear here once connected records are available."/>}</section>
      <section className="dash-panel activity-panel"><div className="panel-heading"><div><h2>Recent activity</h2><p>Important school updates</p></div><span>ACTIVITY LOG</span></div>{data?.activities?.length ? data.activities.map(activity => <div className="activity-row" key={activity._id}><span className="activity-dot"><Activity size={14}/></span><p><b>{activity.actor?.name || 'School administrator'}</b><span>{activity.action.replaceAll('.', ' ')} {activity.entity?.toLowerCase()}</span><small>{new Date(activity.createdAt).toLocaleDateString()}</small></p></div>) : <EmptyState text="Administrative actions will be recorded here."/>}</section></div>
    <div className="dash-bottom-grid"><section className="dash-panel fee-overview"><div className="panel-heading"><div><h2>Fees overview</h2><p>Current school-wide collection</p></div><span className="term-chip">2025 / 26</span></div><div className="fee-amount">{money(paid)} <small>collected</small></div><div className="fee-progress"><span style={{ width: `${due ? Math.min(paid / due * 100, 100) : 0}%` }}/></div><div className="fee-legend"><span><i/> Collected <b>{money(paid)}</b></span><span><i/> Outstanding <b>{money(Math.max(due - paid, 0))}</b></span></div></section>
      <section className="dash-panel quick-actions"><div className="panel-heading"><div><h2>Quick actions</h2><p>Common administration tasks</p></div></div><div className="action-grid"><button onClick={() => onNavigate('Students')}><span><Users/></span>Add student<ArrowRight/></button><button onClick={() => onNavigate('Subject Registration')}><span><BookOpen/></span>Review subject registrations<ArrowRight/></button><button onClick={() => onNavigate('Fees & payments')}><span><Wallet/></span>Manage fees<ArrowRight/></button><button onClick={() => onNavigate('Results')}><span><ClipboardList/></span>Manage results<ArrowRight/></button><button onClick={() => onNavigate('Announcements')}><span><Bell/></span>Post announcement<ArrowRight/></button></div></section></div>
  </>;
}

function SubjectRegistrationCard({ profile, onNavigate }) {
  const [registration, setRegistration] = useState(null);
  const [session, setSession] = useState(null);
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const token = sessionStorage.getItem('qmsToken');
    const headers = { Authorization: `Bearer ${token}` };
    Promise.all([fetch(`${API}/subject-registration/mine`, { headers }), fetch(`${API}/subject-registration/configuration`, { headers })])
      .then(async ([mineResponse, configResponse]) => {
        const mine = mineResponse.ok ? await mineResponse.json() : null;
        const config = configResponse.ok ? await configResponse.json() : null;
        setRegistration(mine?.registration || null);
        const selectedSession = mine?.registration?.academicSession || config?.sessions?.find(item => item.active) || null;
        setSession(selectedSession);
        setRegistrationOpen(Boolean(selectedSession?.active !== false && (!selectedSession?.registrationOpens || new Date() >= new Date(selectedSession.registrationOpens)) && (!selectedSession?.registrationCloses || new Date() <= new Date(selectedSession.registrationCloses))));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  const stateNames = { pending_submission: 'Pending Submission', submitted: 'Submitted', approved: 'Approved', rejected: 'Rejected' };
  const className = registration?.className || profile?.className || 'Your assigned class';
  const level = registration?.academicLevel || (className.startsWith('JSS') ? 'junior' : className.startsWith('SS') ? 'senior' : '');
  const canEdit = registration?.status !== 'approved' && registrationOpen;
  return <section className="dash-panel registration-dashboard-card"><div className="registration-card-icon"><BookOpen size={19}/></div><div className="registration-card-main"><div className="panel-heading"><div><h2>Subject registration</h2><p>{loading ? 'Checking your registration…' : stateNames[registration?.status] || 'Not Started'}</p></div><span className={`status-pill ${registration?.status === 'approved' ? 'paid' : registration?.status === 'rejected' ? 'unpaid' : registration?.status === 'submitted' ? 'partial' : ''}`}>{loading ? 'Loading' : stateNames[registration?.status] || 'Not Started'}</span></div><div className="registration-card-meta"><span><b>{registration?.subjects?.length || 0}</b> subjects registered</span><span>{session?.session || 'Current session'}{session?.term ? ` · ${session.term}` : ''}</span><span>{className}{level === 'junior' ? ' · Junior Secondary' : level === 'senior' ? ' · Senior Secondary' : ''}</span></div><div className="registration-card-actions"><button className="button button-outline" type="button" onClick={() => onNavigate('Subject Registration')}>View registered subjects</button>{canEdit && <button className="button button-blue" type="button" onClick={() => onNavigate('Subject Registration')}>{registration ? 'Edit registration' : 'Start registration'} <ArrowRight size={14}/></button>}</div></div></section>;
}

function Stat({ icon: Icon, label, value, change, tint }) { return <article className="dash-stat"><span className={`stat-icon ${tint}`}><Icon size={18}/></span><p>{label}</p><strong>{value}</strong><small>{change}</small></article>; }
function EmptyState({ text }) { return <div className="dash-empty"><span><ArrowDownLeft size={17}/></span>{text}</div>; }
