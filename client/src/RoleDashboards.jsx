import React from 'react';
import { ArrowRight, Bell, BookOpen, CalendarDays, CheckCircle2, ClipboardList, GraduationCap, Users, Wallet } from 'lucide-react';
import './role-dashboards.css';

const money = value => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value || 0);
const firstName = user => user?.name?.trim().split(/\s+/)[0] || 'there';

export function StudentDashboard({ data, user, onNavigate, registrationCard }) {
  const profile = data?.studentProfiles?.[0];
  const results = data?.results || [];
  const fees = data?.fees || [];
  const balance = fees.reduce((total, fee) => total + Math.max((fee.amountDue || 0) - (fee.amountPaid || 0), 0), 0);
  const average = results.length ? Math.round(results.reduce((total, result) => total + Number(result.caScore || 0) + Number(result.examScore || 0), 0) / results.length) : null;

  return <div className="role-dashboard student-dashboard">
    <RoleHero eyebrow="STUDENT LEARNING SPACE" title={`Your learning journey, ${firstName(user)}`} description="Keep track of your classes, results and the next steps in your school year." icon={GraduationCap} />
    {registrationCard}
    <div className="role-stat-grid">
      <RoleStat icon={BookOpen} label="My subjects" value={data?.subjects?.length ?? 0} note="Available for your class" tone="blue" />
      <RoleStat icon={ClipboardList} label="Published results" value={results.length} note="Ready to review" tone="green" />
      <RoleStat icon={CheckCircle2} label="Results average" value={average === null ? '—' : `${average}%`} note="Across published results" tone="gold" />
      <RoleStat icon={Wallet} label="Fee balance" value={money(balance)} note={balance ? 'Outstanding balance' : 'No balance due'} tone="purple" />
    </div>
    <div className="role-dashboard-grid">
      <section className="dash-panel role-panel">
        <PanelHeading title="My academic results" subtitle="Your latest published scores" action="View results" onAction={() => onNavigate('Results')} />
        {results.length ? <div className="table-wrap"><table><thead><tr><th>SUBJECT</th><th>SESSION</th><th>TERM</th><th>SCORE</th></tr></thead><tbody>{results.slice(0, 5).map(result => <tr key={result._id}><td><b>{result.subject?.name || 'Subject'}</b></td><td>{result.session}</td><td>{result.term}</td><td><span className="score-pill">{Number(result.caScore || 0) + Number(result.examScore || 0)}%</span></td></tr>)}</tbody></table></div> : <EmptyState>Published results will appear here when available.</EmptyState>}
      </section>
      <section className="dash-panel role-panel">
        <PanelHeading title="My school profile" subtitle="Your linked student record" />
        {profile ? <div className="role-profile-card"><span className="role-profile-avatar">{profile.firstName?.[0]}{profile.lastName?.[0]}</span><div><b>{profile.firstName} {profile.lastName}</b><span>{profile.admissionNumber}</span><small>{profile.className || 'Class not assigned'}</small></div></div> : <EmptyState>Your portal account is not linked to a student profile yet. Ask the school office for help.</EmptyState>}
        <button className="role-text-action" type="button" onClick={() => onNavigate('Subject Registration')}>Manage subject registration <ArrowRight size={14}/></button>
      </section>
    </div>
    <AnnouncementsPanel items={data?.announcements} onNavigate={onNavigate} />
  </div>;
}

