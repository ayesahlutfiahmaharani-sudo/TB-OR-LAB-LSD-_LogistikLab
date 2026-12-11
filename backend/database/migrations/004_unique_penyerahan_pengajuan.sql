-- Each approved request may be handed over once.
-- Run this after confirming that existing penyerahan rows have no duplicate id_pengajuan.
ALTER TABLE penyerahan
  ADD CONSTRAINT uq_penyerahan_pengajuan UNIQUE (id_pengajuan);
