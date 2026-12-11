/**
 * Komponen Searchable Combobox reusable untuk elemen <select data-combobox>.
 * Mempertahankan <select> asli (untuk nilai form & event 'change') sambil menyediakan
 * kotak input yang bisa diketik, difilter secara langsung, serta mendukung mode
 * tambah bahan manual (data-combobox-allow-custom="true").
 */
(function () {
  window.LogistikLab = window.LogistikLab || {};

  let activeMenu = null;
  function closeActiveMenu() {
    if (activeMenu && typeof activeMenu.close === 'function') {
      activeMenu.close();
    }
  }

  function initCombobox(selectEl) {
    if (!selectEl || selectEl.dataset.comboboxReady === '1') return;
    selectEl.dataset.comboboxReady = '1';

    const allowCustom = selectEl.dataset.comboboxAllowCustom === 'true';
    const isCompact = selectEl.dataset.comboboxCompact === 'true';
    const placeholder = selectEl.dataset.comboboxPlaceholder || 'Ketik atau pilih...';
    const initialCustomText = selectEl.dataset.comboboxInitialText || '';

    // Sembunyikan select asli tapi tetap aktif di dalam form
    selectEl.classList.add('hidden');

    const wrapper = document.createElement('div');
    wrapper.className = 'relative flex items-center w-full';

    const input = document.createElement('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    if (selectEl.getAttribute('aria-label')) {
      input.setAttribute('aria-label', selectEl.getAttribute('aria-label'));
    }
    input.placeholder = placeholder;
    input.className = isCompact
      ? 'w-full pl-gutter-md pr-9 py-2 rounded-input bg-surface border border-border text-body-md text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary-light focus:outline-none transition-colors duration-state-change ease-state-change'
      : 'w-full pl-gutter-md pr-10 py-2.5 rounded-input bg-surface border border-border text-body-md text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:ring-2 focus:ring-primary-light focus:outline-none transition-colors duration-state-change ease-state-change';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.tabIndex = -1;
    toggleBtn.setAttribute('aria-label', 'Buka daftar pilihan');
    toggleBtn.className =
      'absolute right-2 inline-flex items-center justify-center w-7 h-7 rounded-button text-on-surface-muted hover:text-on-surface focus:outline-none';
    toggleBtn.innerHTML =
      '<span class="material-symbols-outlined text-title-md pointer-events-none" aria-hidden="true">expand_more</span>';

    wrapper.appendChild(input);
    wrapper.appendChild(toggleBtn);
    selectEl.parentNode.insertBefore(wrapper, selectEl.nextSibling);

    // Panel dropdown di body (position: fixed) agar tidak terpotong oleh overflow-x-auto tabel
    const menu = document.createElement('div');
    menu.setAttribute('role', 'listbox');
    menu.className =
      'hidden fixed z-50 bg-surface border border-border rounded-card shadow-lg max-h-60 overflow-y-auto py-1';
    document.body.appendChild(menu);

    let isOpen = false;
    let highlightedIndex = -1;
    let visibleEntries = [];
    let isPointerSelecting = false;

    function getRegularOptions() {
      return Array.from(selectEl.options).filter((opt) => opt.value !== '__manual__');
    }

    function syncInputFromSelect() {
      if (allowCustom && selectEl.value === '__manual__') {
        input.value = selectEl.dataset.customText || initialCustomText || '';
        return;
      }
      const selectedOpt = selectEl.options[selectEl.selectedIndex];
      input.value = selectedOpt && selectedOpt.value !== '__manual__' ? selectedOpt.text : '';
    }

    function positionMenu() {
      const rect = input.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openAbove = spaceBelow < 180 && spaceAbove > spaceBelow;

      menu.style.left = `${rect.left}px`;
      menu.style.width = `${Math.max(rect.width, 220)}px`;
      if (openAbove) {
        menu.style.top = 'auto';
        menu.style.bottom = `${window.innerHeight - rect.top + 6}px`;
      } else {
        menu.style.bottom = 'auto';
        menu.style.top = `${rect.bottom + 6}px`;
      }
    }

    function updateHighlight() {
      const buttons = menu.querySelectorAll('[data-combo-item]');
      buttons.forEach((btn, idx) => {
        const active = idx === highlightedIndex;
        btn.classList.toggle('bg-primary-light', active);
        btn.classList.toggle('text-on-primary-light', active);
        if (active) btn.scrollIntoView({ block: 'nearest' });
      });
    }

    function chooseOption(opt) {
      selectEl.value = opt.value;
      delete selectEl.dataset.customText;
      input.value = opt.text;
      close();
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function chooseCustom(customName) {
      const clean = String(customName || '').trim();
      if (!clean) return;
      selectEl.value = '__manual__';
      selectEl.dataset.customText = clean;
      input.value = clean;
      close();
      selectEl.dispatchEvent(new CustomEvent('change', { bubbles: true, detail: { customText: clean } }));
    }

    function renderMenu(filterText) {
      const q = String(filterText || '').trim().toLowerCase();
      const allOpts = getRegularOptions();
      const filtered = q ? allOpts.filter((o) => o.text.toLowerCase().includes(q)) : allOpts;
      const exactMatch = allOpts.find((o) => o.text.toLowerCase() === q);

      menu.innerHTML = '';
      visibleEntries = [];
      highlightedIndex = -1;

      filtered.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('role', 'option');
        btn.setAttribute('data-combo-item', '');
        const isSelected = selectEl.value === opt.value;
        btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        btn.className = `w-full px-gutter-md py-2 text-left flex items-center justify-between gap-gutter-sm font-body text-body-md ${
          isSelected ? 'bg-primary-light/60 text-on-primary-light font-medium' : 'text-on-surface hover:bg-background'
        } focus:outline-none`;
        btn.textContent = opt.text;

        btn.addEventListener('mousedown', function (e) {
          e.preventDefault();
          isPointerSelecting = true;
          chooseOption(opt);
          setTimeout(() => { isPointerSelecting = false; }, 0);
        });

        menu.appendChild(btn);
        visibleEntries.push({ type: 'option', opt });
      });

      if (allowCustom && q && !exactMatch) {
        const rawText = String(filterText || '').trim();
        const customBtn = document.createElement('button');
        customBtn.type = 'button';
        customBtn.setAttribute('role', 'option');
        customBtn.setAttribute('data-combo-item', '');
        customBtn.className =
          'w-full px-gutter-md py-2.5 text-left flex items-center gap-gutter-sm font-label text-label-sm text-primary hover:bg-primary-light/40 border-t border-border focus:outline-none';
        customBtn.innerHTML = `<span class="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">add_circle</span><span>Gunakan &ldquo;${rawText.replace(/[<>&"]/g, '')}&rdquo; sebagai bahan baru</span>`;

        customBtn.addEventListener('mousedown', function (e) {
          e.preventDefault();
          isPointerSelecting = true;
          chooseCustom(rawText);
          setTimeout(() => { isPointerSelecting = false; }, 0);
        });

        menu.appendChild(customBtn);
        visibleEntries.push({ type: 'custom', text: rawText });
      }

      if (visibleEntries.length === 0) {
        const emptyEl = document.createElement('div');
        emptyEl.className = 'px-gutter-md py-2.5 font-body text-body-sm text-on-surface-muted';
        emptyEl.textContent = q ? `Tidak ditemukan "${String(filterText).trim()}" di daftar` : 'Belum ada data pilihan';
        menu.appendChild(emptyEl);
      } else {
        highlightedIndex = 0;
        updateHighlight();
      }
    }

    function open(showAll) {
      if (activeMenu && activeMenu.menu !== menu) {
        closeActiveMenu();
      }
      isOpen = true;
      activeMenu = { menu, close };
      renderMenu(showAll ? '' : input.value);
      positionMenu();
      menu.classList.remove('hidden');
      input.setAttribute('aria-expanded', 'true');
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      menu.classList.add('hidden');
      input.setAttribute('aria-expanded', 'false');
      if (activeMenu && activeMenu.menu === menu) activeMenu = null;
    }

    input.addEventListener('focus', function () {
      open(true);
      input.select();
    });

    input.addEventListener('click', function () {
      if (!isOpen) {
        open(true);
        input.select();
      }
    });

    toggleBtn.addEventListener('mousedown', function (e) {
      e.preventDefault();
      if (isOpen) {
        close();
      } else {
        input.focus();
      }
    });

    input.addEventListener('input', function () {
      if (!isOpen) open(false);
      renderMenu(input.value);
      positionMenu();
    });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!isOpen) {
          open(false);
        } else if (visibleEntries.length > 0) {
          highlightedIndex = (highlightedIndex + 1) % visibleEntries.length;
          updateHighlight();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (isOpen && visibleEntries.length > 0) {
          highlightedIndex = (highlightedIndex - 1 + visibleEntries.length) % visibleEntries.length;
          updateHighlight();
        }
      } else if (e.key === 'Enter') {
        if (isOpen && highlightedIndex >= 0 && visibleEntries[highlightedIndex]) {
          e.preventDefault();
          const item = visibleEntries[highlightedIndex];
          if (item.type === 'option') chooseOption(item.opt);
          else if (item.type === 'custom') chooseCustom(item.text);
        }
      } else if (e.key === 'Escape') {
        close();
        syncInputFromSelect();
      }
    });

    input.addEventListener('blur', function () {
      if (isPointerSelecting) return;
      const typed = input.value.trim();
      const q = typed.toLowerCase();
      const exactMatch = getRegularOptions().find((o) => o.text.toLowerCase() === q);

      if (exactMatch) {
        if (selectEl.value !== exactMatch.value) {
          chooseOption(exactMatch);
        } else {
          input.value = exactMatch.text;
        }
      } else if (allowCustom && typed) {
        chooseCustom(typed);
      } else {
        syncInputFromSelect();
      }
      close();
    });

    document.addEventListener('click', function (e) {
      if (isOpen && !wrapper.contains(e.target) && !menu.contains(e.target)) {
        close();
      }
    });

    window.addEventListener('resize', function () {
      if (isOpen) positionMenu();
    });
    window.addEventListener('scroll', function () {
      if (isOpen) positionMenu();
    }, true);

    if (selectEl.form) {
      selectEl.form.addEventListener('reset', function () {
        delete selectEl.dataset.customText;
        setTimeout(syncInputFromSelect, 0);
      });
    }

    syncInputFromSelect();
  }

  window.LogistikLab.initCombobox = initCombobox;

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('select[data-combobox]').forEach(initCombobox);
  });
})();
