import { ZodError } from 'zod';
import { env } from '../config/environment.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    status: 'error',
    message: 'Endpoint tidak ditemukan',
  });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const isValidationError = error instanceof ZodError;
  const candidateStatus = isValidationError
    ? 422
    : Number(error.statusCode || error.status);
  const statusCode =
    Number.isInteger(candidateStatus) && candidateStatus >= 400 && candidateStatus <= 599
      ? candidateStatus
      : 500;

  if (statusCode >= 500) {
    if (env.NODE_ENV === 'production') {
      console.error('Kesalahan internal server', { code: error.code });
    } else {
      console.error(error);
    }
  }

  const response = {
    status: 'error',
    message:
      isValidationError
        ? 'Validasi gagal'
        : statusCode >= 500 && env.NODE_ENV === 'production'
          ? 'Terjadi kesalahan server'
          : error.message || 'Terjadi kesalahan server',
  };

  if (isValidationError) {
    response.errors = error.issues.map((issue) => ({
      field: issue.path.join('.') || 'request',
      message: issue.message,
    }));
  }

  res.status(statusCode).json(response);
}