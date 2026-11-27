import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, CalendarDays, Check, CircleAlert, ClipboardList, Download, FilePenLine, Printer, RefreshCw, Search, Settings2, X } from 'lucide-react';
import locations from 'nigeria-state-lga-data';
import './admission-admin.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const states = locations.getStatesData();
const classes = ['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'];
const statuses = ['Submitted', 'Under Review', 'Exam Scheduled', 'Exam Completed', 'Shortlisted', 'Admitted', 'Not Admitted'];
const defaultSettings = { prefix: 'QMS/ADM', studentNumberPrefix: 'QMS', numberingYear: String(new Date().getFullYear()), admissionSession: '', applicationsEnabled: true, applicationOpens: '', applicationCloses: '', acceptanceDeadline: '', examDate: '', examTime: '', examVenue: '', examInstructions: '' };
const toLocalInput = value => value ? new Date(value).toISOString().slice(0, 16) : '';
const displayDate = value => value ? new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const escapeCsv = value => `"${String(value ?? '').replaceAll('"', '""')}"`;

export default function AdmissionApplicationsManager() {
  const [records, setRecords] = useState([]);
  const [settings, setSettings] = useState(defaultSettings);
  const [filters, setFilters] = useState({ search: '', classAppliedFor: '', stateOfOrigin: '', lga: '', status: '' });
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState(null);
  const [edit, setEdit] = useState(false);
  const lgas = useMemo(() => states.find(item => item.name === filters.stateOfOrigin)?.lgas || [], [filters.stateOfOrigin]);

  const request = async (path, options = {}) => {
    const token = sessionStorage.getItem('qmsToken');
    const response = await fetch(`${API}${path}`, { ...options, headers: { Authorization: `Bearer ${token}`, ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || `Request failed (${response.status}).`);
    return data;
  };

  const load = async () => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
      const [applications, config] = await Promise.all([request(`/admissions/applications?${params}`), request('/admissions/settings')]);
      setRecords(applications);
      setSettings({ ...defaultSettings, ...config.settings, applicationOpens: toLocalInput(config.settings.applicationOpens), applicationCloses: toLocalInput(config.settings.applicationCloses), acceptanceDeadline: toLocalInput(config.settings.acceptanceDeadline), examDate: toLocalInput(config.settings.examDate) });
      if (selected) setSelected(applications.find(item => item._id === selected._id) || null);
    } catch (loadError) { setError(loadError.message === 'Failed to fetch' ? 'Cannot reach the school API. Check the server and try again.' : loadError.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [filters.classAppliedFor, filters.stateOfOrigin, filters.lga, filters.status]);

  const updateFilter = event => {
    const { name, value } = event.target;
    setFilters(current => ({ ...current, [name]: value, ...(name === 'stateOfOrigin' ? { lga: '' } : {}) }));
  };
  const submitSearch = event => { event.preventDefault(); load(); };
  const saveSettings = async (event, fields) => {
    event.preventDefault(); setSavingSettings(true); setError(''); setNotice('');
    const values = { ...settings, applicationOpens: settings.applicationOpens ? new Date(settings.applicationOpens).toISOString() : null, applicationCloses: settings.applicationCloses ? new Date(settings.applicationCloses).toISOString() : null, acceptanceDeadline: settings.acceptanceDeadline ? new Date(settings.acceptanceDeadline).toISOString() : null, examDate: settings.examDate ? new Date(settings.examDate).toISOString() : null };
    const payload = fields ? Object.fromEntries(fields.map(field => [field, values[field]])) : values;
    try { const result = await request('/admissions/settings', { method: 'PATCH', body: JSON.stringify(payload) }); setSettings({ ...defaultSettings, ...result.settings, applicationOpens: toLocalInput(result.settings.applicationOpens), applicationCloses: toLocalInput(result.settings.applicationCloses), acceptanceDeadline: toLocalInput(result.settings.acceptanceDeadline), examDate: toLocalInput(result.settings.examDate) }); await load(); setNotice('Admission session and application settings saved.'); }
    catch (saveError) { setError(saveError.message); }
    finally { setSavingSettings(false); }
  };
  const saveApplication = async updates => {
    setError(''); setNotice('');
    try { const result = await request(`/admissions/applications/${selected._id}`, { method: 'PATCH', body: JSON.stringify(updates) }); setSelected(result.application); setEdit(false); await load(); setNotice('Applicant record updated.'); }
    catch (saveError) { setError(saveError.message); }
  };
  const exportCsv = () => {
    const columns = ['Applicant Number', 'First Name', 'Middle Name', 'Last Name', 'Email', 'Phone', 'Gender', 'Date of Birth', 'Guardian Name', 'Guardian Phone', 'Guardian Email', 'State', 'LGA', 'Home Address', 'Class', 'Session', 'Status', 'Application Date', 'Exam Date', 'Exam Time', 'Exam Venue'];
    const rows = records.map(item => [item.applicantNumber, item.firstName, item.middleName, item.lastName, item.email, item.phone, item.gender, displayDate(item.dateOfBirth), item.guardianName, item.guardianPhone, item.guardianEmail, item.stateOfOrigin, item.lga, item.homeAddress, item.classAppliedFor, item.admissionSession, item.status, displayDate(item.createdAt), displayDate(item.examDate), item.examTime, item.examVenue]);
    const csv = [columns, ...rows].map(row => row.map(escapeCsv).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `queens-admission-applicants-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(url);
  };
  const printApplicant = item => { setSelected(item); setEdit(false); window.setTimeout(() => window.print(), 80); };

  return <section className="dash-module admissions-admin-module">
    <div className="dash-module-heading"><div><div className="eyebrow">QUEENS MODEL SCHOOL · ADMISSIONS</div><h2>Admission applications</h2><p>Manage applicant accounts, examination details, decisions and admission windows.</p></div><div className="admissions-admin-heading-actions"><button className="button button-outline" type="button" onClick={load} disabled={loading}><RefreshCw size={14}/> Refresh</button><button className="button button-blue" type="button" onClick={exportCsv} disabled={!records.length}><ArrowDownToLine size={15}/> Export CSV</button></div></div>
    {notice && <div className="module-alert success"><Check size={16}/>{notice}</div>}{error && <div className="module-alert error" role="alert"><CircleAlert size={16}/>{error}</div>}
    <section className="dash-panel module-panel admissions-settings-panel"><div className="module-panel-heading"><div><h3><Settings2 size={16}/> Admission session and application window</h3><span>Control the application period, number format and default examination information shown to applicants.</span></div><span className={settings.applicationsEnabled ? 'admissions-window-open' : 'admissions-window-closed'}>{settings.applicationsEnabled ? 'Applications enabled' : 'Applications disabled'}</span></div>
      <form className="admissions-settings-form" onSubmit={saveSettings}>
        <label>Applicant number prefix<input value={settings.prefix} onChange={event => setSettings(current => ({ ...current, prefix: event.target.value }))} maxLength="30" pattern="[A-Za-z0-9/]+" required/><small>Example: QMS/ADM</small></label>
        <label>Student registration prefix<input value={settings.studentNumberPrefix || 'QMS'} onChange={event => setSettings(current => ({ ...current, studentNumberPrefix: event.target.value }))} maxLength="30" pattern="[A-Za-z0-9/]+" required/><small>Example: QMS</small></label>
        <label>Number year<input value={settings.numberingYear} onChange={event => setSettings(current => ({ ...current, numberingYear: event.target.value }))} inputMode="numeric" pattern="20[0-9]{2}" required/></label>
        <label>Admission session<input value={settings.admissionSession} onChange={event => setSettings(current => ({ ...current, admissionSession: event.target.value }))} placeholder="2027/2028" maxLength="20" required/></label>
        <label>Applications open<input type="datetime-local" value={settings.applicationOpens || ''} onChange={event => setSettings(current => ({ ...current, applicationOpens: event.target.value }))}/></label>
        <label>Applications close<input type="datetime-local" value={settings.applicationCloses || ''} onChange={event => setSettings(current => ({ ...current, applicationCloses: event.target.value }))}/></label>
        <label>Admission acceptance deadline<input type="datetime-local" value={settings.acceptanceDeadline || ''} onChange={event => setSettings(current => ({ ...current, acceptanceDeadline: event.target.value }))}/></label>
        <label className="admissions-toggle-label"><input type="checkbox" checked={Boolean(settings.applicationsEnabled)} onChange={event => setSettings(current => ({ ...current, applicationsEnabled: event.target.checked }))}/> Accept new applications</label>
        <button className="button button-blue" type="button" onClick={event => saveSettings(event, ['prefix', 'studentNumberPrefix', 'numberingYear', 'admissionSession', 'applicationOpens', 'applicationCloses', 'acceptanceDeadline', 'applicationsEnabled'])} disabled={savingSettings}>{savingSettings ? 'Saving settings…' : 'Save application settings'}</button>
        <div className="admissions-settings-divider"><CalendarDays size={15}/> Default entrance examination details (individual applicant schedules can override these)</div>
        <label>Exam date and time<input type="datetime-local" value={settings.examDate || ''} onChange={event => setSettings(current => ({ ...current, examDate: event.target.value }))}/></label>
        <label>Exam time<input value={settings.examTime || ''} onChange={event => setSettings(current => ({ ...current, examTime: event.target.value }))} maxLength="80" placeholder="9:00 AM"/></label>
        <label>Exam venue<input value={settings.examVenue || ''} onChange={event => setSettings(current => ({ ...current, examVenue: event.target.value }))} maxLength="240" placeholder="Queens Model School Hall"/></label>
        <label className="admissions-settings-wide">Exam instructions<textarea rows="2" value={settings.examInstructions || ''} onChange={event => setSettings(current => ({ ...current, examInstructions: event.target.value }))} maxLength="2000" placeholder="Bring your examination slip and writing materials…"/></label>
        <button className="button button-blue" type="button" onClick={event => saveSettings(event, ['examDate', 'examTime', 'examVenue', 'examInstructions'])} disabled={savingSettings}>{savingSettings ? 'Saving examination details…' : 'Save examination details'}</button>
      </form>
    </section>
    <AdmissionEvaluation request={request} settings={settings}/>
    <section className="dash-panel module-panel admissions-applicant-list-panel"><div className="module-panel-heading"><div><h3><ClipboardList size={16}/> Applicant register</h3><span>Search by applicant number, name, email or phone. Possible duplicates are flagged.</span></div><b>{records.length} applicants</b></div>
      <form className="admissions-filter-form" onSubmit={submitSearch}><label className="admissions-search-field"><span>Search applicant</span><div><Search size={15}/><input name="search" value={filters.search} onChange={updateFilter} placeholder="Name, email, phone or applicant number"/><button type="submit" aria-label="Search"><Search size={15}/></button></div></label><label>Class<select name="classAppliedFor" value={filters.classAppliedFor} onChange={updateFilter}><option value="">All classes</option>{classes.map(item => <option key={item}>{item}</option>)}</select></label><label>State<select name="stateOfOrigin" value={filters.stateOfOrigin} onChange={updateFilter}><option value="">All states</option>{states.map(item => <option key={item.name}>{item.name}</option>)}</select></label><label>LGA<select name="lga" value={filters.lga} onChange={updateFilter} disabled={!filters.stateOfOrigin}><option value="">All LGAs</option>{lgas.map(item => <option key={item}>{item}</option>)}</select></label><label>Status<select name="status" value={filters.status} onChange={updateFilter}><option value="">All statuses</option>{statuses.map(item => <option key={item}>{item}</option>)}</select></label></form>
      {loading ? <div className="module-loading">Loading admission applications…</div> : records.length ? <div className="table-wrap admissions-table-wrap"><table><thead><tr><th>APPLICANT</th><th>APPLICANT / EXAM NO.</th><th>CLASS</th><th>LOCATION</th><th>STATUS</th><th>SUBMITTED</th><th>MANAGE</th></tr></thead><tbody>{records.map(item => <tr key={item._id}><td><b>{item.firstName} {item.middleName} {item.lastName}</b><small className="table-subtext">{item.email} · {item.phone}</small>{item.possibleDuplicate && <span className="admissions-duplicate-flag"><CircleAlert size={12}/> Possible duplicate</span>}</td><td><strong className="admissions-id">{item.applicantNumber}</strong></td><td>{item.classAppliedFor}</td><td>{item.lga}, {item.stateOfOrigin}</td><td><span className={`status-pill ${item.status === 'Admitted' || item.status === 'Shortlisted' ? 'paid' : item.status === 'Not Admitted' ? 'unpaid' : item.status === 'Exam Scheduled' ? 'partial' : ''}`}>{item.status}</span></td><td>{displayDate(item.createdAt)}</td><td><div className="admissions-row-actions"><button type="button" className="button button-outline" onClick={() => { setSelected(item); setEdit(false); }}>View</button><button type="button" className="button button-outline" onClick={() => { setSelected(item); setEdit(true); }} aria-label={`Edit ${item.firstName} ${item.lastName}`}><FilePenLine size={14}/></button><button type="button" className="button button-outline" onClick={() => printApplicant(item)} aria-label={`Print ${item.firstName} ${item.lastName}`}><Printer size={14}/></button></div></td></tr>)}</tbody></table></div> : <div className="dash-empty">No admission applications match these filters.</div>}
    </section>
    {selected && <ApplicantDetails item={selected} editing={edit} onClose={() => { setSelected(null); setEdit(false); }} onEdit={() => setEdit(true)} onSave={saveApplication}/>}
  </section>;
}

function AdmissionEvaluation({ request, settings }) {
  const [session, setSession] = useState(settings.admissionSession || '');
  const [classAppliedFor, setClassAppliedFor] = useState('JSS 1');
  const [qualificationStatus, setQualificationStatus] = useState('');
  const [criteria, setCriteria] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [report, setReport] = useState(null);
  const [criterion, setCriterion] = useState({ cutOffMark: '50', maximumScore: '100', requirements: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingPass, setPendingPass] = useState(null);
  const load = async () => {
    if (!session) return;
    setError('');
    try {
      const params = new URLSearchParams({ admissionSession: session, classAppliedFor, ...(qualificationStatus ? { qualificationStatus } : {}) });
      const [criteriaData, evaluationData, reportData] = await Promise.all([request(`/admissions/criteria?admissionSession=${encodeURIComponent(session)}`), request(`/admissions/evaluations?${params}`), request(`/admissions/reports?admissionSession=${encodeURIComponent(session)}&classAppliedFor=${encodeURIComponent(classAppliedFor)}`)]);
      setCriteria(criteriaData.criteria || []); setEvaluations(evaluationData.evaluations || []); setReport(reportData);
      const current = (criteriaData.criteria || []).find(item => item.classAppliedFor === classAppliedFor);
      setCriterion(current ? { cutOffMark: String(current.cutOffMark), maximumScore: String(current.maximumScore), requirements: (current.requirements || []).join('\n') } : { cutOffMark: '50', maximumScore: '100', requirements: '' });
    } catch (loadError) { setError(loadError.message); }
  };
  useEffect(() => { setSession(settings.admissionSession || ''); }, [settings.admissionSession]);
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [session, classAppliedFor, qualificationStatus]);
  const saveCriterion = async event => {
    event.preventDefault(); setError(''); setNotice('');
    try { await request('/admissions/criteria', { method: 'PUT', body: JSON.stringify({ admissionSession: session, classAppliedFor, cutOffMark: Number(criterion.cutOffMark), maximumScore: Number(criterion.maximumScore), requirements: criterion.requirements.split('\n').map(value => value.trim()).filter(Boolean) }) }); setNotice('Admission criteria saved. Scores are now evaluated against this cut-off.'); await load(); } catch (saveError) { setError(saveError.message); }
  };
  const recordScore = async (item, value) => {
    try { await request(`/admissions/applications/${item._id}`, { method: 'PATCH', body: JSON.stringify({ examScore: Number(value), status: 'Exam Completed', reviewNote: 'Entrance examination score entered.' }) }); setNotice(`Score saved for ${item.firstName} ${item.lastName}.`); await load(); } catch (saveError) { setError(saveError.message); }
  };
  const decide = async (item, decision) => {
    try { await request(`/admissions/applications/${item._id}/decision`, { method: 'POST', body: JSON.stringify({ decision, note: `Admission decision: ${decision}.` }) }); setNotice(`${item.firstName} ${item.lastName} marked ${decision}.`); await load(); } catch (decisionError) { setError(decisionError.message); }
  };
  const executePass = async () => {
    try { const result = await request('/admissions/approvals/pass', { method: 'POST', body: JSON.stringify({ admissionSession: session, classAppliedFor, ...(pendingPass?.id ? { applicationIds: [pendingPass.id] } : {}), confirm: 'true' }) }); setNotice(`${result.approved.length} applicant${result.approved.length === 1 ? '' : 's'} admitted and registered. ${result.skipped.length ? `${result.skipped.length} skipped.` : ''}`); setPendingPass(null); await load(); } catch (passError) { setError(passError.message); }
  };
  const qualified = evaluations.filter(item => item.qualificationStatus === 'Qualified' && item.admissionDecisionStatus !== 'Admitted');
  return <section className="dash-panel module-panel admissions-applicant-list-panel"><div className="module-panel-heading"><div><h3><ClipboardList size={16}/> Admission evaluation and approval</h3><span>Set cut-off marks, record examination scores, review eligibility, and explicitly pass qualified applicants.</span></div><button className="button button-outline" type="button" onClick={load}>Refresh evaluation</button></div>
    {error && <div className="module-alert error"><CircleAlert size={16}/>{error}</div>}{notice && <div className="module-alert success"><Check size={16}/>{notice}</div>}
    <div className="admissions-filter-form"><label>Admission session<input value={session} onChange={event => setSession(event.target.value)} placeholder="2027/2028"/></label><label>Class<select value={classAppliedFor} onChange={event => setClassAppliedFor(event.target.value)}>{classes.map(item => <option key={item}>{item}</option>)}</select></label><label>Qualification<select value={qualificationStatus} onChange={event => setQualificationStatus(event.target.value)}><option value="">All evaluations</option><option>Pending Evaluation</option><option>Qualified</option><option>Not Qualified</option></select></label></div>
    <form className="admissions-settings-form" onSubmit={saveCriterion}><div className="admissions-settings-divider">Cut-off mark for {classAppliedFor} · {session || 'admission session'}</div><label>Minimum score<input type="number" min="0" max="100" value={criterion.cutOffMark} onChange={event => setCriterion(current => ({ ...current, cutOffMark: event.target.value }))} required/></label><label>Maximum score<input type="number" min="1" max="100" value={criterion.maximumScore} onChange={event => setCriterion(current => ({ ...current, maximumScore: event.target.value }))} required/></label><label className="admissions-settings-wide">Additional requirements (one per line)<textarea rows="2" value={criterion.requirements} onChange={event => setCriterion(current => ({ ...current, requirements: event.target.value }))} placeholder="e.g. Original birth certificate verified"/></label><button className="button button-blue" type="submit">Save cut-off criteria</button></form>
    {report && <div className="admissions-report-grid">{[['Total applicants', report.totalApplicants], ['Scores uploaded', report.scoresUploaded], ['Qualified', report.qualified], ['Not qualified', report.unqualified], ['Awaiting decisions', report.awaitingDecisions], ['Admitted / registered', report.studentsRegisteredThroughAdmission]].map(([label, value]) => <div key={label}><span>{label}</span><b>{value}</b></div>)}</div>}
    {pendingPass && <div className="module-alert"><div><b>Confirm PASS ADMISSION</b><br/>Session: {session} · Class: {classAppliedFor} · Cut-off: {criterion.cutOffMark}/{criterion.maximumScore} · {pendingPass.id ? '1 selected qualified applicant' : `${qualified.length} qualified applicant(s)`} will receive admission and permanent student registration numbers.</div><button className="button button-blue" type="button" onClick={executePass}>Confirm and pass admission</button><button className="button button-outline" type="button" onClick={() => setPendingPass(null)}>Cancel</button></div>}
    <div className="module-panel-heading"><h3>Evaluation table</h3>{qualified.length > 0 && <button className="button button-blue" type="button" onClick={() => setPendingPass({})}>PASS ADMISSION for all eligible ({qualified.length})</button>}</div>
    {evaluations.length ? <div className="table-wrap admissions-table-wrap"><table><thead><tr><th>APPLICANT</th><th>NUMBER</th><th>CLASS</th><th>SCORE</th><th>CUT-OFF</th><th>QUALIFICATION</th><th>DECISION</th><th>CONTROLS</th></tr></thead><tbody>{evaluations.map(item => <EvaluationRow key={item._id} item={item} onScore={recordScore} onPass={() => setPendingPass({ id: item._id })} onDecision={decide}/>)}</tbody></table></div> : <div className="dash-empty">No applications match this evaluation filter.</div>}
  </section>;
}
function EvaluationRow({ item, onScore, onPass, onDecision }) {
  const [score, setScore] = useState(item.examScore ?? '');
  useEffect(() => setScore(item.examScore ?? ''), [item.examScore]);
  return <tr><td><b>{item.firstName} {item.lastName}</b></td><td>{item.applicantNumber}</td><td>{item.classAppliedFor}</td><td><div className="admissions-row-actions"><input aria-label={`Score for ${item.firstName} ${item.lastName}`} type="number" min="0" max={item.maximumScore || 100} value={score} onChange={event => setScore(event.target.value)} style={{ width: 70 }}/><button className="button button-outline" type="button" disabled={score === ''} onClick={() => onScore(item, score)}>Save</button></div></td><td>{item.cutOffMark == null ? 'Not set' : `${item.cutOffMark}/${item.maximumScore}`}</td><td>{item.qualificationStatus}</td><td>{item.admissionDecisionStatus}</td><td><div className="admissions-row-actions">{item.qualificationStatus === 'Qualified' && item.admissionDecisionStatus !== 'Admitted' && <button className="button button-blue" type="button" onClick={onPass}>PASS ADMISSION</button>}{item.admissionDecisionStatus !== 'Admitted' && <><button className="button button-outline" type="button" onClick={() => onDecision(item, 'Waitlisted')}>Waitlist</button><button className="button button-outline" type="button" onClick={() => onDecision(item, 'Not Admitted')}>Reject</button></>}</div></td></tr>;
}

function ApplicantDetails({ item, editing, onClose, onEdit, onSave }) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState(() => ({ ...item, dateOfBirth: item.dateOfBirth?.slice(0, 10) || '', examDate: item.examDate?.slice(0, 10) || '' }));
  useEffect(() => { setValues({ ...item, dateOfBirth: item.dateOfBirth?.slice(0, 10) || '', examDate: item.examDate?.slice(0, 10) || '' }); }, [item]);
  const change = event => setValues(current => ({ ...current, [event.target.name]: event.target.value }));
  const submit = async event => {
    event.preventDefault(); setSaving(true);
    const payload = { ...values, reviewNote: note };
    delete payload._id; delete payload.__v; delete payload.createdAt; delete payload.updatedAt; delete payload.statusHistory; delete payload.account; delete payload.applicantNumber; delete payload.phoneKey; delete payload.possibleDuplicate;
    try { await onSave(payload); } finally { setSaving(false); }
  };
  const stateLgas = locations.getLgas(values.stateOfOrigin || item.stateOfOrigin);
  return <div className="admissions-detail-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><section className="admissions-detail-drawer admissions-print-card" role="dialog" aria-modal="true" aria-label={`Applicant details: ${item.firstName} ${item.lastName}`}>
    <header className="admissions-detail-header"><div><span className="eyebrow">APPLICANT RECORD</span><h2>{item.firstName} {item.lastName}</h2><b>{item.applicantNumber}</b></div><button type="button" aria-label="Close applicant details" onClick={onClose}><X size={18}/></button></header>
    {editing ? <form className="admissions-edit-form" onSubmit={submit}><div className="admissions-edit-section">Student information</div><label>First name<input name="firstName" value={values.firstName || ''} onChange={change} required maxLength="80"/></label><label>Middle name<input name="middleName" value={values.middleName || ''} onChange={change} maxLength="80"/></label><label>Last name<input name="lastName" value={values.lastName || ''} onChange={change} required maxLength="80"/></label><label>Email<input name="email" type="email" value={values.email || ''} onChange={change} required/></label><label>Phone<input name="phone" value={values.phone || ''} onChange={change} required/></label><label>Gender<select name="gender" value={values.gender} onChange={change}><option>Male</option><option>Female</option></select></label><label>Date of birth<input name="dateOfBirth" type="date" value={values.dateOfBirth} onChange={change} required/></label><label>Class applying for<select name="classAppliedFor" value={values.classAppliedFor} onChange={change}>{classes.map(value => <option key={value}>{value}</option>)}</select></label><div className="admissions-edit-section">Parent, guardian and location</div><label>Parent / guardian name<input name="guardianName" value={values.guardianName || ''} onChange={change} required/></label><label>Parent phone<input name="guardianPhone" value={values.guardianPhone || ''} onChange={change} required/></label><label>Parent email<input name="guardianEmail" type="email" value={values.guardianEmail || ''} onChange={change}/></label><label>State<select name="stateOfOrigin" value={values.stateOfOrigin} onChange={change}>{states.map(state => <option key={state.name}>{state.name}</option>)}</select></label><label>LGA<select name="lga" value={values.lga} onChange={change}>{stateLgas.map(value => <option key={value}>{value}</option>)}</select></label><label className="edit-wide">Home address<textarea name="homeAddress" value={values.homeAddress || ''} onChange={change} rows="2" required/></label><div className="admissions-edit-section">Application decision and examination schedule</div><label>Application status<select name="status" value={values.status} onChange={change}>{statuses.map(value => <option key={value}>{value}</option>)}</select></label><label>Exam status<select name="examStatus" value={values.examStatus || 'Not Yet Announced'} onChange={change}><option>Not Yet Announced</option><option>Scheduled</option><option>Completed</option></select></label><label>Exam date<input name="examDate" type="date" value={values.examDate} onChange={change}/></label><label>Exam time<input name="examTime" value={values.examTime || ''} onChange={change} placeholder="9:00 AM"/></label><label className="edit-wide">Exam venue<input name="examVenue" value={values.examVenue || ''} onChange={change}/></label><label className="edit-wide">Exam instructions<textarea name="examInstructions" value={values.examInstructions || ''} onChange={change} rows="3" maxLength="2000"/></label><label className="edit-wide">Status update note (optional)<textarea value={note} onChange={event => setNote(event.target.value)} rows="2" maxLength="500" placeholder="Internal note recorded in status history"/></label><div className="admissions-detail-actions"><button className="button button-blue" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save applicant changes'}</button><button className="button button-outline" type="button" onClick={onClose}>Cancel</button></div></form> : <><div className="admissions-detail-scroll"><div className="admissions-detail-status"><span className="status-pill">{item.status}</span><span>Submitted {displayDate(item.createdAt)} · Session {item.admissionSession}</span></div><div className="admissions-detail-grid">{[['Email', item.email], ['Phone', item.phone], ['Gender', item.gender], ['Date of birth', displayDate(item.dateOfBirth)], ['Class applying for', item.classAppliedFor], ['Parent / guardian', item.guardianName], ['Guardian phone', item.guardianPhone], ['Guardian email', item.guardianEmail || '—'], ['State', item.stateOfOrigin], ['LGA', item.lga], ['Home address', item.homeAddress], ['Examination status', item.examStatus || 'Not Yet Announced'], ['Examination date', displayDate(item.examDate)], ['Examination time', item.examTime || 'Not Yet Announced'], ['Examination venue', item.examVenue || 'Not Yet Announced'], ['Instructions', item.examInstructions || 'Not Yet Announced']].map(([label, value]) => <div key={label}><span>{label}</span><b>{value}</b></div>)}</div><h3>Status history</h3>{(item.statusHistory || []).map((entry, index) => <div className="admissions-history-item" key={`${entry.status}-${index}`}><b>{entry.status}</b><span>{entry.note || 'Status updated'}</span><small>{entry.changedAt ? new Date(entry.changedAt).toLocaleString() : ''}</small></div>)}</div><div className="admissions-detail-actions"><button className="button button-blue" type="button" onClick={onEdit}><FilePenLine size={14}/> Edit & manage</button><button className="button button-outline" type="button" onClick={() => window.print()}><Printer size={14}/> Print details</button><button className="button button-outline" type="button" onClick={onClose}>Close</button></div></>}
  </section></div>;
}
