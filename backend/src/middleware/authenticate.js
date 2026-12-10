import { authenticateToken } from '../services/authService.js';

export async function authenticate(req, res, next) {
  const authorization = req.get('authorization');
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return res.status(401).json({
      status: 'error',
      message: 'Token autentikasi diperlukan',
    });
  }

  const authenticated = await authenticateToken(match[1]);
  req.user = authenticated.user;
  req.auth = authenticated.auth;
  next();
}
