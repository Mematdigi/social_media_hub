import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { AuthLayout, AuthTabs, WeekPanel } from '../components/auth/AuthLayout';
import { AuthField } from '../components/auth/AuthField';
import { toast } from 'sonner';
import OtpVerification from '../components/auth/OtpVerification';

// "Remember my email" keeps only the address in this browser, never the password
const EMAIL_KEY = 'socialhub_login_email';
const savedEmail = () => { try { return localStorage.getItem(EMAIL_KEY) || ''; } catch { return ''; } };
const saveEmail = (email) => { try { if (email) localStorage.setItem(EMAIL_KEY, email); else localStorage.removeItem(EMAIL_KEY); } catch { /* storage blocked */ } };

const greeting = () => {
  const h = new Date().getHours();
  return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function Login() {
  const [email, setEmail] = useState(savedEmail);
  const [rememberEmail, setRememberEmail] = useState(() => Boolean(savedEmail()));
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [challenge, setChallenge] = useState(null); // 🆕 two-step verification step
  
  const { login, verifyOtp, resendOtp } = useAuth();
  const navigate = useNavigate();

  // Typing in a box removes its old error message
  const edit = (field, set) => (value) => {
    set(value);
    setErrors((prev) => ({ ...prev, [field]: undefined, form: undefined }));
  };

  const validate = () => {
    const newErrors = {};
    if (!email) newErrors.email = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(email)) newErrors.email = 'Invalid email format';
    if (!password) newErrors.password = 'Password is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const result = await login(email.trim(), password);
      saveEmail(rememberEmail ? email.trim() : '');
      if (result?.otpRequired) {
        setChallenge(result);
        toast.success(`We emailed a 6-digit code to ${result.email}`);
        return;
      }
      toast.success('Welcome back!');
      navigate('/dashboard');
    } catch (error) {
      const message = error.response?.data?.detail || 'Login failed';
      toast.error(message);
      setErrors({ form: message });
    } finally {
      setLoading(false);
    }
  };

  // 🆕 Step 2: check the emailed code
  const handleVerify = async (code, rememberDevice) => {
    await verifyOtp({ challengeId: challenge.challengeId, code, rememberDevice, email: challenge.loginEmail });
    toast.success('Welcome back!');
    navigate('/dashboard');
  };

  return (
    <AuthLayout headline="Your week of posts, planned and ready" panel={<WeekPanel />}>
      {challenge ? (
        <OtpVerification
          key={challenge.challengeId}
          challenge={challenge}
          onVerify={handleVerify}
          onResend={() => resendOtp(challenge.challengeId)}
          onBack={() => { setChallenge(null); setErrors({}); }}
          showRemember
          submitLabel="Verify & sign in"
          backLabel="Back to sign in"
        />
      ) : (
        <>
          <AuthTabs />
          <h1 className="font-heading text-[1.75rem] font-bold leading-tight tracking-tight text-slate-900 sm:text-[2rem]">{greeting()}</h1>
          <p className="mt-1.5 text-slate-600">Sign in to pick up where you left off.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <AuthField id="email" label="Email" icon={Mail} type="email" valid={/^\S+@\S+\.\S{2,}$/.test(email)} value={email} onChange={edit('email', setEmail)} error={errors.email} autoComplete="email" placeholder="you@example.com" data-testid="login-email" />
            <AuthField id="password" label="Password" icon={Lock} type="password" value={password} onChange={edit('password', setPassword)} error={errors.password} autoComplete="current-password" data-testid="login-password" />

            <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-3 text-sm text-slate-700">
              <input type="checkbox" checked={rememberEmail} onChange={(e) => setRememberEmail(e.target.checked)} className="h-5 w-5 rounded accent-indigo-600" />
              Remember my email on this device
            </label>

            {errors.form && (
              <div role="alert" className="sh-callout border-red-200 bg-red-50">
                <p className="text-red-700">{errors.form}</p>
              </div>
            )}

            <Button type="submit" data-testid="login-submit" disabled={loading} className="group h-12 w-full rounded-xl text-base">
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  Signing in…
                </span>
              ) : (
                <>Sign in <ArrowRight className="h-[18px] w-[18px] transition-transform group-hover:translate-x-1" /></>
              )}
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
