import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Gift, Lock, Mail, User } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { AuthLayout, AuthTabs, ChannelsPanel } from '../components/auth/AuthLayout';
import { AuthField, PasswordStrength } from '../components/auth/AuthField';
import { toast } from 'sonner';
import OtpVerification from '../components/auth/OtpVerification';

// Free credits for new accounts, as set on the Admin page (nothing is shown if they can't be loaded)
const useFreeCredits = () => {
  const [text, setText] = useState('');
  useEffect(() => {
    let alive = true;
    api.get('/public/plans').then(({ data }) => {
      const c = data?.signupCredits || {};
      const parts = [['post', 'AI post'], ['image', 'AI image'], ['video', 'AI video']]
        .filter(([k]) => c[k] > 0).map(([k, label]) => `${c[k]} ${label}${c[k] === 1 ? '' : 's'}`);
      if (alive && parts.length) setText(parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return text;
};

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [challenge, setChallenge] = useState(null); // 🆕 two-step verification step
  
  const { register, verifyOtp, resendOtp } = useAuth();
  const navigate = useNavigate();
  const freeCredits = useFreeCredits();
 
  // Typing in a box removes its old error message
  const edit = (field, set) => (value) => {
    set(value);
    setErrors((prev) => ({ ...prev, [field]: undefined, form: undefined }));
  };

  const validate = () => {
    const newErrors = {};
    if (!name) newErrors.name = 'Name is required';
    if (!email) newErrors.email = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(email)) newErrors.email = 'Invalid email format';
    if (!password) newErrors.password = 'Password is required';
    else if (password.length < 6) newErrors.password = 'Password must be at least 6 characters';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };
 
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
 
    setLoading(true);
    try {
      const result = await register(name.trim(), email.trim(), password);
      if (result?.otpRequired) {
        setChallenge(result);
        toast.success(`We emailed a 6-digit code to ${result.email}`);
        return;
      }
      toast.success('Account created successfully!');
      navigate('/dashboard');
    } catch (error) {
      const message = error.response?.data?.detail || 'Registration failed';
      toast.error(message);
      setErrors({ form: message });
    } finally {
      setLoading(false);
    }
  };
  // 🆕 Step 2: check the emailed code
  const handleVerify = async (code, rememberDevice) => {
    await verifyOtp({ challengeId: challenge.challengeId, code, rememberDevice, email: challenge.loginEmail });
    toast.success('Account created successfully!');
    navigate('/dashboard');
  };
  return (
    <AuthLayout headline="Make one post. Share it on all your channels." panel={<ChannelsPanel />}>
      {challenge ? (
        <OtpVerification
          key={challenge.challengeId}
          challenge={challenge}
          onVerify={handleVerify}
          onResend={() => resendOtp(challenge.challengeId)}
          onBack={() => { setChallenge(null); setErrors({}); }}
          title="Verify your email"
          submitLabel="Verify & create account"
          backLabel="Change details"
        />
      ) : (
        <>
          <AuthTabs />
          <h1 className="font-heading text-[1.75rem] font-bold leading-tight tracking-tight text-slate-900 sm:text-[2rem]">Create your account</h1>
          {freeCredits ? (
            <p className="mt-3 flex items-center gap-3 rounded-2xl p-3 text-sm text-slate-800 [background:var(--grad-soft)]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white sh-grad-logo"><Gift className="h-[18px] w-[18px]" /></span>
              <span>Your account comes with <strong className="font-semibold">{freeCredits}</strong> for free.</span>
            </p>
          ) : (
            <p className="mt-1.5 text-slate-600">Free to start. You only need an email address.</p>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
            <AuthField id="name" label="Full name" icon={User} valid={name.trim().length > 1} value={name} onChange={edit('name', setName)} error={errors.name} autoComplete="name" data-testid="register-name" />
            <AuthField id="email" label="Email" icon={Mail} type="email" valid={/^\S+@\S+\.\S{2,}$/.test(email)} value={email} onChange={edit('email', setEmail)} error={errors.email} autoComplete="email" placeholder="you@example.com" data-testid="register-email" />
            <AuthField id="password" label="Password" icon={Lock} type="password" value={password} onChange={edit('password', setPassword)} error={errors.password} autoComplete="new-password" data-testid="register-password" />
            <PasswordStrength value={password} />

            {errors.form && (
              <div role="alert" className="sh-callout border-red-200 bg-red-50">
                <p className="text-red-700">{errors.form}</p>
              </div>
            )}

            <Button type="submit" data-testid="register-submit" disabled={loading} className="group h-12 w-full rounded-xl text-base">
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  Creating account…
                </span>
              ) : (
                <>Create account <ArrowRight className="h-[18px] w-[18px] transition-transform group-hover:translate-x-1" /></>
              )}
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
