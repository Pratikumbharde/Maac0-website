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
    message = 'Please check the highlighted fields.';
    errors = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  } else if (err.name === 'ValidationError') {
    status = 400;
    errors = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'Something in this form is not valid. Please check it and try again.';
  } else if (err.code === 11000) {
    status = 409;
    const key = Object.keys(err.keyValue || {})[0] || '';
    message = /slug|path/.test(key)
      ? 'This web address is already used. Please choose another one.'
      : key === 'email'
        ? 'This email address is already used.'
        : 'This is already used by another item. Please choose a different value.';
  } else if (err instanceof multer.MulterError) {
    status = 400;
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'This is too large to save. Please use a smaller file or less text.';
  }

  // HttpError(status, message, [{ path, message }]): field messages the admin forms show next to the field.
  if (!errors && Array.isArray(err.details) && err.details.every((d) => d && typeof d.path === 'string')) errors = err.details;

  if (status >= 500) {
    console.error(err);
    if (env.isProd) message = 'Something went wrong on our side. Please try again in a moment.';
  }
  res.status(status).json({ message, ...(errors && { errors }), ...(err.details && { details: err.details }) });
};
