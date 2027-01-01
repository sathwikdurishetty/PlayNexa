export const showToast = (message, variant = 'info', durationMs = 4000) => {
  let stack = document.getElementById('pn-toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'pn-toast-stack';
    stack.style.cssText =
      'position:fixed;bottom:24px;right:24px;z-index:9999;display:flex;flex-direction:column;gap:10px;max-width:360px;';
    document.body.appendChild(stack);
  }

  const toast = document.createElement('div');
  const borderColor =
    variant === 'error'
      ? 'rgba(194,90,90,0.6)'
      : variant === 'success'
      ? 'rgba(78,154,111,0.6)'
      : 'rgba(184,142,86,0.5)';

  toast.style.cssText = `background:#121216;color:#F5F2EB;border:1px solid ${borderColor};padding:14px 18px;border-radius:4px;font-size:0.875rem;box-shadow:0 14px 36px rgba(0,0,0,0.6);`;
  toast.textContent = message;
  stack.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, durationMs);
};

export const setButtonLoading = (button, isLoading, loadingText = 'Processing...') => {
  if (!button) return;
  if (isLoading) {
    button.dataset.originalText = button.textContent;
    button.textContent = loadingText;
    button.disabled = true;
    button.style.opacity = '0.7';
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
    button.style.opacity = '1';
  }
};
