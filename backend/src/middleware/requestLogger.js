/**
 * Structured HTTP request logger with request correlation.
 * Logs timestamp, severity, requestId, route, statusCode, durationMs, and safe userId/caseId.
 * Never logs passwords, API keys, cookies, auth tokens, or document contents.
 */
export function requestLoggerMiddleware(req, res, next) {
  const startTime = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startTime) / 1_000_000;
    const statusCode = res.statusCode;
    const severity = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';

    const routePath = req.route?.path
      ? `${req.baseUrl || ''}${req.route.path}`
      : req.originalUrl?.split('?')[0] || req.path;

    const payload = {
      timestamp: new Date().toISOString(),
      severity,
      requestId: req.id,
      method: req.method,
      route: routePath,
      path: req.originalUrl?.split('?')[0] || req.originalUrl,
      statusCode,
      durationMs: Number(durationMs.toFixed(2))
    };

    if (req.user?.id) {
      payload.userId = req.user.id;
    }

    const caseId = req.params?.caseId || (routePath.includes('/cases/') ? req.params?.id : undefined);
    if (caseId) {
      payload.caseId = caseId;
    }

    if (res.locals?.errorCode) {
      payload.errorClass = res.locals.errorCode;
    }

    console.log(JSON.stringify(payload));
  });

  next();
}
