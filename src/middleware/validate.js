// src/middleware/validate.js
// express-validator result checker — call after validation chains

import { validationResult } from 'express-validator';

/**
 * validate
 * Reads express-validator results and returns 400 with first error if any.
 */
export const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: errors.array()[0].msg,
      errors: errors.array(),
    });
  }
  next();
};
