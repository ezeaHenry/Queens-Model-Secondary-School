import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, CircleHelp, ClipboardCheck, GraduationCap, ShieldCheck } from 'lucide-react';
import { Brand } from './components/Brand.jsx';
import './signup.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export default function SignupPortal() {
  const [role, setRole] = useState('student');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [children, setChildren] = useState('');
  const [message, setMessage] = useState('');

  const submit = async event => {
    event.preventDefault(); setLoading(true); setError('');
    if (password !== confirmPassword) { setError('Passwords do not match.'); setLoading(false); return; }
    const studentAdmissionNumbers = children.split(/[\n,]+/).map(value => value.trim()).filter(Boolean);
    const payload = { name, email, phone, password, requestedRole: role, ...(role === 'student' ? { admissionNumber } : { studentAdmissionNumbers }), message };
    try {
      const response = await fetch(`${API}/account-requests`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Unable to submit your access request.');
      setSent(true);
    } catch (requestError) {
      setError(requestError.message === 'Failed to fetch' ? 'The school portal is unavailable. Please try again later.' : requestError.message);
    } finally { setLoading(false); }
  };

  return <div className="portal-page"><div className="portal-left"><Brand/><div className="portal-art"><div className="portal-art-orbit">Q</div><div className="portal-art-content"><div className="eyebrow eyebrow-light">JOIN YOUR QUEENS COMMUNITY</div><h1>Your school life,<br/>all in <em>one place.</em></h1><p>Request secure access to learning updates, school announcements and family services.</p><div className="portal-feature"><span><ClipboardCheck size={18}/></span>Access is approved by the school office</div></div><div className="portal-bottom"><span>Queens Model School</span><span>Learning for a brighter future</span></div></div></div>
    <div className="portal-right"><Link to="/portal" className="back-home"><ChevronLeft size={16}/> Back to sign in</Link><form className="login-form signup-form" onSubmit={submit}><div className="login-mark"><GraduationCap/></div><div className="eyebrow">PORTAL REGISTRATION</div><h2>Request an account</h2><p>Share your details and the school office will verify your information.</p>
      {sent ? <div className="signup-success"><span><Check size={18}/></span><h3>Request received</h3><p>Thanks, {name.split(' ')[0] || 'there'}. The school will verify your details before activating your account. You can sign in with your chosen password after approval.</p><Link className="button button-blue" to="/portal">Return to sign in <ArrowRight size={15}/></Link></div> : <>
        <label>Account type<select value={role} onChange={event => setRole(event.target.value)}><option value="student">Student</option><option value="parent">Parent / guardian</option></select></label>
        <label>Full name<input value={name} onChange={event => setName(event.target.value)} required maxLength="160" autoComplete="name" placeholder="Your full name"/></label>
        <label>Email address<input value={email} onChange={event => setEmail(event.target.value)} required type="email" autoComplete="email" placeholder="you@example.com"/></label>
        <label>Phone number<input value={phone} onChange={event => setPhone(event.target.value)} required type="tel" maxLength="40" autoComplete="tel" placeholder="+234"/></label>
        {role === 'student' ? <label>Admission number<input value={admissionNumber} onChange={event => setAdmissionNumber(event.target.value)} maxLength="40" required placeholder="Your school admission number"/></label> : <label>Children’s admission number(s)<textarea value={children} onChange={event => setChildren(event.target.value)} rows="2" maxLength="400" required placeholder="Enter one or more admission numbers"/><small>Separate multiple numbers with commas.</small></label>}
        <label>Password<input value={password} onChange={event => setPassword(event.target.value)} required type="password" minLength="12" autoComplete="new-password" placeholder="Create a strong password"/><small>At least 12 characters with uppercase, lowercase, a number, and a symbol.</small></label>
        <label>Confirm password<input value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required type="password" minLength="12" autoComplete="new-password" placeholder="Enter the password again"/></label>
        <label>Additional information <span className="optional-label">(optional)</span><textarea value={message} onChange={event => setMessage(event.target.value)} rows="2" maxLength="1000" placeholder="Anything that will help us verify your details"/></label>
        <div className="signup-security"><ShieldCheck size={15}/>{role === 'student' ? 'Your account stays inactive until the school verifies your admission number and approves access.' : 'Your account stays inactive until the school verifies your details and links your children’s existing student records.'}</div>
        {error && <div className="login-error"><CircleHelp size={16}/>{error}</div>}
        <button className="button button-blue login-submit" type="submit" disabled={loading}>{loading ? 'Sending request…' : 'Request portal access'} <ArrowRight size={16}/></button>
      </>}
      <div className="login-help">Already have an account? <Link to="/portal">Sign in</Link></div>
    </form></div></div>;
}
