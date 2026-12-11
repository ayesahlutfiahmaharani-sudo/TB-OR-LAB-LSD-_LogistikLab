/**
 * Interaksi sisi klien untuk peran Peminta:
 * - Pencarian & filter kategori di halaman Ketersediaan Stok
 * - Filter tanggal, status, dan mata praktikum di Status Permintaan
 * - Baris bahan dinamis & validasi H-3 di Form Pengajuan Permintaan
 */
(function () {
  // 1. Filter Ketersediaan Stok
  const searchStok = document.getElementById('search-stok');
  const filterKat = document.getElementById('filter-kategori-stok');
  const stokRows = document.querySelectorAll('[data-stok-row]');
  const stokEmpty = document.getElementById('stok-empty-row');

  function applyStokFilter() {
    if (!stokRows.length) return;
    const q = searchStok ? searchStok.value.trim().toLowerCase() : '';
    const cat = filterKat ? filterKat.value : 'all';
    let visible = 0;

    stokRows.forEach(function (row) {
      const name = row.dataset.name || '';
      const rowCat = row.dataset.category || '';
      const match = (!q || name.includes(q)) && (cat === 'all' || rowCat === cat);
      row.classList.toggle('hidden', !match);
      if (match) visible += 1;
    });

    if (stokEmpty) stokEmpty.classList.toggle('hidden', visible > 0);
  }

  if (searchStok) searchStok.addEventListener('input', applyStokFilter);
  if (filterKat) filterKat.addEventListener('change', applyStokFilter);

  // 2. Filter Status Permintaan
  const tglDari = document.getElementById('tgl-dari');
  const tglSampai = document.getElementById('tgl-sampai');
  const filterStatus = document.getElementById('filter-status');
  const cariPraktikum = document.getElementById('cari-praktikum');
  const statusRows = document.querySelectorAll('[data-status-row]');
  const statusEmpty = document.getElementById('status-empty-row');
  const statusCountInfo = document.getElementById('status-count-info');

  function applyStatusFilter() {
    if (!statusRows.length) return;
    const dari = tglDari ? tglDari.value : '';
    const sampai = tglSampai ? tglSampai.value : '';
    const st = filterStatus ? filterStatus.value : 'all';
    const q = cariPraktikum ? cariPraktikum.value.trim().toLowerCase() : '';
    let visible = 0;

    statusRows.forEach(function (row) {
      const rStatus = row.dataset.status || '';
      const rPrak = row.dataset.praktikum || '';
      const rTgl = row.dataset.tgl || '';

      const okDari = !dari || !rTgl || rTgl >= dari;
      const okSampai = !sampai || !rTgl || rTgl <= sampai;
      const okStatus = st === 'all' || rStatus === st;
      const okQuery = !q || rPrak.includes(q);
      const match = okDari && okSampai && okStatus && okQuery;

      row.classList.toggle('hidden', !match);
      if (match) visible += 1;
    });

    if (statusEmpty) statusEmpty.classList.toggle('hidden', visible > 0);
    if (statusCountInfo) {
      statusCountInfo.textContent = visible > 0
        ? `Menampilkan 1–${visible} dari ${visible} pengajuan`
        : 'Menampilkan 0 dari 0 pengajuan';
    }
  }

  [tglDari, tglSampai, filterStatus, cariPraktikum].forEach(function (el) {
    if (!el) return;
    el.addEventListener(el.tagName === 'INPUT' && el.type === 'search' ? 'input' : 'change', applyStatusFilter);
  });

  // 3. Form Pengajuan Permintaan Bahan
  const pengajuanForm = document.getElementById('pengajuan-form');
  if (!pengajuanForm) return;

  const itemsBody = document.getElementById('pengajuan-items-body');
  const addRowBtn = document.getElementById('add-material-row');
  const materialsJsonEl = document.getElementById('materials-json');
  const refDateJsonEl = document.getElementById('reference-date-json');
  const materials = materialsJsonEl ? JSON.parse(materialsJsonEl.textContent || '[]') : [];
  const referenceDate = refDateJsonEl ? JSON.parse(refDateJsonEl.textContent || '"2026-12-10"') : '2026-12-10';

  const mataPraktikumInput = document.getElementById('mata-praktikum');
  const tglPraktikumInput = document.getElementById('tanggal-praktikum');
  const itemsErrorEl = document.getElementById('items-error');

  function setInlineError(inputEl, errorId, msg) {
    const errEl = document.getElementById(errorId);
    if (!errEl) return;
    const textEl = errEl.querySelector('[data-error-text]');
    if (msg) {
      if (textEl) textEl.textContent = msg;
      errEl.classList.remove('hidden');
      errEl.classList.add('flex');
      if (inputEl) {
        inputEl.setAttribute('aria-invalid', 'true');
        inputEl.classList.remove('border-border', 'focus:border-primary', 'focus:ring-primary-light');
        inputEl.classList.add('border-error', 'focus:border-error', 'focus:ring-error-container');
      }
    } else {
      errEl.classList.add('hidden');
      errEl.classList.remove('flex');
      if (inputEl) {
        inputEl.removeAttribute('aria-invalid');
        inputEl.classList.remove('border-error', 'focus:border-error', 'focus:ring-error-container');
        inputEl.classList.add('border-border', 'focus:border-primary', 'focus:ring-primary-light');
      }
    }
  }

  function updateRowNumbers() {
    if (!itemsBody) return;
    const rows = itemsBody.querySelectorAll('[data-item-row]');
    rows.forEach(function (row, idx) {
      const noSpan = row.querySelector('[data-row-no] span');
      const selectEl = row.querySelector('[data-row-select]');
      const qtyEl = row.querySelector('[data-row-qty]');
      const delBtn = row.querySelector('[data-remove-row]');
      const num = idx + 1;
      if (noSpan) noSpan.textContent = String(num);
      if (selectEl) selectEl.setAttribute('aria-label', `Pilih bahan baris ${num}`);
      if (qtyEl) qtyEl.setAttribute('aria-label', `Jumlah diminta baris ${num}`);
      if (delBtn) delBtn.setAttribute('aria-label', `Hapus baris ${num}`);
    });
  }

  function syncRowMaterial(row) {
    const selectEl = row.querySelector('[data-row-select]');
    const stokSpan = row.querySelector('[data-row-stok] span');
    const satuanSpan = row.querySelector('[data-row-satuan] span');
    if (!selectEl) return;
    const opt = selectEl.options[selectEl.selectedIndex];
    if (stokSpan && opt) stokSpan.textContent = opt.dataset.stok || '0';
    if (satuanSpan && opt) satuanSpan.textContent = opt.dataset.satuan || '-';
  }

  if (itemsBody) {
    itemsBody.addEventListener('change', function (e) {
      if (e.target.matches('[data-row-select]')) {
        syncRowMaterial(e.target.closest('[data-item-row]'));
      }
    });

    itemsBody.addEventListener('click', function (e) {
      const removeBtn = e.target.closest('[data-remove-row]');
      if (!removeBtn) return;
      const rows = itemsBody.querySelectorAll('[data-item-row]');
      if (rows.length <= 1) {
        setInlineError(null, 'items-error', 'Minimal 1 bahan harus diajukan');
        return;
      }
      setInlineError(null, 'items-error', '');
      removeBtn.closest('[data-item-row]').remove();
      updateRowNumbers();
    });
  }

  if (addRowBtn && itemsBody && materials.length > 0) {
    addRowBtn.addEventListener('click', function () {
      setInlineError(null, 'items-error', '');
      const firstMat = materials[0];
      const tr = document.createElement('tr');
      tr.setAttribute('data-item-row', '');
      tr.className = 'h-12 hover:bg-background transition-colors duration-state-change ease-state-change';

      const optionsHtml = materials
        .map((m) => `<option value="${m.id}" data-stok="${m.stokTersedia}" data-satuan="${m.satuan}">${m.nama}</option>`)
        .join('');

      tr.innerHTML = `
        <td class="px-gutter-lg py-3 font-body text-body-md text-on-surface-muted tabular-nums" data-row-no>
          <span data-design-text-token="body-md"></span>
        </td>
        <td class="px-gutter-lg py-3">
          <select name="material_id[]" data-row-select data-combobox data-combobox-compact="true" data-combobox-placeholder="Ketik atau pilih bahan..." class="w-full px-gutter-md py-2 rounded-input bg-surface border border-border text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-light focus:outline-none">
            ${optionsHtml}
          </select>
        </td>
        <td class="px-gutter-lg py-3 font-body text-body-md text-on-surface-subtle text-right tabular-nums" data-row-stok>
          <span data-design-text-token="body-md">${firstMat.stokTersedia}</span>
        </td>
        <td class="px-gutter-lg py-3">
          <input name="qty[]" type="number" step="any" min="0.01" value="1" data-row-qty class="w-full px-gutter-md py-2 rounded-input bg-surface border border-border text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary-light focus:outline-none">
        </td>
        <td class="px-gutter-lg py-3 font-body text-body-md text-on-surface-muted" data-row-satuan>
          <span data-design-text-token="body-md">${firstMat.satuan}</span>
        </td>
        <td class="px-gutter-lg py-3 text-center">
          <button type="button" data-remove-row class="inline-flex items-center justify-center w-9 h-9 rounded-button text-error hover:bg-error-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors duration-state-change ease-state-change">
            <span class="material-symbols-outlined text-title-md" aria-hidden="true">delete</span>
          </button>
        </td>
      `;
      itemsBody.appendChild(tr);
      if (window.LogistikLab && typeof window.LogistikLab.initCombobox === 'function') {
        window.LogistikLab.initCombobox(tr.querySelector('[data-row-select]'));
      }
      updateRowNumbers();
    });
  }

  pengajuanForm.addEventListener('submit', function (e) {
    let valid = true;

    const prakVal = mataPraktikumInput ? mataPraktikumInput.value.trim() : '';
    if (!prakVal) {
      setInlineError(mataPraktikumInput, 'mata-praktikum-error', 'Mata praktikum wajib diisi');
      valid = false;
    } else {
      setInlineError(mataPraktikumInput, 'mata-praktikum-error', '');
    }

    const tglVal = tglPraktikumInput ? tglPraktikumInput.value : '';
    if (!tglVal) {
      setInlineError(tglPraktikumInput, 'tanggal-praktikum-error', 'Tanggal praktikum wajib diisi');
      valid = false;
    } else {
      const ref = new Date(`${referenceDate}T00:00:00`);
      const target = new Date(`${tglVal}T00:00:00`);
      const diffDays = Math.round((target - ref) / (1000 * 60 * 60 * 24));
      if (diffDays < 3) {
        setInlineError(tglPraktikumInput, 'tanggal-praktikum-error', 'Tanggal praktikum minimal H-3 dari tanggal pengajuan');
        valid = false;
      } else {
        setInlineError(tglPraktikumInput, 'tanggal-praktikum-error', '');
      }
    }

    const qtyInputs = itemsBody ? itemsBody.querySelectorAll('[data-row-qty]') : [];
    let allQtyValid = qtyInputs.length > 0;
    qtyInputs.forEach(function (inp) {
      if (Number(inp.value) <= 0 || !Number.isFinite(Number(inp.value))) {
        allQtyValid = false;
      }
    });
    if (!allQtyValid) {
      setInlineError(null, 'items-error', 'Pastikan minimal 1 bahan dan jumlah diminta lebih dari 0');
      valid = false;
    } else if (itemsErrorEl) {
      setInlineError(null, 'items-error', '');
    }

    if (!valid) e.preventDefault();
  });
})();
