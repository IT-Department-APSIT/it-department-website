/**
 * Multi-format CSV/Excel parser supporting individual sheets, wide team forms,
 * and pipe/bracket-packed team exports.
 */

import { normalizeWhitespace, validateEmailAddress } from './validation.js';

const PLACEHOLDER_RE = /^(?:na|n\/a|nil|none|null|-+|\.+)$/i;

export function isPlaceholderValue(value) {
    const clean = normalizeWhitespace(value);
    return !clean || PLACEHOLDER_RE.test(clean);
}

export function guessColumn(headers, patterns) {
    for (const pat of patterns) {
        const match = headers.find((h) => pat.test(h.trim().toLowerCase()));
        if (match) return match;
    }
    return '';
}

/**
 * Parse strings like:
 *   "Veer Hemal Shah | Div: B | ID: 25202009 | Ph: 9137224526 | Email: 25202009@apsit.edu.in"
 *   "[Member 2] Dhanashri Adawade | Div: B | ID: 25202012 | Email: 25202012@apsit.edu.in"
 */
export function parsePackedPersonEntry(text) {
    let line = normalizeWhitespace(text);
    if (!line) return null;

    let embeddedRole = '';
    const bracketMatch = line.match(/^\[([^\]]+)\]\s*(.+)$/);
    if (bracketMatch) {
        embeddedRole = normalizeWhitespace(bracketMatch[1]);
        line = normalizeWhitespace(bracketMatch[2]);
    }

    const segments = line.split('|').map((s) => normalizeWhitespace(s)).filter(Boolean);
    if (segments.length === 0) return null;

    const rawName = segments[0];
    if (isPlaceholderValue(rawName)) return null;

    let email = '';
    let moodleId = '';
    for (const seg of segments.slice(1)) {
        const emailMatch = seg.match(/^e-?mail\s*:\s*(.+)$/i);
        if (emailMatch) {
            email = normalizeWhitespace(emailMatch[1]).toLowerCase();
            continue;
        }
        const idMatch = seg.match(/^(?:moodle\s*)?id\s*:\s*(.+)$/i);
        if (idMatch) {
            moodleId = normalizeWhitespace(idMatch[1]);
        }
    }

    return {
        name: rawName,
        email,
        moodleId,
        embeddedRole,
    };
}

function detectWideSlots(headers) {
    const slots = [];
    const trimmed = headers.map((h) => ({ raw: h, lower: h.trim().toLowerCase() }));

    // Leader slot
    const leaderNameCol =
        trimmed.find((h) => /(?:team\s*)?leader.*(?:full\s*)?name|^team\s*leader$/.test(h.lower))?.raw || '';
    const leaderEmailCol =
        trimmed.find((h) => /leader.*e-?mail/.test(h.lower))?.raw || '';
    const leaderIdCol =
        trimmed.find((h) => /leader.*(?:moodle|id)/.test(h.lower))?.raw || '';

    if (leaderNameCol) {
        slots.push({
            key: 'leader',
            role: 'Leader',
            nameCol: leaderNameCol,
            emailCol: leaderEmailCol,
            idCol: leaderIdCol,
        });
    }

    // Member 1..N slots
    for (let idx = 1; idx <= 8; idx++) {
        const memCols = trimmed.filter((h) => new RegExp(`member\\s*${idx}\\b`).test(h.lower));
        if (memCols.length === 0) continue;

        const nameCol =
            memCols.find((h) => /name/.test(h.lower) || new RegExp(`^member\\s*${idx}$`).test(h.lower))?.raw || '';
        const emailCol = memCols.find((h) => /e-?mail/.test(h.lower))?.raw || '';
        const idCol = memCols.find((h) => /moodle|\bid\b/.test(h.lower))?.raw || '';

        if (nameCol) {
            slots.push({
                key: `member_${idx}`,
                role: `Member ${idx}`,
                nameCol,
                emailCol,
                idCol,
            });
        }
    }

    return slots;
}

function detectPackedColumns(headers, rawRows) {
    const sample = rawRows.slice(0, 12);
    const cols = [];

    for (const h of headers) {
        const lower = h.trim().toLowerCase();
        const looksLikeMemberHeader =
            /^(?:team\s*)?leader$|^member\s*\d+$|^additional\s*members$/i.test(lower);
        const hasPackedPipeSyntax = sample.some((r) => {
            const val = String(r[h] || '');
            return /\|\s*(?:email|id|div|ph)\s*:/i.test(val) || /^\[member\s*\d+\]/im.test(val);
        });

        if (looksLikeMemberHeader && hasPackedPipeSyntax) {
            cols.push(h);
        } else if (hasPackedPipeSyntax) {
            cols.push(h);
        }
    }

    return cols;
}

