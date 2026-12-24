const SAVED_CREDS_PREFIX = 'tractorops_saved_creds_';
const PENDING_SAVE_PREFIX = 'tractorops_pending_save_';

export function getSavedCredentials(portal) {
  try {
    const raw = localStorage.getItem(`${SAVED_CREDS_PREFIX}${portal}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.email || !parsed?.password) return null;
    if (portal === 'office') {
      const ownerRaw = localStorage.getItem(`${SAVED_CREDS_PREFIX}owner`);
      const ownerParsed = ownerRaw ? JSON.parse(ownerRaw) : null;
      if (ownerParsed?.email && parsed.email.toLowerCase() === ownerParsed.email.toLowerCase()) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCredentials(portal, { email, password, name }) {
  if (!email || !password) return;
  const payload = {
    email: String(email).trim(),
    password: String(password),
    name: String(name || ''),
    savedAt: new Date().toISOString(),
  };
  // Strictly isolated per-portal storage; do NOT push into shared browser PasswordCredential manager
  // so Admin credentials never autofill into Office Staff login or Staff Creation forms.
  localStorage.setItem(`${SAVED_CREDS_PREFIX}${portal}`, JSON.stringify(payload));
}

export function clearSavedCredentials(portal) {
  localStorage.removeItem(`${SAVED_CREDS_PREFIX}${portal}`);
}

export function markPendingSavePrompt(portal, { email, password, name }) {
  const existing = getSavedCredentials(portal);
  if (existing && existing.email === String(email).trim() && existing.password === String(password)) {
    return;
  }
  sessionStorage.setItem(
    `${PENDING_SAVE_PREFIX}${portal}`,
    JSON.stringify({ email: String(email).trim(), password: String(password), name: name || '' })
  );
}

export function consumePendingSavePrompt(portal) {
  try {
    const raw = sessionStorage.getItem(`${PENDING_SAVE_PREFIX}${portal}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function dismissPendingSavePrompt(portal) {
  sessionStorage.removeItem(`${PENDING_SAVE_PREFIX}${portal}`);
}
