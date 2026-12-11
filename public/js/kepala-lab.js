/**
 * Interaksi sisi klien untuk peran Kepala Lab:
 * - Toggle dropdown menu Ekspor (PDF / Excel) pada Laporan Mutasi
 */
(function () {
  const eksporBtn = document.getElementById('ekspor-btn');
  const eksporMenu = document.getElementById('ekspor-menu');
  if (!eksporBtn || !eksporMenu) return;

  function setEksporOpen(open) {
    eksporMenu.classList.toggle('hidden', !open);
    eksporBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    eksporBtn.classList.toggle('bg-primary-light', open);
    eksporBtn.classList.toggle('text-on-primary-light', open);
    eksporBtn.classList.toggle('bg-surface', !open);
    eksporBtn.classList.toggle('text-primary', !open);
  }

  eksporBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    const willOpen = eksporMenu.classList.contains('hidden');
    setEksporOpen(willOpen);
  });

  document.addEventListener('click', function (e) {
    if (!eksporMenu.classList.contains('hidden') && !eksporMenu.contains(e.target) && !eksporBtn.contains(e.target)) {
      setEksporOpen(false);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') setEksporOpen(false);
  });
})();
