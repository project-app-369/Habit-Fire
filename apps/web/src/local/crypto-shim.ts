// The browser build has no passwords or sessions: auth.ts is bundled for toPublicUser and
// isValidTimeZone only, so its node:crypto calls are never reached.
const unavailable = () => {
  throw new Error("node:crypto is not available in the local (GitHub Pages) build");
};
export const createHash = unavailable;
export const randomBytes = unavailable;
export const scrypt = unavailable;
export const timingSafeEqual = unavailable;