export function ParentDashboard({ data, user, onNavigate }) {
  const profiles = data?.studentProfiles || [];
  const results = data?.results || [];
  const fees = data?.fees || [];
  const totalDue = fees.reduce((total, fee) => total + Math.max((fee.amountDue || 0) - (fee.amountPaid || 0), 0), 0);
  const totalPaid = fees.reduce((total, fee) => total + (fee.amountPaid || 0), 0);

  return <div className="role-dashboard parent-dashboard">
    <RoleHero eyebrow="FAMILY & PARENT PORTAL" title={`Welcome, ${firstName(user)}`} description="A clear view of your linked children’s school profiles, published results and fee information." icon={Users} />
    <div className="role-stat-grid">
      <RoleStat icon={Users} label="Linked children" value={profiles.length} note="Profiles connected to your account" tone="blue" />
      <RoleStat icon={ClipboardList} label="Published results" value={results.length} note="Across your linked children" tone="green" />
      <RoleStat icon={Wallet} label="Outstanding fees" value={money(totalDue)} note={totalDue ? 'Across linked fee records' : 'No balances due'} tone="gold" />
      <RoleStat icon={CheckCircle2} label="Fees paid" value={money(totalPaid)} note="Verified payments only" tone="purple" />
    </div>
    <section className="dash-panel role-panel">
      <PanelHeading title="Your children" subtitle="School profiles connected to this parent account" action="View results" onAction={() => onNavigate('Results')} />
      {profiles.length ? <div className="role-child-grid">{profiles.map(profile => <article className="role-child-card" key={profile._id}><span className="role-profile-avatar">{profile.firstName?.[0]}{profile.lastName?.[0]}</span><div className="role-child-info"><b>{profile.firstName} {profile.lastName}</b><span>{profile.admissionNumber}</span><small>{profile.className || 'Class not assigned'}{profile.academicSession ? ` · ${profile.academicSession}` : ''}</small>{profile.guardianPhone && <small>School contact: {profile.guardianPhone}</small>}</div><button type="button" aria-label={`View results for ${profile.firstName}`} onClick={() => onNavigate('Results')}><ArrowRight size={16}/></button></article>)}</div> : <EmptyState>No student profiles are linked yet. Contact the school office to verify and connect your children’s records.</EmptyState>}
    </section>
    <div className="role-dashboard-grid">
      <section className="dash-panel role-panel">
        <PanelHeading title="Recent results" subtitle="Published assessments for your family" action="All results" onAction={() => onNavigate('Results')} />
        {results.length ? <div className="table-wrap"><table><thead><tr><th>STUDENT</th><th>SUBJECT</th><th>TERM</th><th>SCORE</th></tr></thead><tbody>{results.slice(0, 6).map(result => <tr key={result._id}><td><b>{result.student?.firstName || 'Student'} {result.student?.lastName || ''}</b></td><td>{result.subject?.name || 'Subject'}</td><td>{result.term}</td><td><span className="score-pill">{Number(result.caScore || 0) + Number(result.examScore || 0)}%</span></td></tr>)}</tbody></table></div> : <EmptyState>Published results will appear here when the school releases them.</EmptyState>}
      </section>
      <section className="dash-panel role-panel">
        <PanelHeading title="Fee overview" subtitle="Linked student fee balances" action="Manage fees" onAction={() => onNavigate('Fees & payments')} />
        {fees.length ? <div className="role-fee-list">{fees.slice(0, 5).map(fee => <div key={fee._id}><span className="role-fee-icon"><Wallet size={15}/></span><div><b>{fee.student?.firstName} {fee.student?.lastName} · {fee.category}</b><small>{fee.session} · {fee.term}</small></div><strong>{money(Math.max((fee.amountDue || 0) - (fee.amountPaid || 0), 0))}</strong></div>)}</div> : <EmptyState>Fee records for your linked children will appear here.</EmptyState>}
      </section>
    </div>
    <AnnouncementsPanel items={data?.announcements} onNavigate={onNavigate} />
  </div>;
}

