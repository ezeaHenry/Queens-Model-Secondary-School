import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, CircleHelp, ShieldCheck } from 'lucide-react';
import { Brand } from './components/Brand.jsx';
import './admin-login.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export default function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const signIn = async event => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API}/auth/admin-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Unable to verify administrator credentials.');
      if (!['administrator', 'super_admin'].includes(result.user?.role)) throw new Error('This account does not have administrator access.');
      sessionStorage.setItem('qmsToken', result.token);
      navigate('/admin/dashboard', { replace: true });
    } catch (loginError) {
      setError(loginError.message === 'Failed to fetch' ? 'The school portal is unavailable. Please try again later.' : loginError.message);
    } finally {
      setLoading(false);
    }
  };

  return <div className="portal-page admin-login-page">
    <div className="portal-left"><Brand/><div className="portal-art"><div className="portal-art-orbit">Q</div><div className="portal-art-content"><div className="eyebrow eyebrow-light">SECURE SCHOOL ADMINISTRATION</div><h1>Lead with<br/><em>confidence.</em></h1><p>Queens Model School administration tools are available to verified administrators only.</p><div className="portal-feature"><span><ShieldCheck size={18}/></span>Protected access · encrypted credentials</div></div><div className="portal-bottom"><span>Queens Model School</span><span>Administration portal</span></div></div></div>
    <div className="portal-right"><Link to="/portal" className="back-home"><ChevronLeft size={16}/> Back to school portal</Link><form className="login-form admin-login-form" onSubmit={signIn}>
      <div className="admin-login-mark"><ShieldCheck size={22}/></div><div className="eyebrow">ADMINISTRATOR ACCESS</div><h2>Sign in to administration</h2><p>Use your registered administrator email and password.</p>
      <label>Email address<input required type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} placeholder="name@queensmodel.edu.ng"/></label>
      <label>Password<input required type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password"/></label>
      {error && <div className="login-error" role="alert"><CircleHelp size={16}/>{error}</div>}
      <button className="button button-blue login-submit" type="submit" disabled={loading}>{loading ? 'Verifying access…' : 'Sign in securely'} <ArrowRight size={16}/></button>
      <div className="secure-note"><ShieldCheck size={14}/> Administrator access is verified by the school API.</div>
      <div className="login-help">Need help accessing your administrator account? <a href="mailto:hello@queensmodel.edu.ng?subject=Administrator%20account%20recovery">Contact the school office</a></div>
    </form></div>
  </div>;
}