export function guessImportConfig(headers, rawRows) {
    const teamCol = guessColumn(headers, [/^team\s*name$/, /team\s*name/, /^team$/]);
    const roleCol = guessColumn(headers, [/^role$/, /member\s*role/, /role/]);
    const positionCol = guessColumn(headers, [/position/, /award/, /rank/, /prize/]);
    const timestampCol = guessColumn(headers, [/timestamp/, /submitted/]);

    const packedCols = detectPackedColumns(headers, rawRows);
    const wideSlots = detectWideSlots(headers);

    let importMode = 'standard';
    if (packedCols.length >= 2) {
        importMode = 'packed_team';
    } else if (wideSlots.length >= 2) {
        importMode = 'wide_team';
    }

    const guessedFull = guessColumn(headers, [
        /^full\s*name$/,
        /^student\s*name$/,
        /^participant\s*name$/,
        /^name$/,
        /full\s*name/,
    ]);
    const guessedFirst = guessColumn(headers, [/first\s*name/, /fname/]);
    const guessedMid = guessColumn(headers, [/middle\s*name/, /mname/]);
    const guessedLast = guessColumn(headers, [/last\s*name/, /surname/, /lname/]);
    const guessedEmail = guessColumn(headers, [/^e-?mail(\s*address)?$/, /e-?mail/]);
    const guessedMoodle = guessColumn(headers, [/moodle/, /^id$/]);

    return {
        importMode,
        nameMode: !guessedFull && guessedFirst ? 'split' : 'single',
        fullNameCol: guessedFull || headers[0] || '',
        firstNameCol: guessedFirst,
        middleNameCol: guessedMid,
        lastNameCol: guessedLast,
        emailCol: guessedEmail,
        moodleIdCol: guessedMoodle,
        positionCol,
        teamCol,
        roleCol,
        timestampCol,
        wideSlots,
        packedCols,
    };
}

/**
 * Link Team Leader emails to any teammate in the same team.
 * Used across Standard, Wide Team, and Packed Team formats so missing-email
 * teammates can still be dispatched in one bundle to their Team Leader.
 */
export function linkTeamLeaders(flatRows) {
    const teamLeaderMap = new Map();

    for (const row of flatRows) {
        const teamName = normalizeWhitespace(row?.extra_data?.team_name);
        if (!teamName) continue;
        const teamKey = teamName.toLowerCase();

        const cleanEmail = normalizeWhitespace(row.recipient_email).toLowerCase();
        const isEmailValid = Boolean(cleanEmail && validateEmailAddress(cleanEmail).valid);
        if (!isEmailValid) continue;

        const isLeaderRole = /leader/i.test(String(row?.extra_data?.role || ''));
        const existing = teamLeaderMap.get(teamKey);

        if (!existing || (isLeaderRole && !existing.isLeaderRole)) {
            teamLeaderMap.set(teamKey, {
                leaderEmail: cleanEmail,
                leaderName: normalizeWhitespace(row.recipient_name),
                isLeaderRole,
            });
        }
    }

    return flatRows.map((row) => {
        const teamName = normalizeWhitespace(row?.extra_data?.team_name);
        if (!teamName) return row;

        const leader = teamLeaderMap.get(teamName.toLowerCase());
        if (!leader) return row;

        const cleanEmail = normalizeWhitespace(row.recipient_email).toLowerCase();
        const hasOwnValidEmail = Boolean(cleanEmail && validateEmailAddress(cleanEmail).valid);

        return {
            ...row,
            extra_data: {
                ...(row.extra_data || {}),
                leader_email: leader.leaderEmail,
                leader_name: leader.leaderName,
                route_via_leader: !hasOwnValidEmail,
            },
        };
    });
}

function makeLocalId() {
    return `row_${Math.random().toString(36).slice(2, 10)}`;
}

