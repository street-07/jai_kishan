const SAVED_CREDS_PREFIX = 'tractorops_saved_creds_';
const SAVED_ACCOUNTS_PREFIX = 'tractorops_saved_accounts_';
const PENDING_SAVE_PREFIX = 'tractorops_pending_save_';

function readOwnerEmails() {
  const emails = new Set();
  try {
    const multiRaw = localStorage.getItem(`${SAVED_ACCOUNTS_PREFIX}owner`);
    if (multiRaw) {
      const list = JSON.parse(multiRaw);
      if (Array.isArray(list)) {
        list.forEach((item) => {
          if (item?.email) emails.add(String(item.email).trim().toLowerCase());
        });
      }
    }
    const legacyRaw = localStorage.getItem(`${SAVED_CREDS_PREFIX}owner`);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (legacy?.email) emails.add(String(legacy.email).trim().toLowerCase());
    }
  } catch {
    // Ignore malformed storage entries
  }
  return emails;
}

export function getSavedAccounts(portal) {
  try {
    const accounts = [];
    const seen = new Set();

    const addIfValid = (item) => {
      const email = String(item?.email || '').trim();
      const password = String(item?.password || '');
      if (!email || !password) return;
      const key = email.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      accounts.push({
        email,
        password,
        name: String(item?.name || ''),
        savedAt: item?.savedAt || new Date().toISOString(),
      });
    };

    const rawList = localStorage.getItem(`${SAVED_ACCOUNTS_PREFIX}${portal}`);
    if (rawList) {
      const parsedList = JSON.parse(rawList);
      if (Array.isArray(parsedList)) {
        parsedList.forEach(addIfValid);
      }
    }

    const legacyRaw = localStorage.getItem(`${SAVED_CREDS_PREFIX}${portal}`);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw);
      const beforeCount = accounts.length;
      addIfValid(legacyParsed);
      if (accounts.length > beforeCount) {
        localStorage.setItem(`${SAVED_ACCOUNTS_PREFIX}${portal}`, JSON.stringify(accounts));
      }
      localStorage.removeItem(`${SAVED_CREDS_PREFIX}${portal}`);
    }

    if (portal === 'office') {
      const ownerEmails = readOwnerEmails();
      return accounts.filter((acc) => !ownerEmails.has(acc.email.toLowerCase()));
    }
    return accounts;
  } catch {
    return [];
  }
}

export function getSavedCredentials(portal) {
  const accounts = getSavedAccounts(portal);
  return accounts[0] || null;
}

export function saveCredentials(portal, { email, password, name }) {
  if (!email || !password) return;
  const cleanEmail = String(email).trim();
  const payload = {
    email: cleanEmail,
    password: String(password),
    name: String(name || ''),
    savedAt: new Date().toISOString(),
  };
  const existing = getSavedAccounts(portal).filter(
    (item) => item.email.toLowerCase() !== cleanEmail.toLowerCase()
  );
  // Strictly isolated per-portal storage; do NOT push into shared browser PasswordCredential manager
  // so Admin credentials never autofill into Office Staff login or Staff Creation forms.
  localStorage.setItem(`${SAVED_ACCOUNTS_PREFIX}${portal}`, JSON.stringify([payload, ...existing]));
  localStorage.removeItem(`${SAVED_CREDS_PREFIX}${portal}`);
}

export function removeSavedCredential(portal, email) {
  const target = String(email || '').trim().toLowerCase();
  if (!target) return;
  const next = getSavedAccounts(portal).filter((item) => item.email.toLowerCase() !== target);
  if (next.length > 0) {
    localStorage.setItem(`${SAVED_ACCOUNTS_PREFIX}${portal}`, JSON.stringify(next));
  } else {
    localStorage.removeItem(`${SAVED_ACCOUNTS_PREFIX}${portal}`);
  }
  localStorage.removeItem(`${SAVED_CREDS_PREFIX}${portal}`);
}

export function clearSavedCredentials(portal) {
  localStorage.removeItem(`${SAVED_ACCOUNTS_PREFIX}${portal}`);
  localStorage.removeItem(`${SAVED_CREDS_PREFIX}${portal}`);
}

export function markPendingSavePrompt(portal, { email, password, name }) {
  const cleanEmail = String(email || '').trim();
  const cleanPassword = String(password || '');
  if (!cleanEmail || !cleanPassword) return;
  const alreadySaved = getSavedAccounts(portal).some(
    (acc) => acc.email.toLowerCase() === cleanEmail.toLowerCase() && acc.password === cleanPassword
  );
  if (alreadySaved) {
    return;
  }
  sessionStorage.setItem(
    `${PENDING_SAVE_PREFIX}${portal}`,
    JSON.stringify({ email: cleanEmail, password: cleanPassword, name: name || '' })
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
