/**
 * Signed stream URLs (P1-7).
 * Prevents open-relay: stream endpoint verifies HMAC token with expiry.
 * Falls back to admin rate-limit when no token present (backward compat during rollout).
 */
import crypto from 'crypto';

function getSecret() {
    return process.env.STREAM_SIGNING_SECRET
        || process.env.ADMIN_PASSWORD
        || 'aurabeat-dev-signing-secret-change-me';
}

export function signStreamToken(fileId, ttlSeconds = 3600) {
    const secret = getSecret();
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const payload = `${fileId}.${exp}`;
    const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    return `${payload}.${sig}`;
}

export function verifyStreamToken(token) {
    try {
        const secret = getSecret();
        const parts = token.split('.');
        if (parts.length < 3) return null;
        const sig = parts.pop();
        const exp = parseInt(parts.pop(), 10);
        const fileId = parts.join('.'); // file_id may contain dots
        if (!fileId || !Number.isFinite(exp)) return null;
        if (Math.floor(Date.now() / 1000) > exp) return null; // expired
        const payload = `${fileId}.${exp}`;
        const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
        if (sig.length !== expected.length) return null;
        if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
        return fileId;
    } catch {
        return null;
    }
}

// Middleware: if ?token= present, verify; else allow but rate-limited (transition period)
export function streamAuthMiddleware(req, res, next) {
    const token = req.query.token;
    if (!token) return next(); // rateLimit still applies; frontend should migrate to signed URLs
    const fileId = verifyStreamToken(token);
    if (!fileId) return res.status(403).send('Invalid or expired stream token.');
    // Token valid — inject verified file_id
    req.verifiedFileId = fileId;
    next();
}
