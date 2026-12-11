/**
 * Validasi sisi klien dan indikator kekuatan password untuk halaman Login & Registrasi.
 */
(function () {
  // 1. Validasi dasar form Login
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const errorBanner = document.getElementById('login-error-banner');
    const errorText = errorBanner ? errorBanner.querySelector('[data-login-error-text]') : null;

    loginForm.addEventListener('submit', function (e) {
      const userVal = usernameInput ? usernameInput.value.trim() : '';
      const passVal = passwordInput ? passwordInput.value : '';
      if (!userVal || !passVal) {
        e.preventDefault();
        if (errorBanner) {
          if (errorText) errorText.textContent = 'Username atau password salah';
          errorBanner.classList.remove('hidden');
          errorBanner.classList.add('flex');
        }
      }
    });
  }

  // 2. Validasi dan Password Strength Bar pada form Registrasi
  const registerForm = document.getElementById('register-form');
  if (!registerForm) return;

  const fullName = document.getElementById('full-name');
  const username = document.getElementById('username');
  const password = document.getElementById('password');
  const confirmPassword = document.getElementById('confirm-password');
  const confirmData = document.getElementById('confirm-data');
  const submitBtn = document.getElementById('submit-btn');

  const seg1 = document.getElementById('strength-seg-1');
  const seg2 = document.getElementById('strength-seg-2');
  const seg3 = document.getElementById('strength-seg-3');
  const strengthLabel = document.getElementById('strength-label');

  // Lacak field yang sudah disentuh agar error klien tidak langsung muncul saat form masih kosong
  const touched = new Set();

  function setFieldError(inputEl, errorId, message) {
    const errEl = document.getElementById(errorId);
    if (!inputEl || !errEl) return;
    const textEl = errEl.querySelector('[data-error-text]');

    if (message) {
      if (textEl) textEl.textContent = message;
      errEl.classList.remove('hidden');
      errEl.classList.add('flex');
      inputEl.setAttribute('aria-invalid', 'true');
      inputEl.classList.remove('border-border', 'focus:border-primary', 'focus:ring-primary-light');
      inputEl.classList.add('border-error', 'focus:border-error', 'focus:ring-error-container');
    } else {
      errEl.classList.add('hidden');
      errEl.classList.remove('flex');
      inputEl.removeAttribute('aria-invalid');
      inputEl.classList.remove('border-error', 'focus:border-error', 'focus:ring-error-container');
      inputEl.classList.add('border-border', 'focus:border-primary', 'focus:ring-primary-light');
    }
  }

  function updateStrength(val) {
    if (!seg1 || !seg2 || !seg3 || !strengthLabel) return;
    const reset = 'h-1.5 rounded-full bg-border transition-colors duration-state-change';
    seg1.className = reset;
    seg2.className = reset;
    seg3.className = reset;

    if (!val) {
      strengthLabel.textContent = 'Belum diisi';
      strengthLabel.className = 'font-label text-label-sm text-on-surface-muted min-w-[68px] text-right';
      return;
    }

    const hasLetter = /[a-zA-Z]/.test(val);
    const hasNumber = /[0-9]/.test(val);
    if (val.length < 8 || !(hasLetter && hasNumber)) {
      seg1.className = 'h-1.5 rounded-full bg-error transition-colors duration-state-change';
      strengthLabel.textContent = 'Lemah';
      strengthLabel.className = 'font-label text-label-sm text-error min-w-[68px] text-right';
    } else if (val.length < 11) {
      seg1.className = 'h-1.5 rounded-full bg-warning transition-colors duration-state-change';
      seg2.className = 'h-1.5 rounded-full bg-warning transition-colors duration-state-change';
      strengthLabel.textContent = 'Sedang';
      strengthLabel.className = 'font-label text-label-sm text-warning min-w-[68px] text-right';
    } else {
      seg1.className = 'h-1.5 rounded-full bg-success transition-colors duration-state-change';
      seg2.className = 'h-1.5 rounded-full bg-success transition-colors duration-state-change';
      seg3.className = 'h-1.5 rounded-full bg-success transition-colors duration-state-change';
      strengthLabel.textContent = 'Kuat';
      strengthLabel.className = 'font-label text-label-sm text-on-success-container min-w-[68px] text-right';
    }
  }

  function getFieldValidation() {
    const nameVal = fullName ? fullName.value.trim() : '';
    const userVal = username ? username.value.trim() : '';
    const passVal = password ? password.value : '';
    const confirmVal = confirmPassword ? confirmPassword.value : '';

    return {
      nameValid: nameVal.length > 0,
      userValid: /^[a-zA-Z0-9_.]{3,50}$/.test(userVal),
      passValid: passVal.length >= 8 && /[a-zA-Z]/.test(passVal) && /[0-9]/.test(passVal),
      confirmValid: confirmVal === passVal && passVal.length > 0,
      checked: Boolean(confirmData && confirmData.checked),
      nameVal,
      userVal,
      passVal,
      confirmVal,
    };
  }

  function renderTouchedErrors(v) {
    if (touched.has('full-name')) {
      setFieldError(fullName, 'full-name-error', v.nameValid ? '' : 'Nama lengkap wajib diisi');
    }
    if (touched.has('username')) {
      setFieldError(
        username,
        'username-error',
        v.userValid ? '' : 'Username minimal 3 karakter (huruf, angka, titik, atau garis bawah)'
      );
    }
    if (touched.has('password')) {
      let msg = '';
      if (v.passVal.length < 8) msg = 'Password minimal 8 karakter';
      else if (!(/[a-zA-Z]/.test(v.passVal) && /[0-9]/.test(v.passVal))) {
        msg = 'Password harus kombinasi huruf dan angka';
      }
      setFieldError(password, 'password-error', msg);
    }
    if (touched.has('confirm-password')) {
      setFieldError(
        confirmPassword,
        'confirm-password-error',
        v.confirmValid ? '' : 'Konfirmasi password tidak sama'
      );
    }
  }

  function updateSubmitState() {
    const v = getFieldValidation();
    renderTouchedErrors(v);

    const allValid = v.nameValid && v.userValid && v.passValid && v.confirmValid && v.checked;
    if (!submitBtn) return;

    submitBtn.disabled = !allValid;
    if (allValid) {
      submitBtn.className =
        'w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-button bg-primary text-on-primary font-label text-label-lg hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change';
      submitBtn.setAttribute('data-component-variant', 'primary');
    } else {
      submitBtn.className =
        'w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-button bg-neutral-container text-on-neutral-container font-label text-label-lg cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change';
      submitBtn.setAttribute('data-component-variant', 'disabled');
    }
  }

  [fullName, username, password, confirmPassword].forEach(function (el) {
    if (!el) return;
    el.addEventListener('blur', function () {
      touched.add(el.id);
      updateSubmitState();
    });
    el.addEventListener('input', function () {
      if (el === password) updateStrength(el.value);
      updateSubmitState();
    });
  });

  if (confirmData) {
    confirmData.addEventListener('change', updateSubmitState);
  }

  // Inisialisasi kekuatan password & status tombol saat halaman dimuat
  if (password) updateStrength(password.value);
  updateSubmitState();
})();
