import { ZodError } from 'zod';
import multer from 'multer';
import env from '../config/env.js';

export const notFound = (req, res) => {
  res.status(404).json({ message: `Not found: ${req.originalUrl}` });
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Server error';
  let errors;

  if (err instanceof ZodError) {
    status = 400;
    message = 'Validation failed';
    errors = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  } else if (err.name === 'ValidationError') {
    status = 400;
    errors = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}`;
  } else if (err.code === 11000) {
    status = 409;
    message = `Duplicate value for ${Object.keys(err.keyValue || {}).join(', ') || 'unique field'}`;
  } else if (err instanceof multer.MulterError) {
    status = 400;
  } else if (err.type === 'entity.too.large') {
    status = 413;
  }

  if (status >= 500) {
    console.error(err);
    if (env.isProd) message = 'Server error';
  }
  res.status(status).json({ message, ...(errors && { errors }), ...(err.details && { details: err.details }) });
};
