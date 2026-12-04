import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../layouts/AuthLayout.jsx';
import { Button } from '../components/common/Button.jsx';
import { Input } from '../components/forms/Input.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';

export function Login() {
  const { isAuthenticated, isLoading: authLoading, login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!authLoading && isAuthenticated) {
    const redirectTo = location.state?.from?.pathname || '/dashboard';
    return <Navigate to={redirectTo} replace />;
  }

  const validate = () => {
    const errors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Password is required.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      addToast({ title: 'Signed in', message: 'Welcome back to ResolveIQ.', variant: 'success' });
      const redirectTo = location.state?.from?.pathname || '/dashboard';
      navigate(redirectTo, { replace: true });
    } catch (error) {
      if (error.code === 'NETWORK_ERROR' || error.status === 0) {
        setFormError('Network error: unable to reach the ResolveIQ server. Please try again.');
      } else {
        setFormError(error.message || 'Invalid email or password.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <div className="auth-brand">
        <div className="app-brand-mark">RQ</div>
        <div>
          <div className="app-brand-title">ResolveIQ</div>
          <div className="form-hint">Supplier Quality Recovery System</div>
        </div>
      </div>

      <h1 style={{ fontSize: 'var(--text-lg)', marginBottom: '4px' }}>Sign in to your workspace</h1>
      <p className="page-subtitle" style={{ marginBottom: '20px' }}>
        Enter your corporate email and password to continue.
      </p>

      {formError && (
        <div className="alert alert--error" role="alert" style={{ marginBottom: '16px' }}>
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <Input
          id="login-email"
          name="email"
          type="email"
          label="Work Email"
          required
          autoComplete="email"
          placeholder="name@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          disabled={submitting}
        />

        <div className="form-field">
          <label className="form-label" htmlFor="login-password">
            Password <span className="form-required">*</span>
          </label>
          <div className="password-input-wrap">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              className={`form-control ${fieldErrors.password ? 'form-control--error' : ''}`.trim()}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.password)}
            />
            <button
              type="button"
              className="btn btn-ghost password-toggle-btn"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          {fieldErrors.password && <span className="form-error">{fieldErrors.password}</span>}
        </div>

        <Button
          type="submit"
          variant="primary"
          disabled={submitting || authLoading}
          style={{ width: '100%', marginTop: '8px' }}
        >
          {submitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
  );
}
