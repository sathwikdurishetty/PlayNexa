import { apiRequest } from '../core/api.js';
import { setButtonLoading } from '../core/toast.js';

const mode = document.body.dataset.authMode;
const alertBox = document.getElementById('auth-alert');

const showAlert = (message, isSuccess = false) => {
  if (!alertBox) return;
  alertBox.textContent = message;
  alertBox.classList.add('is-visible');
  alertBox.classList.toggle('is-success', isSuccess);
};

const clearAlert = () => {
  if (!alertBox) return;
  alertBox.textContent = '';
  alertBox.classList.remove('is-visible', 'is-success');
};

const getNextRedirect = (fallback) => {
  const params = new URLSearchParams(window.location.search);
  const next = params.get('next');
  return next && next.startsWith('/') ? next : fallback;
};

if (mode === 'customer-login') {
  const form = document.getElementById('login-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const btn = form.querySelector('button[type="submit"]');
    setButtonLoading(btn, true, 'Signing In...');

    try {
      const formData = new FormData(form);
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: {
          email: formData.get('email'),
          password: formData.get('password'),
        },
      });
      window.location.href = getNextRedirect('/pages/dashboard.html');
    } catch (error) {
      showAlert(error.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });
}

if (mode === 'admin-login') {
  const form = document.getElementById('admin-login-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const btn = form.querySelector('button[type="submit"]');
    setButtonLoading(btn, true, 'Authenticating...');

    try {
      const formData = new FormData(form);
      await apiRequest('/api/auth/admin/login', {
        method: 'POST',
        body: {
          email: formData.get('email'),
          password: formData.get('password'),
        },
      });
      window.location.href = getNextRedirect('/pages/admin/overview.html');
    } catch (error) {
      showAlert(error.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });
}

if (mode === 'customer-register') {
  const regForm = document.getElementById('register-form');
  const otpForm = document.getElementById('otp-form');
  const resendBtn = document.getElementById('resend-otp-btn');
  let pendingEmail = '';

  regForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const btn = regForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true, 'Creating Account...');

    try {
      const formData = new FormData(regForm);
      pendingEmail = String(formData.get('email') || '').trim();
      await apiRequest('/api/auth/register', {
        method: 'POST',
        body: {
          fullName: formData.get('fullName'),
          email: pendingEmail,
          phone: formData.get('phone') || '',
          password: formData.get('password'),
        },
      });

      regForm.classList.add('is-hidden');
      otpForm.classList.remove('is-hidden');
      document.getElementById('register-heading').textContent = 'Verify your email';
      document.getElementById('register-subheading').textContent = `Enter the 6-digit OTP sent to ${pendingEmail}`;
      showAlert('Verification code sent. Please check your email inbox.', true);
    } catch (error) {
      showAlert(error.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  otpForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const btn = otpForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true, 'Verifying...');

    try {
      const formData = new FormData(otpForm);
      await apiRequest('/api/auth/verify-otp', {
        method: 'POST',
        body: {
          email: pendingEmail,
          otp: formData.get('otp'),
        },
      });
      showAlert('Email verified! Redirecting to sign in...', true);
      setTimeout(() => {
        window.location.href = '/pages/login.html';
      }, 1000);
    } catch (error) {
      showAlert(error.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  resendBtn?.addEventListener('click', async () => {
    clearAlert();
    setButtonLoading(resendBtn, true, 'Sending...');
    try {
      await apiRequest('/api/auth/resend-otp', {
        method: 'POST',
        body: { email: pendingEmail },
      });
      showAlert('A new verification code has been sent.', true);
    } catch (error) {
      showAlert(error.message);
    } finally {
      setButtonLoading(resendBtn, false);
    }
  });
}

if (mode === 'forgot-password') {
  const forgotForm = document.getElementById('forgot-form');
  const resetForm = document.getElementById('reset-form');
  let recoveryEmail = '';

  forgotForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const btn = forgotForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true, 'Sending Code...');

    try {
      const formData = new FormData(forgotForm);
      recoveryEmail = String(formData.get('email') || '').trim();
      const res = await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: recoveryEmail },
      });
      forgotForm.classList.add('is-hidden');
      resetForm.classList.remove('is-hidden');
      showAlert(res.message, true);
    } catch (error) {
      showAlert(error.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });

  resetForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const btn = resetForm.querySelector('button[type="submit"]');
    setButtonLoading(btn, true, 'Updating Password...');

    try {
      const formData = new FormData(resetForm);
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: {
          email: recoveryEmail,
          otp: formData.get('otp'),
          newPassword: formData.get('newPassword'),
        },
      });
      showAlert('Password reset successful! Redirecting to login...', true);
      setTimeout(() => {
        window.location.href = '/pages/login.html';
      }, 1000);
    } catch (error) {
      showAlert(error.message);
    } finally {
      setButtonLoading(btn, false);
    }
  });
}
