import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ChevronLeft, CircleHelp, GraduationCap, ShieldCheck } from 'lucide-react';
import { Brand } from './components/Brand.jsx';
import locations from 'nigeria-state-lga-data';
import './admission-portal.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const classes = ['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'];
const states = locations.getStatesData();
const initialValues = { firstName: '', middleName: '', lastName: '', email: '', phone: '', gender: '', dateOfBirth: '', guardianName: '', guardianPhone: '', guardianEmail: '', stateOfOrigin: '', lga: '', homeAddress: '', classAppliedFor: '', password: '', confirmPassword: '' };

export default function AdmissionApplication() {
  const navigate = useNavigate();
  const [values, setValues] = useState(initialValues);
  const [config, setConfig] = useState(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const lgas = useMemo(() => states.find(state => state.name === values.stateOfOrigin)?.lgas || [], [values.stateOfOrigin]);

  useEffect(() => {
    fetch(`${API}/admissions/config`)
      .then(async response => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.message || 'Admission settings are unavailable.');
        setConfig(result);
      })
      .catch(loadError => setError(loadError.message === 'Failed to fetch' ? 'The school application service is unavailable. Please try again later.' : loadError.message))
      .finally(() => setLoadingConfig(false));
  }, []);

  const change = event => {
    const { name, value } = event.target;
    setValues(current => ({ ...current, [name]: value, ...(name === 'stateOfOrigin' ? { lga: '' } : {}) }));
  };

  const submit = async event => {
    event.preventDefault();
    setError('');
    if (values.password !== values.confirmPassword) { setError('The passwords do not match.'); return; }
    if (values.password.length < 12 || !/[a-z]/.test(values.password) || !/[A-Z]/.test(values.password) || !/\d/.test(values.password) || !/[^A-Za-z0-9]/.test(values.password)) {
      setError('Use at least 12 characters with uppercase and lowercase letters, a number, and a symbol.'); return;
    }
    setSubmitting(true);
    const { confirmPassword, ...payload } = values;
    try {
      const response = await fetch(`${API}/admissions/applications`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || 'Your application could not be submitted.');
      sessionStorage.setItem('qmsToken', result.token);
      navigate('/applicant/dashboard', { replace: true, state: { welcome: true, applicantNumber: result.applicant?.applicantNumber } });
    } catch (submitError) {
      setError(submitError.message === 'Failed to fetch' ? 'The school application service could not be reached. Please try again.' : submitError.message);
    } finally { setSubmitting(false); }
  };

  const closed = config && (!config.applicationsEnabled || (config.applicationOpens && Date.now() < new Date(config.applicationOpens).getTime()) || (config.applicationCloses && Date.now() > new Date(config.applicationCloses).getTime()));
  return <main className="admission-application-page">
    <header className="admission-application-header"><Brand/><Link to="/admissions" className="back-home"><ChevronLeft size={16}/> Admissions information</Link></header>
    <section className="admission-application-hero"><div className="admission-application-hero-copy"><span className="eyebrow eyebrow-light">YOUR NEXT CHAPTER STARTS HERE</span><h1>Begin your<br/><em>Queens journey.</em></h1><p>Complete this secure form to apply for admission. Your entrance examination number and applicant dashboard are created automatically when you submit.</p><div className="portal-feature"><span><ShieldCheck size={18}/></span>Your details are protected and visible only to you and authorized admissions staff.</div></div><div className="admission-application-hero-mark">Q</div></section>
    <section className="admission-form-wrap"><div className="admission-form-heading"><div><div className="eyebrow">ONLINE ADMISSION APPLICATION</div><h2>Student application</h2><p>All fields marked required must be completed. Admission session: <b>{config?.admissionSession || 'Loading…'}</b></p></div><span className="admission-form-badge"><GraduationCap size={17}/> Secure application</span></div>
      {config && closed && <div className="admission-form-alert" role="status">Online applications are currently closed. Please contact the school office for assistance.</div>}
      {loadingConfig && <div className="admission-form-loading">Checking current application window…</div>}
      <form className="admission-form" onSubmit={submit}>
        <FormSection number="01" title="Student personal information" description="Enter the applicant’s legal details."/>
        <div className="admission-fields"><Field label="First name"><input name="firstName" value={values.firstName} onChange={change} autoComplete="given-name" maxLength="80" required/></Field><Field label="Middle name" optional><input name="middleName" value={values.middleName} onChange={change} autoComplete="additional-name" maxLength="80"/></Field><Field label="Last name"><input name="lastName" value={values.lastName} onChange={change} autoComplete="family-name" maxLength="80" required/></Field><Field label="Email address"><input name="email" value={values.email} onChange={change} type="email" autoComplete="email" maxLength="254" required/></Field><Field label="Phone number"><input name="phone" value={values.phone} onChange={change} type="tel" autoComplete="tel" inputMode="tel" pattern="[+()0-9.\\-\\s]{7,40}" title="Enter a valid phone number." maxLength="40" required/></Field><Field label="Gender"><select name="gender" value={values.gender} onChange={change} required><option value="">Select gender</option><option>Male</option><option>Female</option></select></Field><Field label="Date of birth"><input name="dateOfBirth" value={values.dateOfBirth} onChange={change} type="date" autoComplete="bday" max={new Date().toISOString().slice(0, 10)} required/></Field></div>
        <FormSection number="02" title="Parent or guardian" description="Provide an adult contact for admissions communication."/>
        <div className="admission-fields"><Field label="Parent / guardian full name"><input name="guardianName" value={values.guardianName} onChange={change} autoComplete="name" maxLength="160" required/></Field><Field label="Parent / guardian phone"><input name="guardianPhone" value={values.guardianPhone} onChange={change} type="tel" inputMode="tel" pattern="[+()0-9.\\-\\s]{7,40}" title="Enter a valid phone number." maxLength="40" required/></Field><Field label="Parent / guardian email" optional><input name="guardianEmail" value={values.guardianEmail} onChange={change} type="email" maxLength="254"/></Field></div>
        <FormSection number="03" title="Residential information" description="Choose the applicant’s state first to see its local government areas."/>
        <div className="admission-fields"><Field label="State of origin"><select name="stateOfOrigin" value={values.stateOfOrigin} onChange={change} required><option value="">Select state or FCT</option>{states.map(state => <option key={state.name} value={state.name}>{state.name === 'Federal Capital Territory' ? 'FCT — Federal Capital Territory' : state.name}</option>)}</select></Field><Field label="Local government area"><select name="lga" value={values.lga} onChange={change} required disabled={!values.stateOfOrigin}><option value="">{values.stateOfOrigin ? 'Select LGA' : 'Select a state first'}</option>{lgas.map(lga => <option key={lga}>{lga}</option>)}</select></Field><Field label="Student home address" wide><textarea name="homeAddress" value={values.homeAddress} onChange={change} autoComplete="street-address" rows="3" maxLength="500" required/></Field></div>
        <FormSection number="04" title="Admission details and account" description="Select the entry class and create a password for your personal applicant dashboard."/>
        <div className="admission-fields"><Field label="Class applying for"><select name="classAppliedFor" value={values.classAppliedFor} onChange={change} required><option value="">Select class</option>{classes.map(item => <option key={item}>{item}</option>)}</select></Field><Field label="Create password"><input name="password" value={values.password} onChange={change} type="password" autoComplete="new-password" minLength="12" required/><small>12+ characters, uppercase/lowercase, number and symbol.</small></Field><Field label="Confirm password"><input name="confirmPassword" value={values.confirmPassword} onChange={change} type="password" autoComplete="new-password" minLength="12" required/></Field></div>
        {error && <div className="admission-form-error" role="alert"><CircleHelp size={17}/>{error}</div>}
        <div className="admission-submit-row"><p><ShieldCheck size={15}/> On submission, your unique examination number and applicant account are created securely.</p><button className="button button-blue" type="submit" disabled={submitting || loadingConfig || Boolean(closed)}>{submitting ? 'Submitting application…' : 'Submit application'} <ArrowRight size={16}/></button></div>
      </form>
    </section>
    <footer className="admission-application-footer"><span>© {new Date().getFullYear()} Queens Model School</span><span><CheckCircle2 size={14}/> Secure applicant access</span></footer>
  </main>;
}

function FormSection({ number, title, description }) { return <div className="admission-section-title"><span>{number}</span><div><h3>{title}</h3><p>{description}</p></div></div>; }
function Field({ label, optional = false, wide = false, children }) { return <label className={`admission-field${wide ? ' field-wide' : ''}`}><span>{label}{optional && <i>Optional</i>}</span>{children}</label>; }
