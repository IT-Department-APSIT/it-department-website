import crypto from 'crypto';

// Unambiguous uppercase alphanumeric set (omits 0, O, 1, I, L)
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generate a cryptographically random, human-readable, unguessable certificate code.
 * Example: APSIT-IT-2026-7K9M3P
 */
export function generateCertificateCode(prefix = 'APSIT-IT', randomLength = 6) {
    const cleanPrefix = String(prefix || 'APSIT-IT')
        .toUpperCase()
        .replace(/[^A-Z0-9-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || 'APSIT-IT';

    const bytes = crypto.randomBytes(randomLength);
    let token = '';
    for (let i = 0; i < randomLength; i++) {
        token += ALPHABET[bytes[i] % ALPHABET.length];
    }

    return `${cleanPrefix}-${token}`;
}

/**
 * Generate a default prefix from an event title and date.
 */
export function suggestCodePrefix(eventTitle, eventDate) {
    const year = eventDate ? new Date(eventDate).getFullYear() : new Date().getFullYear();
    const safeYear = Number.isNaN(year) ? new Date().getFullYear() : year;

    const words = String(eventTitle || '')
        .toUpperCase()
        .replace(/[^A-Z0-9\s]/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (words.length === 0) {
        return `APSIT-IT-${safeYear}`;
    }

    if (words.length === 1) {
        return `${words[0].slice(0, 10)}-${safeYear}`;
    }

    const acronym = words.map((w) => w[0]).join('').slice(0, 6);
    return `APSIT-${acronym}-${safeYear}`;
}
