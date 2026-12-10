export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.peran)) {
      return res.status(403).json({
        status: 'error',
        message: 'Anda tidak berhak mengakses fitur ini',
      });
    }

    next();
  };
}
