import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, BookOpenCheck, CalendarDays, ClipboardList, Download, FileText, GraduationCap, Home, LogOut, MapPin, Menu, Printer, ShieldCheck, UserRound } from 'lucide-react';
import { Brand } from './components/Brand.jsx';
import './admission-portal.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const menu = [
  { name: 'Overview', icon: Home },
  { name: 'My Profile', icon: UserRound },
  { name: 'Application Details', icon: FileText },
  { name: 'Entrance Examination', icon: CalendarDays },
  { name: 'Examination Slip', icon: Download },
  { name: 'Notifications', icon: Bell }
];
const dateLabel = value => value ? new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value)) : 'Not Yet Announced';
const dateTimeLabel = value => value ? new Intl.DateTimeFormat('en-NG', { dateStyle: 'full', timeStyle: 'short' }).format(new Date(value)) : 'Not Yet Announced';

export default function ApplicantDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const [application, setApplication] = useState(null);
  const [active, setActive] = useState('Overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobileMenu, setMobileMenu] = useState(false);
  const token = sessionStorage.getItem('qmsToken');

  useEffect(() => {
    if (!token) { navigate('/portal', { replace: true }); return undefined; }
    let cancelled = false;
    fetch(`${API}/admissions/applicant/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async response => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 401) { sessionStorage.removeItem('qmsToken'); navigate('/portal', { replace: true }); return; }
          throw new Error(result.message || 'Unable to load your application.');
        }
        if (!cancelled) setApplication(result.application);
      })
      .catch(loadError => { if (!cancelled) setError(loadError.message === 'Failed to fetch' ? 'The school application service could not be reached. Please try again.' : loadError.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [navigate, token]);

  const signOut = async () => {
    try { if (token) await fetch(`${API}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }); }
    finally { sessionStorage.removeItem('qmsToken'); navigate('/portal', { replace: true }); }
  };
  if (loading) return <div className="applicant-loading"><span className="spinner"/>Loading your application dashboard…</div>;
  if (error || !application) return <main className="applicant-load-error"><Brand/><h1>Unable to load your dashboard</h1><p>{error || 'No admission application is linked to this account.'}</p><Link className="button button-blue" to="/portal">Return to sign in</Link></main>;

  const fullName = [application.firstName, application.middleName, application.lastName].filter(Boolean).join(' ');
  const examDate = dateLabel(application.examDate);
  return <div className="applicant-dashboard-shell">
    <aside className={`applicant-sidebar${mobileMenu ? ' is-open' : ''}`}>
      <Brand/><div className="applicant-side-caption">APPLICANT DASHBOARD</div>
      <nav aria-label="Applicant navigation">{menu.map(item => <button key={item.name} type="button" className={active === item.name ? 'active' : ''} onClick={() => { setActive(item.name); setMobileMenu(false); }}><item.icon size={17}/>{item.name}</button>)}</nav>
      <div className="applicant-side-bottom"><div className="applicant-number-mini"><span>EXAM NUMBER</span><b>{application.applicantNumber}</b></div><button type="button" onClick={signOut}><LogOut size={17}/> Log out</button></div>
    </aside>
    <main className="applicant-main">
      <header className="applicant-topbar"><button className="applicant-menu-toggle" type="button" aria-label="Toggle navigation" onClick={() => setMobileMenu(open => !open)}><Menu/></button><div><span>Applicant portal</span><b>/ {active}</b></div><span className="applicant-topbar-secure"><ShieldCheck size={15}/> Secure account</span></header>
      <section className="applicant-content">
        {location.state?.welcome && <div className="applicant-welcome-alert"><BookOpenCheck size={18}/><span><b>Application submitted successfully.</b> Your examination number is <strong>{location.state.applicantNumber || application.applicantNumber}</strong>. Save it for future sign-in and examination day.</span></div>}
        <div className="applicant-page-heading"><div><span className="eyebrow">QUEENS MODEL SCHOOL · ADMISSIONS</span><h1>{active === 'Overview' ? `Welcome, ${application.firstName}` : active}</h1><p>Track your admission application and entrance examination information.</p></div><span className={`applicant-status-pill status-${application.status.toLowerCase().replaceAll(' ', '-')}`}>{application.status}</span></div>
        {active === 'Overview' && <Overview application={application} fullName={fullName} setActive={setActive}/>}
        {active === 'My Profile' && <Profile application={application} fullName={fullName}/>}
        {active === 'Application Details' && <ApplicationInfo application={application}/>}
        {active === 'Entrance Examination' && <Examination application={application} examDate={examDate} setActive={setActive}/>}
        {active === 'Examination Slip' && <Slip application={application} fullName={fullName} examDate={examDate}/>}
        {active === 'Notifications' && <Notifications application={application}/>}
      </section>
    </main>
  </div>;
}