export function StaffDashboard({ data, user, onNavigate }) {
  const subjects = data?.subjects || [];
  const classes = [...new Set(subjects.map(subject => subject.className).filter(Boolean))];
  const announcements = data?.announcements || [];

  return <div className="role-dashboard staff-dashboard">
    <RoleHero eyebrow="STAFF TEACHING WORKSPACE" title={`Good to see you, ${firstName(user)}`} description="Your assigned classes, teaching subjects and classroom tools in one place." icon={BookOpen} />
    <div className="role-stat-grid role-stat-grid-three">
      <RoleStat icon={BookOpen} label="Assigned subjects" value={subjects.length} note="Current teaching assignments" tone="blue" />
      <RoleStat icon={Users} label="Classes" value={classes.length} note="Classes with your assignments" tone="gold" />
      <RoleStat icon={Bell} label="School updates" value={announcements.length} note="Announcements for staff" tone="green" />
    </div>
    <section className="dash-panel role-panel">
      <PanelHeading title="My teaching assignments" subtitle="Subjects and class groups assigned to you" action="View students" onAction={() => onNavigate('Students')} />
      {subjects.length ? <div className="role-subject-grid">{subjects.map(subject => <article key={subject._id}><span className="role-subject-icon"><BookOpen size={17}/></span><div><b>{subject.name}</b><span>{subject.code || 'Subject'} · {subject.className || 'Class not set'}</span><small>{subject.description || 'Teaching assignment'}</small></div><ArrowRight size={15}/></article>)}</div> : <EmptyState>Your teaching assignments will appear here once they are added by an administrator.</EmptyState>}
    </section>
    <section className="dash-panel role-panel role-tools-panel">
      <PanelHeading title="Classroom tools" subtitle="Quick access to day-to-day teaching tasks" />
      <div className="role-tool-grid"><button type="button" onClick={() => onNavigate('Attendance')}><span><CheckCircle2 size={17}/></span><b>Take attendance</b><small>Record and review attendance for assigned classes</small><ArrowRight size={15}/></button><button type="button" onClick={() => onNavigate('Results')}><span><ClipboardList size={17}/></span><b>Enter results</b><small>Record assessments for your assigned subjects</small><ArrowRight size={15}/></button><button type="button" onClick={() => onNavigate('Students')}><span><Users size={17}/></span><b>View students</b><small>Open student lists for classes you teach</small><ArrowRight size={15}/></button><button type="button" onClick={() => onNavigate('Announcements')}><span><Bell size={17}/></span><b>School announcements</b><small>Read recent updates from the school office</small><ArrowRight size={15}/></button></div>
    </section>
    <AnnouncementsPanel items={announcements} onNavigate={onNavigate} />
  </div>;
}

function RoleHero({ eyebrow, title, description, icon: Icon }) {
  return <section className="role-hero"><span className="role-hero-icon"><Icon size={22}/></span><div><span className="role-hero-eyebrow">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div><span className="role-hero-mark">Q</span><span className="role-hero-date"><CalendarDays size={14}/>{new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date())}</span></section>;
}

function RoleStat({ icon: Icon, label, value, note, tone }) {
  return <article className="dash-stat role-stat"><span className={`stat-icon ${tone}`}><Icon size={18}/></span><p>{label}</p><strong>{value}</strong><small>{note}</small></article>;
}

function PanelHeading({ title, subtitle, action, onAction }) {
  return <div className="panel-heading"><div><h2>{title}</h2><p>{subtitle}</p></div>{action && <button type="button" onClick={onAction}>{action} <ArrowRight size={14}/></button>}</div>;
}

function AnnouncementsPanel({ items = [], onNavigate }) {
  return <section className="dash-panel role-panel role-announcements"><PanelHeading title="School announcements" subtitle="Updates for your school community" action="All announcements" onAction={() => onNavigate('Announcements')} />{items.length ? <div className="role-announcement-grid">{items.slice(0, 3).map(item => <article key={item._id}><span><Bell size={15}/></span><div><b>{item.title}</b><p>{item.body}</p><small>{item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : 'School update'}</small></div></article>)}</div> : <EmptyState>There are no new announcements at this time.</EmptyState>}</section>;
}

function EmptyState({ children }) {
  return <div className="role-empty">{children}</div>;
}
