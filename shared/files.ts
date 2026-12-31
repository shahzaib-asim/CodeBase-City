// Which files count, shared by the server (GitHub zips) and the browser (folders on your PC).
export const LIMITS = { zipBytes: 30e6, fileBytes: 500e3, totalBytes: 60e6, files: 1500 };
/** The most code a folder on your PC can send to the AI. */
export const UPLOAD_BYTES = 8e6;

export const SKIP_DIRS = /(^|\/)(node_modules|vendor|dist|build|out|coverage|target|venv|\.venv|__pycache__|\.git|\.next)\//;
export const CODE = /\.(jsx?|tsx?|mjs|cjs|py|rb|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|php|sh|sql|html|css|scss|vue|svelte|json|ya?ml|toml|md)$/i;
export const LOCKFILE = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/;
const SECRET_FILE = /(^|\/)(\.env[^/]*|[^/]*\.(pem|key|pfx|p12|tfvars)|id_(rsa|ed25519)[^/]*|\.npmrc|[^/]*(secret|credential|service[-_]?account)[^/]*\.(json|ya?ml|toml)|appsettings[^/]*\.json)$/i;
const SECRET_TEXT = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[\w-]{20,}|\bAIza[\w-]{30,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{40,}|\bAKIA[0-9A-Z]{16}\b|\bxox[baprs]-[A-Za-z0-9-]{10,}|(postgres(ql)?|mongodb(\+srv)?|mysql|redis|amqp):\/\/[^\s:/'"]+:[^\s@'"]+@|(api[_-]?key|secret|password|passwd|token)["']?\s*[:=]\s*["'][^"'\s]{12,}["']/i;

export const wanted = (path: string) => CODE.test(path) && !SKIP_DIRS.test(path) && !LOCKFILE.test(path) && !SECRET_FILE.test(path);

/** Looks like it has a password or key written into it. A best guess, not a guarantee. */
export const hasSecret = (code: string) => SECRET_TEXT.test(code);

export const countLines = (code: string) => (code ? code.split('\n').length - (code.endsWith('\n') ? 1 : 0) : 0);

/** How a folder from someone's PC is named to the server. The id is random, so it cannot be guessed. */
export const LOCAL_KEY = /^~local\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