function Overview({ application, fullName, setActive }) {
  return <>
    {application.status === 'Admitted' && <AdmissionOffer application={application} fullName={fullName}/>} 
    <section className="applicant-number-banner"><div><span>YOUR APPLICANT / ENTRANCE EXAMINATION NUMBER</span><strong>{application.applicantNumber}</strong><small>Keep this number safe. It is your applicant reference and examination identification number.</small></div><span className="applicant-number-emblem"><GraduationCap size={27}/></span></section>
    <div className="applicant-overview-grid"><article className="applicant-card applicant-overview-card"><div className="applicant-card-heading"><div><span>APPLICATION PROGRESS</span><h2>{application.status}</h2></div><ClipboardList size={20}/></div><div className="applicant-timeline">{(application.statusHistory || []).slice().reverse().slice(0, 4).map((item, index) => <div key={`${item.status}-${item.changedAt || index}`} className="applicant-timeline-item"><i/><div><b>{item.status}</b><small>{dateTimeLabel(item.changedAt)}</small></div></div>)}</div><button className="applicant-text-button" onClick={() => setActive('Notifications')} type="button">View status updates</button></article>
      <article className="applicant-card applicant-overview-card"><div className="applicant-card-heading"><div><span>ENTRANCE EXAMINATION</span><h2>{application.examStatus || 'Not Yet Announced'}</h2></div><CalendarDays size={20}/></div><dl className="applicant-compact-details"><Info label="Date" value={application.examDate ? dateLabel(application.examDate) : 'Not Yet Announced'}/><Info label="Time" value={application.examTime || 'Not Yet Announced'}/><Info label="Venue" value={application.examVenue || 'Not Yet Announced'}/></dl><button className="applicant-text-button" onClick={() => setActive('Entrance Examination')} type="button">View examination details</button></article>
    </div>
    <section className="applicant-card applicant-quick-profile"><div className="applicant-card-heading"><div><span>APPLICANT PROFILE</span><h2>{fullName}</h2></div><button className="applicant-text-button" onClick={() => setActive('My Profile')} type="button">View profile</button></div><div className="applicant-quick-grid"><Info label="Email" value={application.email}/><Info label="Phone" value={application.phone}/><Info label="Class applying for" value={application.classAppliedFor}/><Info label="Application session" value={application.admissionSession}/></div></section>
    <div className="applicant-overview-footer"><ShieldCheck size={17}/><span>Your application is private. Only you and authorized Queens Model School admissions staff can view its details.</span><button type="button" onClick={() => setActive('Examination Slip')}><Download size={15}/> Examination slip</button></div>
  </>;
}
function AdmissionOffer({ application, fullName }) {
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState('');
  const accept = async () => {
    setAccepting(true); setError('');
    try {
      const token = sessionStorage.getItem('qmsToken');
      const response = await fetch(`${API}/admissions/applicant/accept`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || 'Unable to accept this admission offer.');
      window.location.assign('/dashboard');
    } catch (acceptError) { setError(acceptError.message); setAccepting(false); }
  };
  return <section className="applicant-card applicant-welcome-alert"><div><b>CONGRATULATIONS! YOU HAVE BEEN OFFERED ADMISSION.</b><p>{fullName}, your admission into {application.classAdmittedInto || application.classAppliedFor} for {application.admissionSession} has been approved.</p></div><div className="applicant-detail-grid"><Info label="Applicant number" value={application.applicantNumber}/><Info label="Student registration number" value={application.studentRegistrationNumber}/><Info label="Admission approval date" value={dateLabel(application.admissionApprovalDate)}/><Info label="Acceptance deadline" value={dateLabel(application.acceptanceDeadline)}/></div>{error && <p className="login-error">{error}</p>}<div className="admissions-detail-actions"><button className="button button-blue" type="button" onClick={accept} disabled={accepting || application.admissionAccepted}>{application.admissionAccepted ? 'Admission accepted' : accepting ? 'Accepting…' : 'Accept Admission'}</button><button className="button button-outline" type="button" onClick={() => window.print()}><Printer size={15}/> Print admission offer</button></div><p className="applicant-information-note">Acceptance confirms your offer and activates your student portal. Keep this page or print it as your admission offer letter.</p></section>;
}
function Profile({ application, fullName }) {
  return <section className="applicant-card"><div className="applicant-card-heading"><div><span>PERSONAL DETAILS</span><h2>{fullName}</h2></div><UserRound size={20}/></div><div className="applicant-detail-grid"><Info label="Applicant number" value={application.applicantNumber}/><Info label="Email address" value={application.email}/><Info label="Phone number" value={application.phone}/><Info label="Gender" value={application.gender}/><Info label="Date of birth" value={dateLabel(application.dateOfBirth)}/><Info label="Parent / guardian" value={application.guardianName}/><Info label="Guardian phone" value={application.guardianPhone}/><Info label="Guardian email" value={application.guardianEmail || 'Not provided'}/><Info label="State of origin" value={application.stateOfOrigin}/><Info label="Local government area" value={application.lga}/><Info label="Residential address" value={application.homeAddress} wide/></div></section>;
}
function ApplicationInfo({ application }) {
  return <section className="applicant-card"><div className="applicant-card-heading"><div><span>APPLICATION RECORD</span><h2>Admission application</h2></div><FileText size={20}/></div><div className="applicant-detail-grid"><Info label="Application number" value={application.applicantNumber}/><Info label="Applicant number" value={application.applicantNumber}/><Info label="Application date" value={dateLabel(application.createdAt)}/><Info label="Admission session" value={application.admissionSession}/><Info label="Class applying for" value={application.classAppliedFor}/><Info label="Application status" value={application.status}/></div><div className="applicant-information-note">Your application details are saved securely. Contact the school office if any submitted information needs correction.</div></section>;
}
function Examination({ application, examDate, setActive }) {
  const detailsPublished = Boolean(application.examDate || application.examTime || application.examVenue);
  return <section className="applicant-card applicant-examination-card"><div className="applicant-card-heading"><div><span>ENTRANCE EXAMINATION</span><h2>{application.examStatus || 'Not Yet Announced'}</h2></div><CalendarDays size={20}/></div><p className="applicant-card-intro">Your entrance examination number is your applicant number. Present this number or your printed examination slip at the school on the examination day.</p><div className="applicant-exam-number"><span>ENTRANCE EXAMINATION NUMBER</span><strong>{application.applicantNumber}</strong></div><div className="applicant-detail-grid"><Info label="Examination date" value={application.examDate ? examDate : 'Not Yet Announced'}/><Info label="Examination time" value={application.examTime || 'Not Yet Announced'}/><Info label="Examination venue" value={application.examVenue || 'Not Yet Announced'} wide={!application.examDate}/><Info label="Examination instructions" value={application.examInstructions || 'Not Yet Announced'} wide/></div>{!detailsPublished && <div className="applicant-information-note">Examination date, time and venue have not yet been announced. Check your dashboard again for updates.</div>}<button className="button button-blue" type="button" onClick={() => setActive('Examination Slip')}><Download size={16}/> Open examination slip</button></section>;
}
function Slip({ application, fullName, examDate }) {
  return <section className="applicant-slip-section"><div className="applicant-slip-toolbar"><div><span className="eyebrow">EXAMINATION IDENTIFICATION</span><h2>Entrance examination slip</h2><p>Print this slip or save it as a PDF, and present it on the examination day.</p></div><button className="button button-blue" type="button" onClick={() => window.print()}><Printer size={16}/> Print / download slip</button></div><article className="applicant-slip-card">
    <div className="applicant-slip-school"><Brand/><div><b>ENTRANCE EXAMINATION</b><span>OFFICIAL APPLICANT IDENTIFICATION SLIP</span></div></div>
    <div className="applicant-slip-rule"/>
    <div className="applicant-slip-body">{application.photoUrl && <img className="applicant-slip-photo" src={application.photoUrl} alt={`${fullName} applicant photograph`}/>}<div className="applicant-slip-person"><span>APPLICANT FULL NAME</span><h2>{fullName}</h2><div className="applicant-slip-number-label">ENTRANCE EXAMINATION NUMBER</div><strong className="applicant-slip-number">{application.applicantNumber}</strong></div></div>
    <div className="applicant-slip-grid"><Info label="Applicant number" value={application.applicantNumber}/><Info label="Class applied for" value={application.classAppliedFor}/><Info label="Examination date" value={application.examDate ? examDate : 'Not Yet Announced'}/><Info label="Examination time" value={application.examTime || 'Not Yet Announced'}/><Info label="Examination venue" value={application.examVenue || 'Not Yet Announced'} wide/></div>
    <div className="applicant-slip-instructions"><b>IMPORTANT INSTRUCTIONS</b><p>{application.examInstructions || 'Examination instructions have not yet been announced. Please check your applicant dashboard for updates.'}</p><p>Bring this slip or present your entrance examination number at Queens Model School on the examination day.</p></div>
    <div className="applicant-slip-footer"><span>Queens Model School · Admissions Office</span><span>Application date: {dateLabel(application.createdAt)}</span></div>
  </article></section>;
}
function Notifications({ application }) {
  const history = (application.statusHistory || []).slice().reverse();
  return <section className="applicant-card"><div className="applicant-card-heading"><div><span>APPLICATION UPDATES</span><h2>Notifications</h2></div><Bell size={20}/></div>{history.length ? <div className="applicant-notification-list">{history.map((item, index) => <article key={`${item.status}-${item.changedAt || index}`}><span className="applicant-notification-icon"><Bell size={16}/></span><div><b>Application status: {item.status}</b><p>{item.note || 'Your application status was updated by the admissions office.'}</p><small>{dateTimeLabel(item.changedAt)}</small></div></article>)}</div> : <p className="applicant-card-intro">No application notifications yet.</p>}</section>;
}
function Info({ label, value, wide = false }) { return <div className={`applicant-info${wide ? ' info-wide' : ''}`}><span>{label}</span><b>{value || '—'}</b></div>; }
