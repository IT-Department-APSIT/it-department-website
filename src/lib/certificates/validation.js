/**
 * Validation, normalization, and preflight checks for certificate recipients & designs.
 */

const COMMON_DOMAIN_TYPOS = {
    'gmial.com': 'gmail.com',
    'gmai.com': 'gmail.com',
    'gamil.com': 'gmail.com',
    'gnail.com': 'gmail.com',
    'gmail.co': 'gmail.com',
    'gmail.con': 'gmail.com',
    'yaho.com': 'yahoo.com',
    'yahooo.com': 'yahoo.com',
    'hotmal.com': 'hotmail.com',
    'hotmial.com': 'hotmail.com',
    'outlok.com': 'outlook.com',
    'outllok.com': 'outlook.com',
    'apsit.edu.in.com': 'apsit.edu.in',
};

const LOWERCASE_PARTICLES = new Set(['de', 'da', 'do', 'dos', 'van', 'von', 'bin', 'al']);

export function normalizeWhitespace(value) {
    return String(value ?? '')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

export function toSmartTitleCase(name) {
    const clean = normalizeWhitespace(name)
        .replace(/\s*-\s*/g, '-')
        .replace(/\s*'\s*/g, "'");
    if (!clean) return '';

    return clean
        .split(' ')
        .map((word, index) => {
            const lower = word.toLowerCase();
            if (index > 0 && LOWERCASE_PARTICLES.has(lower)) {
                return lower;
            }
            // Preserve hyphenated names (Jean-Luc), apostrophes (D'Souza), and dotted initials (A.P. / S.K.)
            return word
                .split('-')
                .map((part) => {
                    if (!part) return part;
                    if (/^(?:[a-z]\.)+$/i.test(part)) return part.toUpperCase();
                    return part
                        .split("'")
                        .map((seg) =>
                            seg ? seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase() : seg
                        )
                        .join("'");
                })
                .join('-');
        })
        .join(' ');
}

export function validateEmailAddress(email) {
    const clean = normalizeWhitespace(email).toLowerCase();
    if (!clean) {
        return { valid: false, reason: 'Missing email', suggestion: null };
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(clean)) {
        return { valid: false, reason: 'Invalid email syntax', suggestion: null };
    }

    const [local, domain] = clean.split('@');
    if (COMMON_DOMAIN_TYPOS[domain]) {
        return {
            valid: true,
            warning: `Possible domain typo (${domain} -> ${COMMON_DOMAIN_TYPOS[domain]})`,
            suggestion: `${local}@${COMMON_DOMAIN_TYPOS[domain]}`,
        };
    }

    return { valid: true, warning: null, suggestion: null };
}

export function isMessyName(name) {
    const raw = String(name ?? '');
    const clean = normalizeWhitespace(raw);
    const reasons = [];

    if (!clean) {
        return { messy: true, severe: true, reasons: ['Missing name'] };
    }

    if (clean.length < 2 || /^(na|n\/a|nil|none|test|\.+|-+)$/i.test(clean)) {
        reasons.push('Placeholder or too short');
        return { messy: true, severe: true, reasons };
    }

    if (/\d/.test(clean)) {
        reasons.push('Contains numbers');
    }

    if (/[^a-zA-Z\s.'-]/.test(clean)) {
        reasons.push('Contains unusual symbols');
    }

    if (raw !== clean || /\s{2,}/.test(raw)) {
        reasons.push('Extra whitespace');
    }

    const lettersOnly = clean.replace(/[^a-zA-Z]/g, '');
    if (lettersOnly.length >= 3) {
        if (lettersOnly === lettersOnly.toUpperCase()) {
            reasons.push('ALL CAPS');
        } else if (lettersOnly === lettersOnly.toLowerCase()) {
            reasons.push('all lowercase');
        } else if (/\b[A-Z]{2,}[a-z]+\b/.test(clean)) {
            reasons.push('Mixed capitalization');
        }
    }

    if (clean.length > 34) {
        reasons.push(`Long name (${clean.length} chars)`);
    }

    return {
        messy: reasons.length > 0,
        severe: reasons.includes('Missing name') || reasons.includes('Placeholder or too short'),
        reasons,
    };
}

/**
 * Measure rendered width of text against a template's name box using canvas context if available.
 */
export function estimateNameOverflow(name, template) {
    if (!template?.layout_config?.nameBox || !template?.image_width) {
        return { overflows: false, fittedFontSize: null };
    }

    const box = template.layout_config.nameBox;
    const maxFontPx = Number(box.fontSize || 64);
    const minFontPx = Number(box.minFontSize || Math.max(18, Math.round(maxFontPx * 0.45)));
    const boxWidthPx = ((Number(box.w) || 60) / 100) * Number(template.image_width);

    if (typeof document === 'undefined') {
        // Fallback character approximation on server
        const approxWidth = String(name || '').length * maxFontPx * 0.56;
        return {
            overflows: approxWidth > boxWidthPx,
            fittedFontSize: approxWidth > boxWidthPx ? minFontPx : maxFontPx,
        };
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const fontWeight = box.fontWeight || '700';
    const fontStyle = box.italic ? 'italic' : 'normal';
    const fontFamily = box.fontFamily || 'Poppins, sans-serif';

    let size = maxFontPx;
    while (size >= minFontPx) {
        ctx.font = `${fontStyle} ${fontWeight} ${size}px ${fontFamily}`;
        if (ctx.measureText(String(name || '')).width <= boxWidthPx * 0.96) {
            return {
                overflows: size < maxFontPx,
                extremeOverflow: false,
                fittedFontSize: size,
            };
        }
        size -= 2;
    }

    return {
        overflows: true,
        extremeOverflow: true,
        fittedFontSize: minFontPx,
    };
}

/**
 * Run complete preflight validation over recipient rows & position templates.
 * Returns per-row issues + global summary counts.
 */
export function runPreflightValidation({
    rows,
    templatesByPosition,
    requireEmail = false,
}) {
    const emailSeen = new Map();
    const nameSeen = new Map();
    const rowResults = [];

    const summary = {
        total: rows.length,
        errors: 0,
        warnings: 0,
        missingNames: 0,
        messyNames: 0,
        longNames: 0,
        duplicateEmails: 0,
        duplicateNames: 0,
        invalidEmails: 0,
        missingDesigns: 0,
        routedToLeader: 0,
    };

    rows.forEach((row, index) => {
        const cleanName = normalizeWhitespace(row.recipient_name);
        const cleanEmail = normalizeWhitespace(row.recipient_email).toLowerCase();
        const leaderEmail = normalizeWhitespace(row?.extra_data?.leader_email).toLowerCase();
        const hasValidLeaderEmail = Boolean(leaderEmail && validateEmailAddress(leaderEmail).valid);
        const position = normalizeWhitespace(row.position) || 'Participation';
        const template = templatesByPosition[position];

        const errors = [];
        const warnings = [];

        // 1. Name checks
        const nameStatus = isMessyName(row.recipient_name);
        if (!cleanName) {
            errors.push('Missing recipient name');
            summary.missingNames += 1;
        } else if (nameStatus.messy) {
            if (nameStatus.severe) {
                errors.push(`Invalid name (${nameStatus.reasons.join(', ')})`);
            } else {
                warnings.push(`Name formatting: ${nameStatus.reasons.join(', ')}`);
                summary.messyNames += 1;
            }
        }

        // 2. Overflow against template box
        if (cleanName && template) {
            const overflow = estimateNameOverflow(cleanName, template);
            if (overflow.extremeOverflow) {
                warnings.push('Name is very long and hits minimum auto-shrink font size');
                summary.longNames += 1;
            } else if (overflow.overflows) {
                warnings.push(`Long name will auto-shrink to ${overflow.fittedFontSize}px to fit box`);
                summary.longNames += 1;
            }
        }

        // 3. Email checks (with Team Leader email fallback)
        if (cleanEmail) {
            const emailCheck = validateEmailAddress(cleanEmail);
            if (!emailCheck.valid) {
                if (hasValidLeaderEmail) {
                    warnings.push(`Invalid student email ("${cleanEmail}") — will send to Leader (${leaderEmail})`);
                    summary.routedToLeader += 1;
                } else if (requireEmail) {
                    errors.push(emailCheck.reason);
                } else {
                    warnings.push(emailCheck.reason);
                }
                summary.invalidEmails += 1;
            } else if (emailCheck.warning) {
                warnings.push(emailCheck.warning);
            }

            if (emailCheck.valid) {
                if (emailSeen.has(cleanEmail)) {
                    warnings.push(`Duplicate email (also row #${emailSeen.get(cleanEmail) + 1})`);
                    summary.duplicateEmails += 1;
                } else {
                    emailSeen.set(cleanEmail, index);
                }
            }
        } else if (hasValidLeaderEmail) {
            summary.routedToLeader += 1;
            warnings.push(`No student email — will send to Leader (${leaderEmail})`);
        } else if (requireEmail) {
            errors.push('Email missing (no student or leader email)');
            summary.invalidEmails += 1;
        }

        // 4. Duplicate name check
        if (cleanName) {
            const nameKey = cleanName.toLowerCase();
            if (nameSeen.has(nameKey)) {
                warnings.push(`Duplicate name (also row #${nameSeen.get(nameKey) + 1})`);
                summary.duplicateNames += 1;
            } else {
                nameSeen.set(nameKey, index);
            }
        }

        // 5. Missing design / unplaced boxes
        if (!template || !template.image_url) {
            errors.push(`No Canva design uploaded for position "${position}"`);
            summary.missingDesigns += 1;
        } else {
            const cfg = template.layout_config || {};
            if (!cfg.nameBox || !cfg.qrBox) {
                errors.push(`Design for "${position}" needs Name and QR boxes placed`);
                summary.missingDesigns += 1;
            }
        }

        if (errors.length > 0) summary.errors += 1;
        if (warnings.length > 0) summary.warnings += 1;

        rowResults.push({
            index,
            errors,
            warnings,
            hasError: errors.length > 0,
            hasWarning: warnings.length > 0,
        });
    });

    return {
        canIssue: summary.errors === 0 && rows.length > 0,
        summary,
        rowResults,
    };
}

export function sanitizeFilename(name) {
    return String(name || 'certificate')
        .replace(/[^a-zA-Z0-9._-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60) || 'certificate';
}
