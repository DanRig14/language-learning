import pkg from "../package.json";

/**
 * Authoritative Tulumi version derived directly from frontend/package.json.
 * Displayed in the bottom-right corner of the login page.
 * Increment frontend/package.json (and backend/app/main.py) by +1 patch after every completed prompt.
 */
export const APP_VERSION = `v${pkg.version}`;
