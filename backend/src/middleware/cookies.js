/**
 * Lightweight RFC 6265 cookie header parser middleware.
 * Populates req.cookies without adding an extra runtime dependency.
 * If cookie-parser is added later, this stays safely compatible (skips if req.cookies exists).
 */
function parseCookies(req, _res, next) {
    if (req.cookies && typeof req.cookies === "object") {
        return next();
    }

    const cookies = {};
    const header = req.headers.cookie;

    if (typeof header === "string" && header.length > 0) {
        const pairs = header.split(";");
        for (const pair of pairs) {
            const idx = pair.indexOf("=");
            if (idx === -1) continue;

            const key = pair.slice(0, idx).trim();
            if (!key) continue;

            const rawValue = pair.slice(idx + 1).trim();
            try {
                cookies[key] = decodeURIComponent(rawValue);
            } catch {
                cookies[key] = rawValue;
            }
        }
    }

    req.cookies = cookies;
    return next();
}

module.exports = parseCookies;
