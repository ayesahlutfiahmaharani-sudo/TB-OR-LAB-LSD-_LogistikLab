/**
 * Skrip global LogistikLab:
 * - Toggle drawer sidebar mobile
 * - Dropdown notifikasi (Kepala Lab) & dropdown akun pengguna
 * - Tutup flash banner
 * - Modal konfirmasi dengan backdrop gelap
 * - Toggle tampilkan/sembunyikan password
 */
(function () {
  // 1. Toggle Sidebar Mobile (Drawer)
  const sidebarToggle = document.getElementById('sidebar-toggle');
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');

  function setSidebarOpen(open) {
    if (!sidebar || !backdrop) return;
    if (open) {
      sidebar.classList.remove('hidden');
      sidebar.classList.add('flex');
      backdrop.classList.remove('hidden');
      if (sidebarToggle) sidebarToggle.setAttribute('aria-expanded', 'true');
    } else {
      sidebar.classList.add('hidden');
      sidebar.classList.remove('flex');
      backdrop.classList.add('hidden');
      if (sidebarToggle) sidebarToggle.setAttribute('aria-expanded', 'false');
    }
  }

  if (sidebarToggle && sidebar && backdrop) {
    sidebarToggle.addEventListener('click', function () {
      const isHidden = sidebar.classList.contains('hidden');
      setSidebarOpen(isHidden);
    });
    backdrop.addEventListener('click', function () {
      setSidebarOpen(false);
    });
  }

  // 2. Helper Dropdown Reusable (Notifikasi & Menu Akun)
  function bindDropdown(btnId, menuId, activeBtnClasses, inactiveBtnClasses) {
    const btn = document.getElementById(btnId);
    const menu = document.getElementById(menuId);
    if (!btn || !menu) return null;

    function setOpen(open) {
      menu.classList.toggle('hidden', !open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (activeBtnClasses && inactiveBtnClasses) {
        activeBtnClasses.forEach((cls) => btn.classList.toggle(cls, open));
        inactiveBtnClasses.forEach((cls) => btn.classList.toggle(cls, !open));
      }
    }

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      const willOpen = menu.classList.contains('hidden');
      setOpen(willOpen);
    });

    document.addEventListener('click', function (e) {
      if (!menu.classList.contains('hidden') && !menu.contains(e.target) && !btn.contains(e.target)) {
        setOpen(false);
      }
    });

    return { setOpen };
  }

  const notifDropdown = bindDropdown(
    'notif-bell-btn',
    'notif-dropdown',
    ['bg-primary-light', 'text-primary'],
    ['bg-surface', 'text-on-surface-muted']
  );

  const userDropdown = bindDropdown('user-menu-btn', 'user-menu-dropdown');

  // 3. Tutup Flash / Alert Banner
  document.addEventListener('click', function (e) {
    const dismissBtn = e.target.closest('[data-dismiss-flash], #close-banner');
    if (!dismissBtn) return;
    const banner = dismissBtn.closest('[role="status"], [role="alert"], [role="note"]');
    if (banner) banner.classList.add('hidden');
  });

  // 4. Modal Konfirmasi Reusable
  function openModal(modal, trigger) {
    if (!modal) return;
    if (trigger) {
      const titleEl = modal.querySelector('[data-modal-title]');
      const descEl = modal.querySelector('[data-modal-desc]');
      const formEl = modal.querySelector('[data-modal-form]');
      const confirmEl = modal.querySelector('[data-modal-confirm] span');

      if (trigger.dataset.modalTitle && titleEl) titleEl.textContent = trigger.dataset.modalTitle;
      if (trigger.dataset.modalDesc && descEl) descEl.textContent = trigger.dataset.modalDesc;
      if (trigger.dataset.modalAction && formEl) formEl.setAttribute('action', trigger.dataset.modalAction);
      if (trigger.dataset.modalConfirm && confirmEl) confirmEl.textContent = trigger.dataset.modalConfirm;
    }
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    const closeBtn = modal.querySelector('[data-modal-close]');
    if (closeBtn) closeBtn.focus();
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }

  document.addEventListener('click', function (e) {
    const openBtn = e.target.closest('[data-modal-open]');
    if (openBtn) {
      const targetId = openBtn.getAttribute('data-modal-open');
      openModal(document.getElementById(targetId), openBtn);
      return;
    }

    const closeBtn = e.target.closest('[data-modal-close]');
    if (closeBtn) {
      closeModal(closeBtn.closest('[role="dialog"]'));
      return;
    }

    // Klik tepat pada backdrop gelap di luar kartu modal
    if (e.target.matches('[role="dialog"][aria-modal="true"]')) {
      closeModal(e.target);
    }
  });

  // Tutup drawer, dropdown, atau modal lewat tombol Escape
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    setSidebarOpen(false);
    if (notifDropdown) notifDropdown.setOpen(false);
    if (userDropdown) userDropdown.setOpen(false);
    document.querySelectorAll('[role="dialog"][aria-modal="true"]:not(.hidden)').forEach(closeModal);
  });

  // 5. Toggle Tampilkan / Sembunyikan Password
  document.addEventListener('click', function (e) {
    const toggleBtn = e.target.closest('[data-toggle-password]');
    if (!toggleBtn) return;
    const inputId = toggleBtn.getAttribute('data-toggle-password');
    const input = document.getElementById(inputId);
    const icon = toggleBtn.querySelector('.material-symbols-outlined');
    if (!input || !icon) return;

    const show = input.getAttribute('type') === 'password';
    input.setAttribute('type', show ? 'text' : 'password');
    icon.textContent = show ? 'visibility_off' : 'visibility';
    toggleBtn.setAttribute('aria-pressed', show ? 'true' : 'false');
    const currentLabel = toggleBtn.getAttribute('aria-label') || '';
    if (currentLabel) {
      toggleBtn.setAttribute(
        'aria-label',
        show ? currentLabel.replace(/^Tampilkan/i, 'Sembunyikan') : currentLabel.replace(/^Sembunyikan/i, 'Tampilkan')
      );
    }
  });
})();