export function transformSheetRows({ rawRows, config, defaultPosition, positions }) {
    const fallbackPos = defaultPosition || 'Participation';
    const discoveredPositions = new Set();
    let skippedEmpty = 0;
    let skippedDuplicates = 0;
    const flatRows = [];

    const recordPos = (rawPos) => {
        const pos = normalizeWhitespace(rawPos) || fallbackPos;
        if (rawPos && !positions.includes(pos)) {
            discoveredPositions.add(pos);
        }
        return pos;
    };

    if (config.importMode === 'wide_team') {
        const slots = Array.isArray(config.wideSlots) ? config.wideSlots : [];
        for (const raw of rawRows) {
            const teamName = config.teamCol ? normalizeWhitespace(raw[config.teamCol]) : '';
            const position = recordPos(config.positionCol ? raw[config.positionCol] : '');
            const timestamp = config.timestampCol ? String(raw[config.timestampCol] || '') : '';
            const seenNames = new Set();
            const seenIds = new Set();

            for (const slot of slots) {
                const rawName = slot.nameCol ? raw[slot.nameCol] : '';
                if (isPlaceholderValue(rawName)) {
                    skippedEmpty += 1;
                    continue;
                }

                const cleanName = normalizeWhitespace(rawName);
                const nameKey = cleanName.toLowerCase();
                const rawId = slot.idCol ? normalizeWhitespace(raw[slot.idCol]) : '';
                const cleanId = isPlaceholderValue(rawId) ? '' : rawId;
                const cleanEmail = slot.emailCol
                    ? normalizeWhitespace(raw[slot.emailCol]).toLowerCase()
                    : '';

                if (seenNames.has(nameKey) || (cleanId && seenIds.has(cleanId.toLowerCase()))) {
                    skippedDuplicates += 1;
                    continue;
                }
                seenNames.add(nameKey);
                if (cleanId) seenIds.add(cleanId.toLowerCase());

                flatRows.push({
                    _localId: makeLocalId(),
                    recipient_name: cleanName,
                    recipient_email: cleanEmail,
                    position,
                    extra_data: {
                        team_name: teamName,
                        role: slot.role,
                        moodle_id: cleanId,
                        timestamp,
                    },
                });
            }
        }
    } else if (config.importMode === 'packed_team') {
        const packedCols = Array.isArray(config.packedCols) ? config.packedCols : [];
        for (const raw of rawRows) {
            const teamName = config.teamCol ? normalizeWhitespace(raw[config.teamCol]) : '';
            const position = recordPos(config.positionCol ? raw[config.positionCol] : '');
            const timestamp = config.timestampCol ? String(raw[config.timestampCol] || '') : '';
            const seenNames = new Set();
            const seenIds = new Set();

            for (const col of packedCols) {
                const cell = String(raw[col] || '');
                const lines = cell.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                for (const line of lines) {
                    const parsed = parsePackedPersonEntry(line);
                    if (!parsed) {
                        skippedEmpty += 1;
                        continue;
                    }

                    const nameKey = parsed.name.toLowerCase();
                    if (
                        seenNames.has(nameKey) ||
                        (parsed.moodleId && seenIds.has(parsed.moodleId.toLowerCase()))
                    ) {
                        skippedDuplicates += 1;
                        continue;
                    }
                    seenNames.add(nameKey);
                    if (parsed.moodleId) seenIds.add(parsed.moodleId.toLowerCase());

                    const role =
                        parsed.embeddedRole ||
                        (/leader/i.test(col) ? 'Leader' : normalizeWhitespace(col));

                    flatRows.push({
                        _localId: makeLocalId(),
                        recipient_name: parsed.name,
                        recipient_email: parsed.email,
                        position,
                        extra_data: {
                            team_name: teamName,
                            role,
                            moodle_id: parsed.moodleId,
                            timestamp,
                        },
                    });
                }
            }
        }
    } else {
        for (const raw of rawRows) {
            let fullName = '';
            if (config.nameMode === 'split') {
                fullName = [
                    raw[config.firstNameCol],
                    raw[config.middleNameCol],
                    raw[config.lastNameCol],
                ]
                    .map((part) => normalizeWhitespace(part))
                    .filter(Boolean)
                    .join(' ');
            } else {
                fullName = normalizeWhitespace(raw[config.fullNameCol]);
            }

            const email = config.emailCol
                ? normalizeWhitespace(raw[config.emailCol]).toLowerCase()
                : '';
            const position = recordPos(config.positionCol ? raw[config.positionCol] : '');
            const teamName = config.teamCol ? normalizeWhitespace(raw[config.teamCol]) : '';
            const role = config.roleCol ? normalizeWhitespace(raw[config.roleCol]) : '';
            const moodleId = config.moodleIdCol ? normalizeWhitespace(raw[config.moodleIdCol]) : '';

            flatRows.push({
                _localId: makeLocalId(),
                recipient_name: fullName,
                recipient_email: email,
                position,
                extra_data: {
                    ...(teamName ? { team_name: teamName } : {}),
                    ...(role ? { role } : {}),
                    ...(moodleId ? { moodle_id: moodleId } : {}),
                    timestamp: config.timestampCol ? String(raw[config.timestampCol] || '') : '',
                },
            });
        }
    }

    return {
        rows: linkTeamLeaders(flatRows),
        skippedEmpty,
        skippedDuplicates,
        discoveredPositions: Array.from(discoveredPositions),
    };
}
