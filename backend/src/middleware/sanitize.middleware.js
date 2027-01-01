const PROTOTYPE_POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const sanitizeObjectInPlace = (target) => {
  if (!target || typeof target !== 'object') {
    return target;
  }

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i += 1) {
      sanitizeObjectInPlace(target[i]);
    }
    return target;
  }

  for (const key of Object.keys(target)) {
    // Strip MongoDB operator keys ($where, $ne, etc.), dotted paths, and prototype pollution keys
    if (key.startsWith('$') || key.includes('.') || PROTOTYPE_POLLUTION_KEYS.has(key)) {
      delete target[key];
      continue;
    }

    const value = target[key];
    if (value && typeof value === 'object') {
      sanitizeObjectInPlace(value);
    }
  }

  return target;
};

export const sanitizeMiddleware = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    sanitizeObjectInPlace(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeObjectInPlace(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeObjectInPlace(req.params);
  }
  next();
};
