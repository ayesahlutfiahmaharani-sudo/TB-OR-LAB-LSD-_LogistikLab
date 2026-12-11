import {
  getExpiryWarnings,
  getLowStockWarnings,
} from '../services/peringatanService.js';

export async function lowStock(req, res) {
  const data = await getLowStockWarnings();

  res.status(200).json({ status: 'success', data });
}

export async function expiryWarnings(req, res) {
  const data = await getExpiryWarnings();

  res.status(200).json({ status: 'success', data });
}
