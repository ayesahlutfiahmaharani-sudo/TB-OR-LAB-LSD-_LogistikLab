/**
 * Interaksi sisi klien untuk peran Laboran:
 * - Pencarian & filter kategori di Data Master Bahan
 * - Validasi form Tambah / Ubah Bahan
 * - Auto-fill satuan di Stok Masuk
 * - Validasi wajib keterangan untuk Disetujui Sebagian / Ditolak di Verifikasi Pengajuan
 * - Navigasi pilihan penyerahan di Pengembalian Bahan
 * - Cascading dropdown Bahan -> Batch -> Stok Sisa di Penyesuaian Stok
 */
(function () {
  // 1. Filter Data Master Bahan
  const searchMaster = document.getElementById('search-master');
  const filterKatMaster = document.getElementById('filter-kategori-master');
  const masterRows = document.querySelectorAll('[data-master-row]');
  const masterEmpty = document.getElementById('master-empty-row');

  function applyMasterFilter() {
    if (!masterRows.length) return;
    const q = searchMaster ? searchMaster.value.trim().toLowerCase() : '';
    const cat = filterKatMaster ? filterKatMaster.value : 'all';
    let visible = 0;

    masterRows.forEach(function (row) {
      const name = row.dataset.name || '';
      const rowCat = row.dataset.category || '';
      const match = (!q || name.includes(q)) && (cat === 'all' || rowCat === cat);
      row.classList.toggle('hidden', !match);
      if (match) visible += 1;
    });
    if (masterEmpty) masterEmpty.classList.toggle('hidden', visible > 0);
  }

  if (searchMaster) searchMaster.addEventListener('input', applyMasterFilter);
  if (filterKatMaster) filterKatMaster.addEventListener('change', applyMasterFilter);

  // Helper tampil/sembunyikan error inline pada input
  function toggleFieldError(inputEl, errorId, message) {
    const errEl = document.getElementById(errorId);
    if (!errEl) return;
    const textEl = errEl.querySelector('[data-error-text]');
    if (message) {
      if (textEl) textEl.textContent = message;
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

  // 1b. Validasi Klien Form Tambah / Ubah Bahan
  const masterForm = document.getElementById('master-bahan-form');
  if (masterForm) {
    const namaInput = document.getElementById('nama-bahan');
    const satuanInput = document.getElementById('satuan-bahan');
    const batasInput = document.getElementById('batas-min');
    const lokasiInput = document.getElementById('lokasi-simpan');

    masterForm.addEventListener('submit', function (e) {
      let valid = true;
      if (!namaInput || !namaInput.value.trim()) {
        toggleFieldError(namaInput, 'nama-bahan-error', 'Nama bahan wajib diisi');
        valid = false;
      } else {
        toggleFieldError(namaInput, 'nama-bahan-error', '');
      }

      if (!satuanInput || !satuanInput.value.trim()) {
        toggleFieldError(satuanInput, 'satuan-bahan-error', 'Satuan wajib diisi');
        valid = false;
      } else {
        toggleFieldError(satuanInput, 'satuan-bahan-error', '');
      }

      if (!batasInput || batasInput.value === '' || Number(batasInput.value) < 0) {
        toggleFieldError(batasInput, 'batas-min-error', 'Batas minimum wajib diisi (minimal 0)');
        valid = false;
      } else {
        toggleFieldError(batasInput, 'batas-min-error', '');
      }

      if (!lokasiInput || !lokasiInput.value.trim()) {
        toggleFieldError(lokasiInput, 'lokasi-simpan-error', 'Lokasi simpan wajib diisi');
        valid = false;
      } else {
        toggleFieldError(lokasiInput, 'lokasi-simpan-error', '');
      }

      if (!valid) e.preventDefault();
    });
  }

  // 2. Auto-fill Satuan, Mode Manual Bahan Baru & Validasi Form Stok Masuk
  const bahanMasukSelect = document.getElementById('bahan-masuk');
  const satuanMasukInput = document.getElementById('satuan-masuk');
  const satuanReqMark = document.getElementById('satuan-required-mark');
  const manualBahanFields = document.getElementById('manual-bahan-fields');
  const namaBahanManual = document.getElementById('nama-bahan-manual');
  const batasMinManual = document.getElementById('batas-min-manual');
  const lokasiManual = document.getElementById('lokasi-manual');
  const stokMasukForm = document.getElementById('stok-masuk-form');
  const jumlahMasukInput = document.getElementById('jumlah-masuk');

  function syncStokMasukMode(clearWhenManual) {
    if (!bahanMasukSelect || !satuanMasukInput) return;
    const isManual = bahanMasukSelect.value === '__manual__';

    if (manualBahanFields) {
      manualBahanFields.classList.toggle('hidden', !isManual);
      manualBahanFields.classList.toggle('grid', isManual);
    }
    if (satuanReqMark) {
      satuanReqMark.classList.toggle('hidden', !isManual);
    }

    if (isManual) {
      satuanMasukInput.readOnly = false;
      satuanMasukInput.className =
        'w-full px-gutter-md py-2.5 rounded-input bg-surface border border-border text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-light focus:outline-none';
      if (clearWhenManual) satuanMasukInput.value = '';
      if (namaBahanManual && bahanMasukSelect.dataset.customText) {
        namaBahanManual.value = bahanMasukSelect.dataset.customText;
      }
    } else {
      const opt = bahanMasukSelect.options[bahanMasukSelect.selectedIndex];
      satuanMasukInput.readOnly = true;
      satuanMasukInput.className =
        'w-full px-gutter-md py-2.5 rounded-input bg-surface-subtle border border-border text-body-md text-on-neutral-container cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';
      satuanMasukInput.value = opt ? (opt.dataset.satuan || '') : '';
      toggleFieldError(satuanMasukInput, 'satuan-masuk-error', '');
      toggleFieldError(namaBahanManual, 'nama-bahan-manual-error', '');
      toggleFieldError(batasMinManual, 'batas-min-manual-error', '');
      toggleFieldError(lokasiManual, 'lokasi-manual-error', '');
    }
  }

  if (bahanMasukSelect && satuanMasukInput) {
    bahanMasukSelect.addEventListener('change', function () {
      syncStokMasukMode(true);
    });
  }
  if (stokMasukForm) {
    stokMasukForm.addEventListener('reset', function () {
      setTimeout(function () {
        syncStokMasukMode(false);
      }, 0);
    });
    stokMasukForm.addEventListener('submit', function (e) {
      let valid = true;
      const val = jumlahMasukInput ? Number(jumlahMasukInput.value || 0) : 0;
      if (!val || val <= 0) {
        valid = false;
        toggleFieldError(jumlahMasukInput, 'jumlah-masuk-error', 'Jumlah masuk harus lebih dari 0');
      } else {
        toggleFieldError(jumlahMasukInput, 'jumlah-masuk-error', '');
      }

      if (bahanMasukSelect && bahanMasukSelect.value === '__manual__') {
        if (!namaBahanManual || !namaBahanManual.value.trim()) {
          valid = false;
          toggleFieldError(namaBahanManual, 'nama-bahan-manual-error', 'Nama bahan wajib diisi');
        } else {
          toggleFieldError(namaBahanManual, 'nama-bahan-manual-error', '');
        }

        if (!satuanMasukInput || !satuanMasukInput.value.trim()) {
          valid = false;
          toggleFieldError(satuanMasukInput, 'satuan-masuk-error', 'Satuan wajib diisi');
        } else {
          toggleFieldError(satuanMasukInput, 'satuan-masuk-error', '');
        }

        if (!batasMinManual || batasMinManual.value === '' || Number(batasMinManual.value) < 0) {
          valid = false;
          toggleFieldError(batasMinManual, 'batas-min-manual-error', 'Batas minimum minimal 0');
        } else {
          toggleFieldError(batasMinManual, 'batas-min-manual-error', '');
        }

        if (!lokasiManual || !lokasiManual.value.trim()) {
          valid = false;
          toggleFieldError(lokasiManual, 'lokasi-manual-error', 'Lokasi simpan wajib diisi');
        } else {
          toggleFieldError(lokasiManual, 'lokasi-manual-error', '');
        }
      }

      if (!valid) e.preventDefault();
    });
  }

  // 3. Validasi & Sinkronisasi Form Verifikasi Pengajuan
  const verifForm = document.getElementById('verifikasi-form');
  if (verifForm) {
    const ketInput = document.getElementById('keterangan-verifikasi');
    const qtyInputs = Array.from(verifForm.querySelectorAll('[data-verif-qty]'));
    const radios = Array.from(verifForm.querySelectorAll('input[name="status_verifikasi"]'));

    function selectRadio(value) {
      const target = radios.find((r) => r.value === value);
      if (target) target.checked = true;
    }

    radios.forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (!radio.checked) return;
        if (radio.value === 'Ditolak') {
          qtyInputs.forEach((inp) => { inp.value = '0'; });
        } else if (radio.value === 'Disetujui') {
          qtyInputs.forEach((inp) => {
            const req = Number(inp.dataset.requested || 0);
            const max = Number(inp.max || req);
            inp.value = String(Math.min(req, max));
          });
        }
      });
    });

    qtyInputs.forEach(function (inp) {
      inp.addEventListener('input', function () {
        const allZero = qtyInputs.every((el) => Number(el.value || 0) === 0);
        const allFull = qtyInputs.every((el) => Number(el.value || 0) === Number(el.dataset.requested || 0));
        if (allZero) {
          selectRadio('Ditolak');
        } else if (allFull) {
          selectRadio('Disetujui');
        } else {
          selectRadio('Disetujui Sebagian');
        }
      });
    });

    verifForm.addEventListener('submit', function (e) {
      const checked = verifForm.querySelector('input[name="status_verifikasi"]:checked');
      const statusVal = checked ? checked.value : '';
      const ketVal = ketInput ? ketInput.value.trim() : '';

      if ((statusVal === 'Disetujui Sebagian' || statusVal === 'Ditolak') && !ketVal) {
        e.preventDefault();
        toggleFieldError(ketInput, 'keterangan-verifikasi-error', 'Keterangan wajib diisi untuk Disetujui Sebagian dan Ditolak');
        if (ketInput) ketInput.focus();
      } else {
        toggleFieldError(ketInput, 'keterangan-verifikasi-error', '');
      }
    });
  }

  // 4. Pindah Penyerahan pada Pengembalian Bahan
  const pilihPenyerahan = document.getElementById('pilih-penyerahan');
  if (pilihPenyerahan) {
    pilihPenyerahan.addEventListener('change', function () {
      window.location.href = `/laboran/pengembalian?penyerahanId=${encodeURIComponent(pilihPenyerahan.value)}`;
    });
  }

  // 5. Cascading Bahan -> Batch -> Stok Sisa pada Penyesuaian Stok
  const adjForm = document.getElementById('adj-form');
  const batchesJsonEl = document.getElementById('batches-json');
  if (adjForm && batchesJsonEl) {
    const batches = JSON.parse(batchesJsonEl.textContent || '[]');
    const bahanAdj = document.getElementById('bahan-adj');
    const batchAdj = document.getElementById('batch-adj');
    const stokSisaAdj = document.getElementById('stok-sisa-adj');
    const jumlahKurang = document.getElementById('jumlah-kurang');
    const alasanAdj = document.getElementById('alasan-adj');

    function formatDate(iso) {
      if (!iso) return '-';
      const p = String(iso).split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
    }

    function updateBatchDetails() {
      if (!batchAdj || !stokSisaAdj) return;
      const b = batches.find((item) => item.id === Number(batchAdj.value));
      if (b) {
        stokSisaAdj.value = `${b.stokSisa} ${b.satuan}`;
        if (jumlahKurang) jumlahKurang.max = String(b.stokSisa);
      } else {
        stokSisaAdj.value = '0';
      }
    }

    function populateBatchesForMaterial(matId) {
      if (!batchAdj) return;
      const list = batches.filter((b) => b.materialId === Number(matId) && b.stokSisa > 0);
      batchAdj.innerHTML = '';
      if (list.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Tidak ada batch dengan stok tersedia';
        batchAdj.appendChild(opt);
      } else {
        list.forEach((b) => {
          const opt = document.createElement('option');
          opt.value = String(b.id);
          opt.textContent = `ID ${b.id} · stok sisa ${b.stokSisa} · ED ${formatDate(b.tglKedaluwarsa)}`;
          batchAdj.appendChild(opt);
        });
      }
      updateBatchDetails();
    }

    if (bahanAdj) {
      bahanAdj.addEventListener('change', function () {
        populateBatchesForMaterial(bahanAdj.value);
      });
    }
    if (batchAdj) {
      batchAdj.addEventListener('change', updateBatchDetails);
    }

    adjForm.addEventListener('submit', function (e) {
      let valid = true;
      const qtyErr = document.getElementById('jumlah-kurang-error');
      const alasanErr = document.getElementById('alasan-adj-error');
      const maxVal = jumlahKurang ? Number(jumlahKurang.max || 0) : 0;
      const qtyVal = jumlahKurang ? Number(jumlahKurang.value || 0) : 0;

      if (!qtyVal || qtyVal <= 0 || (maxVal > 0 && qtyVal > maxVal)) {
        valid = false;
        if (qtyErr) {
          qtyErr.querySelector('[data-error-text]').textContent = `Jumlah pengurangan harus lebih dari 0 dan maksimal ${maxVal}`;
          qtyErr.classList.remove('hidden');
          qtyErr.classList.add('flex');
        }
      } else if (qtyErr) {
        qtyErr.classList.add('hidden');
        qtyErr.classList.remove('flex');
      }

      if (!alasanAdj || alasanAdj.value.trim().length < 3) {
        valid = false;
        if (alasanErr) {
          alasanErr.querySelector('[data-error-text]').textContent = 'Alasan pengurangan minimal 3 karakter';
          alasanErr.classList.remove('hidden');
          alasanErr.classList.add('flex');
        }
      } else if (alasanErr) {
        alasanErr.classList.add('hidden');
        alasanErr.classList.remove('flex');
      }

      if (!valid) {
        e.preventDefault();
        return;
      }

      const selectedBatchOption = batchAdj
        ? batchAdj.options[batchAdj.selectedIndex]
        : null;
      const batchLabel = selectedBatchOption
        ? selectedBatchOption.textContent.trim()
        : `Batch ${batchAdj ? batchAdj.value : ''}`;
      if (!window.confirm(`Kurangi stok ${batchLabel} sebesar ${qtyVal}?`)) {
        e.preventDefault();
      }
    });
  }
})();
