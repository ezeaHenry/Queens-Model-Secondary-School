import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, CircleAlert, Clock3, Download, Edit3, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import './subject-registration.css';
import './subject-level-tabs.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const PATHWAYS = ['Science', 'Commercial', 'Arts', 'Technical/Vocational'];
const statusLabel = { pending_submission: 'Pending Submission', submitted: 'Submitted', approved: 'Approved', rejected: 'Rejected' };
const statusStyle = { pending_submission: 'draft', submitted: 'pending', approved: 'approved', rejected: 'rejected' };

async function request(path, options = {}) {
  const response = await fetch(`${API}/subject-registration${path}`, { ...options, headers: { Authorization: `Bearer ${sessionStorage.getItem('qmsToken')}`, 'Content-Type': 'application/json', ...options.headers } });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || 'The request could not be completed.');
  return result;
}

export default function SubjectRegistration({ user }) {
  const [config, setConfig] = useState(null);
  const [registration, setRegistration] = useState(null);
  const [adminRecords, setAdminRecords] = useState([]);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const admin = user?.role === 'administrator';

  const load = async () => {
    setBusy(true); setError('');
    try {
      const setup = await request('/configuration'); setConfig(setup);
      if (admin) setAdminRecords(await request('/registrations'));
      else { const mine = await request('/mine'); setRegistration(mine.registration); }
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  useEffect(() => { load(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin]);

  return <section className="subject-registration">
    <header className="sr-page-heading"><div><div className="eyebrow">QUEENS SCHOOL PORTAL · ACADEMICS</div><h2>SUBJECT REGISTRATION</h2><p>Select your academic level and register the subjects you will be studying for the current academic session.</p></div><div className="sr-heading-mark"><BookOpen size={24}/></div></header>
    {notice && <div className="sr-alert success"><Check size={17}/>{notice}</div>}{error && <div className="sr-alert error"><CircleAlert size={17}/>{error}</div>}
    {busy ? <div className="sr-loading">Loading subject registration…</div> : admin ? <AdminRegistration config={config} records={adminRecords} reload={load} setError={setError} setNotice={setNotice}/> : <StudentRegistration config={config} initial={registration} reload={load} setError={setError} setNotice={setNotice} saving={saving} setSaving={setSaving} />}
  </section>;
}

function StudentRegistration({ config, initial, reload, setError, setNotice, saving, setSaving }) {
  const profileClass = config?.studentClass;
  const profileLinked = config?.studentProfileLinked;
  const [step, setStep] = useState(1);
  const [sessionId, setSessionId] = useState('');
  const [pathway, setPathway] = useState('');
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All subjects');
  const [review, setReview] = useState(false);
  const className = profileClass || '';
  const level = className.startsWith('JSS') ? 'junior' : className.startsWith('SS') ? 'senior' : '';
  const currentConfig = config?.sessions?.find(item => item._id === sessionId);
  const activeRegistration = initial && initial.academicSession?._id === sessionId ? initial : null;
  const editable = activeRegistration?.status !== 'approved';
  const deadlineOpen = currentConfig && currentConfig.active !== false && (!currentConfig.registrationOpens || new Date() >= new Date(currentConfig.registrationOpens)) && (!currentConfig.registrationCloses || new Date() <= new Date(currentConfig.registrationCloses));
  const subjects = useMemo(() => (config?.subjects || []).filter(subject => subject.academicLevel === level && subject.availableClasses?.includes(className) && (level !== 'senior' || subject.compulsory || !subject.pathways?.length || subject.pathways.includes(pathway))), [config, level, className, pathway]);
  const filtered = subjects.filter(subject => (category === 'All subjects' || subject.category === category) && subject.name.toLowerCase().includes(search.toLowerCase()));
  const selectedSubjects = subjects.filter(subject => selected.includes(subject._id));
  const compulsory = subjects.filter(subject => subject.compulsory);

  useEffect(() => {
    if (!config) return;
    const matching = config.sessions.find(item => initial && item._id === initial.academicSession?._id) || config.sessions.find(item => item.active && (!item.registrationOpens || new Date() >= new Date(item.registrationOpens)) && (!item.registrationCloses || new Date() <= new Date(item.registrationCloses))) || config.sessions.find(item => item.active) || config.sessions[0];
    if (matching && !sessionId) setSessionId(matching._id);
  }, [config, initial, sessionId]);
  useEffect(() => {
    if (!sessionId) return;
    const existing = initial?.academicSession?._id === sessionId ? initial : null;
    setPathway(existing?.pathway || '');
    setSelected(existing?.subjects?.map(subject => subject._id) || []);
  }, [sessionId, initial]);
  useEffect(() => {
    const required = subjects.filter(subject => subject.compulsory).map(subject => subject._id);
    setSelected(current => [...new Set([...current.filter(id => subjects.some(subject => subject._id === id)), ...required])]);
  }, [subjects]);

  const toggle = id => setSelected(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const save = async submit => {
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await request('/mine', { method: 'POST', body: JSON.stringify({ session: currentConfig.session, term: currentConfig.term, className, pathway: level === 'senior' ? pathway : undefined, subjectIds: selected, submit }) });
      setNotice(result.message); await reload(); setReview(false); if (submit) setStep(3);
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };
  const status = activeRegistration?.status;

  if (!profileClass || !level) return <div className="sr-empty"><ShieldCheck size={25}/><h3>{profileLinked ? 'Secondary class assignment required' : 'Student profile link required'}</h3><p>{profileLinked ? 'Your student profile is linked, but it does not have a valid JSS 1–3 or SS 1–3 class assigned. Ask the administrator to use Assign Class on your existing student record.' : 'This portal login is not linked to a student record. Ask the administrator to link it to your existing profile; do not create a duplicate student record.'}</p></div>;
  return <>
    <div className="sr-overview-row"><div className="sr-stepper" aria-label="Registration progress">{['Session & class', 'Choose subjects', 'Review & submit'].map((label, index) => <div className={step === index + 1 ? 'current' : step > index + 1 ? 'complete' : ''} key={label}><span>{step > index + 1 ? <Check size={14}/> : index + 1}</span><b>{label}</b></div>)}</div><div className={`sr-status ${statusStyle[status] || 'draft'}`}><span/>{statusLabel[status] || 'Not Started'}</div></div>
    {status === 'rejected' && <div className="sr-alert error"><CircleAlert size={16}/>Your previous registration was rejected. Update your selection and submit again.</div>}
    {status === 'approved' && <div className="sr-alert success"><CheckCircle2 size={16}/>Your subject registration has been approved. Contact the school office if a correction is required.</div>}
    {step === 1 && <div className="sr-card"><div className="sr-card-title"><div><span className="sr-kicker">STEP 01</span><h3>Academic session and class</h3><p>Confirm the session, term and class attached to your student profile.</p></div></div><div className="sr-form-grid"><label>Academic session<select value={sessionId} onChange={event => setSessionId(event.target.value)}>{config.sessions.map(item => <option key={item._id} value={item._id}>{item.session} · {item.term}{item.active ? '' : ' (closed)'}</option>)}</select></label><label>Educational level<select value={level} disabled><option value="junior">Junior Secondary School</option><option value="senior">Senior Secondary School</option></select></label><label>Class<select value={className} disabled><option>{className}</option></select><small>Class is verified against your school profile.</small></label>{level === 'senior' && <label>Academic pathway<select value={pathway} onChange={event => setPathway(event.target.value)} required><option value="">Choose a pathway</option>{PATHWAYS.map(item => <option key={item}>{item}</option>)}</select></label>}</div><div className="sr-guidance"><ShieldCheck size={17}/><span>Compulsory subjects for {className} are selected automatically. You may only register subjects approved for your class{currentConfig ? `; select ${currentConfig.minimumSubjects}–${currentConfig.maximumSubjects} subjects.` : '.'}</span></div><button className="button button-blue" disabled={!currentConfig || (level === 'senior' && !pathway) || !editable || !deadlineOpen} onClick={() => setStep(2)} type="button">Continue to subjects <ArrowRight size={15}/></button>{!deadlineOpen && <p className="sr-deadline-note"><Clock3 size={14}/> Registration is not currently open for this session and term.</p>}</div>}
    {step === 2 && <div className="sr-card"><div className="sr-card-title"><div><span className="sr-kicker">STEP 02 · {level === 'junior' ? 'JUNIOR SECONDARY' : 'SENIOR SECONDARY'}</span><h3>{level === 'junior' ? 'Junior Secondary School subjects' : 'Senior Secondary School subjects'}</h3><p>{className} · {currentConfig?.session} · {currentConfig?.term}{level === 'senior' ? ` · ${pathway} pathway` : ''}</p></div><div className="sr-count"><strong>{selected.length}</strong><span>selected</span></div></div><div className="sr-subject-tools"><label className="sr-search"><Search size={16}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search subjects" aria-label="Search subjects"/></label><select value={category} onChange={event => setCategory(event.target.value)} aria-label="Filter by category"><option>All subjects</option>{[...new Set(subjects.map(item => item.category))].map(item => <option key={item}>{item}</option>)}</select></div><div className="sr-subject-groups">{config.categories.map(group => { const items = filtered.filter(subject => subject.category === group.name); if (!items.length) return null; return <section key={group._id}><h4>{group.name}<span>{items.length}</span></h4><div className="sr-subject-grid">{items.map(subject => { const checked = selected.includes(subject._id); return <label className={`sr-subject-option ${checked ? 'selected' : ''} ${subject.compulsory ? 'locked' : ''}`} key={subject._id}><input type="checkbox" checked={checked} disabled={subject.compulsory || !editable || !deadlineOpen} onChange={() => toggle(subject._id)}/><span className="sr-checkbox">{checked && <Check size={13}/>}</span><span className="sr-subject-copy"><b>{subject.name}</b><small>{subject.compulsory ? 'Compulsory' : subject.category}</small></span>{subject.compulsory && <ShieldCheck className="sr-lock" size={15}/>}</label>; })}</div></section>; })}{!filtered.length && <div className="sr-empty-small">No subjects match your search and pathway.</div>}</div><div className="sr-selection-footer"><div><b>{selected.length} subjects selected</b><span>Required subjects: {compulsory.length} · Minimum: {currentConfig?.minimumSubjects} · Maximum: {currentConfig?.maximumSubjects}</span></div><div className="sr-actions"><button className="button button-outline" type="button" onClick={() => setStep(1)}><ArrowLeft size={14}/> Back</button><button className="button button-blue" type="button" disabled={!editable || !deadlineOpen || selected.length < (currentConfig?.minimumSubjects || 1) || selected.length > (currentConfig?.maximumSubjects || 20)} onClick={() => setStep(3)}>Review selection <ArrowRight size={14}/></button></div></div></div>}
    {step === 3 && <div className="sr-card"><div className="sr-card-title"><div><span className="sr-kicker">STEP 03</span><h3>Review your registration</h3><p>Check your selection before sending it to the school for approval.</p></div></div><div className="sr-summary-grid"><div><span>Academic session</span><b>{currentConfig?.session} · {currentConfig?.term}</b></div><div><span>Academic section</span><b>{level === 'junior' ? 'Junior Secondary School' : 'Senior Secondary School'}</b></div><div><span>Class</span><b>{className}</b></div>{pathway && <div><span>Academic pathway</span><b>{pathway}</b></div>}<div><span>Total subjects</span><b>{selected.length} subjects</b></div></div><div className="sr-review-list"><h4>Selected subjects</h4>{selectedSubjects.map(subject => <span key={subject._id}>{subject.name}{subject.compulsory && <i>Compulsory</i>}</span>)}</div><label className="sr-review-confirm"><input type="checkbox" checked={review} onChange={event => setReview(event.target.checked)}/> I have reviewed these subjects and confirm this is my selection.</label><div className="sr-actions sr-review-actions"><button className="button button-outline" type="button" onClick={() => setStep(2)}><ArrowLeft size={14}/> Edit selection</button>{editable && <><button className="button button-outline" disabled={saving || !deadlineOpen} type="button" onClick={() => save(false)}>Save draft</button><button className="button button-blue" disabled={saving || !review || !deadlineOpen} type="button" onClick={() => save(true)}>{saving ? 'Submitting…' : currentConfig?.approvalRequired ? 'Submit for approval' : 'Submit registration'} <ArrowRight size={14}/></button></>}</div>{status === 'submitted' && <p className="sr-deadline-note">Your registration has been submitted and is awaiting administrative approval. Editing is available until the deadline.</p>}</div>}
    {activeRegistration && <div className="sr-card sr-registered-card"><div className="sr-card-title"><div><span className="sr-kicker">REGISTRATION RECORD</span><h3>Your latest registration</h3><p>{activeRegistration.className} · {activeRegistration.academicSession?.session} · {activeRegistration.academicSession?.term}</p></div><span className={`sr-status ${statusStyle[activeRegistration.status]}`}><span/>{statusLabel[activeRegistration.status]}</span></div><div className="sr-pills">{activeRegistration.subjects?.map(subject => <span key={subject._id}>{subject.name}</span>)}</div><div className="sr-record-footer"><span>{activeRegistration.subjects?.length || 0} subjects{activeRegistration.pathway ? ` · ${activeRegistration.pathway} pathway` : ''}</span>{editable && deadlineOpen && <button className="button button-outline" type="button" onClick={() => { setSessionId(activeRegistration.academicSession?._id); setStep(1); }}><Edit3 size={14}/> Edit registration</button>}</div></div>}
  </>;
}

function AdminRegistration({ config, records, reload, setError, setNotice }) {
  const [tab, setTab] = useState('review');
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const review = async (item, decision) => {
    setError(''); setNotice('');
    try { await request(`/registrations/${item._id}/decision`, { method: 'PATCH', body: JSON.stringify({ decision }) }); setNotice(`Registration ${decision}.`); await reload(); }
    catch (e) { setError(e.message); }
  };
  const exportCsv = () => {
    const rows = [['Student', 'Admission number', 'Class', 'Session', 'Term', 'Pathway', 'Status', 'Subjects']];
    records.forEach(item => rows.push([`${item.student?.firstName || ''} ${item.student?.lastName || ''}`, item.student?.admissionNumber || '', item.className, item.academicSession?.session || '', item.term, item.pathway || '', statusLabel[item.status] || item.status, item.subjects?.map(subject => subject.name).join('; ')]));
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); const link = document.createElement('a'); link.href = url; link.download = 'queens-subject-registrations.csv'; link.click(); URL.revokeObjectURL(url);
  };
  const filteredRecords = records.filter(item => (filter === 'all' || item.status === filter) && `${item.student?.firstName || ''} ${item.student?.lastName || ''} ${item.student?.admissionNumber || ''}`.toLowerCase().includes(query.toLowerCase()));
  return <>
    <div className="sr-admin-tabs"><button className={tab === 'review' ? 'active' : ''} onClick={() => setTab('review')} type="button">Registrations & approvals</button><button className={tab === 'subjects' ? 'active' : ''} onClick={() => setTab('subjects')} type="button">Manage subjects</button><button className={tab === 'policy' ? 'active' : ''} onClick={() => setTab('policy')} type="button">Registration policy</button></div>
    {tab === 'review' && <div className="sr-card"><div className="sr-admin-toolbar"><div><h3>Student registrations</h3><p>Review and approve or reject submitted subject selections.</p></div><button className="button button-outline" onClick={exportCsv} type="button"><Download size={15}/> Export CSV</button></div><div className="sr-subject-tools"><label className="sr-search"><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Find a student" aria-label="Find a student"/></label><select value={filter} onChange={event => setFilter(event.target.value)} aria-label="Filter registration status"><option value="all">All statuses</option><option value="pending_submission">Pending Submission</option><option value="submitted">Submitted</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>{filteredRecords.length ? <div className="sr-admin-records">{filteredRecords.map(item => <article key={item._id}><div className="sr-record-person"><span>{item.student?.firstName?.[0]}{item.student?.lastName?.[0]}</span><div><b>{item.student?.firstName} {item.student?.lastName}</b><small>{item.student?.admissionNumber} · {item.className}{item.pathway ? ` · ${item.pathway}` : ''}</small></div><i className={`sr-status ${statusStyle[item.status]}`}><span/>{statusLabel[item.status]}</i></div><div className="sr-record-meta"><span>{item.academicSession?.session} · {item.academicSession?.term}</span><span>{item.subjects?.length || 0} subjects</span></div><div className="sr-pills">{item.subjects?.map(subject => <span key={subject._id}>{subject.name}</span>)}</div>{item.status === 'submitted' && <div className="sr-actions"><button className="button button-outline" type="button" onClick={() => review(item, 'rejected')}>Reject</button><button className="button button-blue" type="button" onClick={() => review(item, 'approved')}><Check size={14}/> Approve</button></div>}</article>)}</div> : <div className="sr-empty-small">No registrations match this filter.</div>}</div>}
    {tab === 'subjects' && <SubjectManager config={config} editing={editing} setEditing={setEditing} setError={setError} setNotice={setNotice} reload={reload}/>}
    {tab === 'policy' && <PolicyManager config={config} setError={setError} setNotice={setNotice} reload={reload}/>}
  </>;
}

function SubjectManager({ config, editing, setEditing, setError, setNotice, reload }) {
  const empty = { name: '', code: '', academicLevel: 'junior', category: config.categories.find(item => item.name === 'Junior Secondary Subjects')?.name || config.categories[0]?.name || '', availableClasses: ['JSS 1', 'JSS 2', 'JSS 3'], pathways: [], compulsory: false };
  const [form, setForm] = useState(empty);
  const [search, setSearch] = useState('');
  const [catalogLevel, setCatalogLevel] = useState('junior');
  useEffect(() => { setForm(editing ? { ...editing, availableClasses: editing.availableClasses || [editing.className], pathways: editing.pathways || [] } : empty); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?._id]);
  const classes = form.academicLevel === 'junior' ? ['JSS 1', 'JSS 2', 'JSS 3'] : ['SS 1', 'SS 2', 'SS 3'];
  const changeLevel = academicLevel => setForm(current => ({ ...current, academicLevel, category: academicLevel === 'junior' ? config.categories.find(item => item.name === 'Junior Secondary Subjects')?.name || config.categories[0]?.name : config.categories.find(item => item.name === 'Compulsory / General Subjects')?.name || config.categories[0]?.name, availableClasses: academicLevel === 'junior' ? ['JSS 1', 'JSS 2', 'JSS 3'] : ['SS 1', 'SS 2', 'SS 3'], pathways: [] }));
  const submit = async event => {
    event.preventDefault(); setError(''); setNotice('');
    try { await request(editing ? `/subjects/${editing._id}` : '/subjects', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(form) }); setNotice(editing ? 'Subject updated.' : 'Subject added to the catalog.'); setEditing(null); setForm(empty); await reload(); }
    catch (e) { setError(e.message); }
  };
  const remove = async subject => {
    if (!window.confirm(`Delete ${subject.name} from the registration catalog?`)) return;
    try { await request(`/subjects/${subject._id}`, { method: 'DELETE' }); setNotice('Subject removed.'); await reload(); }
    catch (e) { setError(e.message); }
  };
  const toggleValue = (key, value) => setForm(current => ({ ...current, [key]: current[key].includes(value) ? current[key].filter(item => item !== value) : [...current[key], value] }));
  const subjects = config.subjects.filter(subject => subject.academicLevel === catalogLevel && subject.name.toLowerCase().includes(search.toLowerCase()));
  return <>
    <div className="sr-card"><h3 className="sr-form-heading"><Plus size={17}/>{editing ? 'Edit subject' : 'Add a registration subject'}</h3><form className="sr-admin-form" onSubmit={submit}><label>Subject name<input value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} maxLength="120" required/></label><label>Subject code<input value={form.code} onChange={event => setForm({ ...form, code: event.target.value })} maxLength="40" required/></label><label>Academic level<select value={form.academicLevel} onChange={event => changeLevel(event.target.value)}><option value="junior">Junior Secondary School</option><option value="senior">Senior Secondary School</option></select></label><label>Category<select value={form.category} onChange={event => setForm({ ...form, category: event.target.value })}>{config.categories.map(item => <option key={item._id}>{item.name}</option>)}</select></label><fieldset className="sr-check-field"><legend>Available classes</legend>{classes.map(item => <label key={item}><input type="checkbox" checked={form.availableClasses.includes(item)} onChange={() => toggleValue('availableClasses', item)}/>{item}</label>)}</fieldset>{form.academicLevel === 'senior' && <fieldset className="sr-check-field"><legend>Pathways (none = all)</legend>{PATHWAYS.map(item => <label key={item}><input type="checkbox" checked={form.pathways.includes(item)} onChange={() => toggleValue('pathways', item)}/>{item}</label>)}</fieldset>}<label className="sr-compulsory-field"><input type="checkbox" checked={form.compulsory} onChange={event => setForm({ ...form, compulsory: event.target.checked })}/> Compulsory subject</label><div className="sr-actions"><button className="button button-blue" type="submit" disabled={!form.availableClasses.length}>{editing ? 'Save changes' : 'Add subject'}</button>{editing && <button className="button button-outline" onClick={() => setEditing(null)} type="button">Cancel</button>}</div></form></div>
    <div className="sr-card"><div className="sr-admin-toolbar"><div><h3>Subject catalog</h3><p>Junior and Senior Secondary subjects are managed separately. Subjects in submitted or approved registrations cannot be deleted.</p></div><label className="sr-search"><Search size={16}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search catalog" aria-label="Search subject catalog"/></label></div><div className="sr-level-tabs" role="tablist" aria-label="Subject academic level"><button className={catalogLevel === 'junior' ? 'active' : ''} onClick={() => setCatalogLevel('junior')} type="button">Junior Secondary <span>JSS 1–3</span></button><button className={catalogLevel === 'senior' ? 'active' : ''} onClick={() => setCatalogLevel('senior')} type="button">Senior Secondary <span>SS 1–3</span></button></div><div className="sr-catalog-list">{subjects.length ? subjects.map(subject => <article key={subject._id}><div><b>{subject.name}</b><small>{subject.academicLevel === 'junior' ? 'Junior Secondary' : 'Senior Secondary'} · {subject.category}</small><span>{subject.pathways?.length ? `${subject.pathways.join(', ')} pathway · ` : ''}{subject.compulsory ? 'Compulsory subject' : 'Elective subject'}</span></div><div className="sr-actions"><button className="button button-outline" type="button" onClick={() => { setEditing(subject); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Edit3 size={14}/> Edit</button><button className="sr-delete" aria-label={`Delete ${subject.name}`} type="button" onClick={() => remove(subject)}><Trash2 size={15}/></button></div></article>) : <div className="sr-empty-small">No {catalogLevel === 'junior' ? 'Junior Secondary' : 'Senior Secondary'} subjects match your search.</div>}</div></div>
  </>;
}

function PolicyManager({ config, setError, setNotice, reload }) {
  const [session, setSession] = useState('');
  const [form, setForm] = useState(null);
  useEffect(() => { const selected = config.sessions.find(item => item._id === session) || config.sessions[0]; if (!selected) return; setSession(selected._id); setForm({ minimumSubjects: selected.minimumSubjects, maximumSubjects: selected.maximumSubjects, registrationOpens: selected.registrationOpens ? new Date(selected.registrationOpens).toISOString().slice(0, 10) : '', registrationCloses: selected.registrationCloses ? new Date(selected.registrationCloses).toISOString().slice(0, 10) : '', approvalRequired: selected.approvalRequired, active: selected.active }); }, [config.sessions, session]);
  const selected = config.sessions.find(item => item._id === session);
  const save = async event => { event.preventDefault(); setError(''); setNotice(''); try { await request(`/sessions/${session}`, { method: 'PATCH', body: JSON.stringify({ ...form, registrationOpens: new Date(`${form.registrationOpens}T00:00:00`).toISOString(), registrationCloses: new Date(`${form.registrationCloses}T23:59:59`).toISOString() }) }); setNotice('Registration policy updated.'); await reload(); } catch (e) { setError(e.message); } };
  if (!form) return null;
  return <div className="sr-card"><div className="sr-card-title"><div><span className="sr-kicker">ADMINISTRATIVE SETTINGS</span><h3>Registration policy and deadlines</h3><p>Configure subject limits, availability dates and approval requirements for each session term.</p></div></div><form className="sr-admin-form" onSubmit={save}><label>Academic session and term<select value={session} onChange={event => setSession(event.target.value)}>{config.sessions.map(item => <option key={item._id} value={item._id}>{item.session} · {item.term}</option>)}</select></label><label>Minimum subject selections<input type="number" min="1" max="20" value={form.minimumSubjects} onChange={event => setForm({ ...form, minimumSubjects: Number(event.target.value) })} required/></label><label>Maximum subject selections<input type="number" min="1" max="20" value={form.maximumSubjects} onChange={event => setForm({ ...form, maximumSubjects: Number(event.target.value) })} required/></label><label>Registration opens<input type="date" value={form.registrationOpens} onChange={event => setForm({ ...form, registrationOpens: event.target.value })} required/></label><label>Registration closes<input type="date" value={form.registrationCloses} onChange={event => setForm({ ...form, registrationCloses: event.target.value })} required/></label><label className="sr-compulsory-field"><input type="checkbox" checked={form.approvalRequired} onChange={event => setForm({ ...form, approvalRequired: event.target.checked })}/> Require administrator approval</label><label className="sr-compulsory-field"><input type="checkbox" checked={form.active} onChange={event => setForm({ ...form, active: event.target.checked })}/> Registration session active</label><div className="sr-actions"><button className="button button-blue" type="submit">Save policy</button></div></form><div className="sr-policy-note"><Clock3 size={16}/><span>Current policy: {selected?.minimumSubjects}–{selected?.maximumSubjects} subjects · {selected?.approvalRequired ? 'Administrator approval required' : 'Automatic approval'}.</span></div></div>;
}
