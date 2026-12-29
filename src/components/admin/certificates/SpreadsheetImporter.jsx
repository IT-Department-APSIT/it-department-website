'use client';

import { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
    FileSpreadsheet,
    Plus,
    Trash2,
    Sparkles,
    AlertTriangle,
    AlertCircle,
    Search,
    Wand2,
    Users,
    Eye,
} from 'lucide-react';
import {
    normalizeWhitespace,
    toSmartTitleCase,
    runPreflightValidation,
} from '@/lib/certificates/validation';

function guessColumn(headers, patterns) {
    for (const pat of patterns) {
        const match = headers.find((h) => pat.test(h.toLowerCase()));
        if (match) return match;
    }
    return '';
}

export default function SpreadsheetImporter({
    rows,
    onChangeRows,
    positions,
    defaultPosition,
    onAddPosition,
    templatesByPosition,
    requireEmail,
    onOpenPreview,
    onMessage,
}) {
    const [sheetHeaders, setSheetHeaders] = useState([]);
    const [rawSheetRows, setRawSheetRows] = useState([]);
    const [nameMode, setNameMode] = useState('single'); // 'single' | 'split'
    const [mapping, setMapping] = useState({
        fullNameCol: '',
        firstNameCol: '',
        middleNameCol: '',
        lastNameCol: '',
        emailCol: '',
        positionCol: '',
        timestampCol: '',
    });

    const [searchQuery, setSearchQuery] = useState('');
    const [filterMode, setFilterMode] = useState('all'); // 'all' | 'issues' | 'winners'
    const [showQuickAssign, setShowQuickAssign] = useState(false);
    const [quickAssignPosition, setQuickAssignPosition] = useState('Winner');
    const [quickAssignInput, setQuickAssignInput] = useState('');

    const handleFileUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = '';

        try {
            const buffer = await file.arrayBuffer();
            const workbook = XLSX.read(buffer, { type: 'array' });
            const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
            const jsonRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });

            if (!jsonRows || jsonRows.length === 0) {
                onMessage?.({ type: 'error', text: 'The uploaded spreadsheet is empty.' });
                return;
            }

            const headers = Object.keys(jsonRows[0]);
            setSheetHeaders(headers);
            setRawSheetRows(jsonRows);

            const guessedFull = guessColumn(headers, [/^full\s*name/, /^student\s*name/, /^participant/, /^name$/]);
            const guessedFirst = guessColumn(headers, [/first\s*name/, /fname/]);
            const guessedMid = guessColumn(headers, [/middle\s*name/, /mname/]);
            const guessedLast = guessColumn(headers, [/last\s*name/, /surname/, /lname/]);
            const guessedEmail = guessColumn(headers, [/e-?mail/]);
            const guessedPos = guessColumn(headers, [/position/, /award/, /rank/, /prize/]);
            const guessedTime = guessColumn(headers, [/timestamp/, /submitted/]);

            const detectedMode = !guessedFull && guessedFirst ? 'split' : 'single';
            const nextMapping = {
                fullNameCol: guessedFull || headers[0] || '',
                firstNameCol: guessedFirst,
                middleNameCol: guessedMid,
                lastNameCol: guessedLast,
                emailCol: guessedEmail,
                positionCol: guessedPos,
                timestampCol: guessedTime,
            };

            setNameMode(detectedMode);
            setMapping(nextMapping);
            applySheetMapping(jsonRows, detectedMode, nextMapping);

            onMessage?.({
                type: 'success',
                text: `Loaded ${jsonRows.length} rows from "${file.name}". Verify column mapping below if needed.`,
            });
        } catch (err) {
            onMessage?.({ type: 'error', text: 'Failed to read spreadsheet: ' + err.message });
        }
    };

    const applySheetMapping = (sourceRows, mode, mapCfg) => {
        const mapped = sourceRows.map((raw) => {
            let fullName = '';
            if (mode === 'split') {
                fullName = [
                    raw[mapCfg.firstNameCol],
                    raw[mapCfg.middleNameCol],
                    raw[mapCfg.lastNameCol],
                ]
                    .map((part) => normalizeWhitespace(part))
                    .filter(Boolean)
                    .join(' ');
            } else {
                fullName = normalizeWhitespace(raw[mapCfg.fullNameCol]);
            }

            const email = mapCfg.emailCol ? normalizeWhitespace(raw[mapCfg.emailCol]).toLowerCase() : '';
            const rawPos = mapCfg.positionCol ? normalizeWhitespace(raw[mapCfg.positionCol]) : '';
            const position = rawPos || defaultPosition || 'Participation';

            if (rawPos && !positions.includes(rawPos)) {
                onAddPosition?.(rawPos);
            }

            return {
                _localId: `row_${Math.random().toString(36).slice(2, 10)}`,
                recipient_name: fullName,
                recipient_email: email,
                position,
                extra_data: {
                    timestamp: mapCfg.timestampCol ? String(raw[mapCfg.timestampCol] || '') : '',
                },
            };
        });

        onChangeRows(mapped);
    };

    const handleMappingChange = (patch, nextMode = nameMode) => {
        const next = { ...mapping, ...patch };
        setMapping(next);
        if (rawSheetRows.length > 0) {
            applySheetMapping(rawSheetRows, nextMode, next);
        }
    };

    const handleCleanAllNames = () => {
        onChangeRows(
            rows.map((r) => ({
                ...r,
                recipient_name: toSmartTitleCase(r.recipient_name),
                recipient_email: normalizeWhitespace(r.recipient_email).toLowerCase(),
            }))
        );
        onMessage?.({ type: 'success', text: 'Cleaned whitespace and applied Title Case to all names.' });
    };

    const handleDeduplicateByEmail = () => {
        const seen = new Map();
        // Iterate from end so latest Google Form submission wins
        for (let i = rows.length - 1; i >= 0; i--) {
            const email = normalizeWhitespace(rows[i].recipient_email).toLowerCase();
            if (!email) {
                seen.set(`__noemail_${i}`, rows[i]);
            } else if (!seen.has(email)) {
                seen.set(email, rows[i]);
            }
        }
        const deduped = Array.from(seen.values()).reverse();
        const removed = rows.length - deduped.length;
        onChangeRows(deduped);
        onMessage?.({
            type: 'success',
            text: removed > 0 ? `Removed ${removed} duplicate email row(s) (kept latest entries).` : 'No duplicate emails found.',
        });
    };

    const handleAddManualRow = () => {
        onChangeRows([
            ...rows,
            {
                _localId: `row_${Math.random().toString(36).slice(2, 10)}`,
                recipient_name: '',
                recipient_email: '',
                position: defaultPosition || 'Participation',
                extra_data: {},
            },
        ]);
    };

    const handleUpdateRow = (localId, patch) => {
        onChangeRows(rows.map((r) => (r._localId === localId ? { ...r, ...patch } : r)));
    };

    const handleDeleteRow = (localId) => {
        onChangeRows(rows.filter((r) => r._localId !== localId));
    };

    const handleQuickAssignApply = () => {
        const tokens = quickAssignInput
            .split(/[\n,]+/)
            .map((t) => normalizeWhitespace(t).toLowerCase())
            .filter(Boolean);

        if (tokens.length === 0) return;

        if (!positions.includes(quickAssignPosition)) {
            onAddPosition?.(quickAssignPosition);
        }

        let matched = 0;
        const nextRows = rows.map((r) => {
            const nameLower = normalizeWhitespace(r.recipient_name).toLowerCase();
            const emailLower = normalizeWhitespace(r.recipient_email).toLowerCase();
            const isMatch = tokens.some(
                (t) => emailLower === t || nameLower === t || nameLower.includes(t)
            );
            if (isMatch) {
                matched += 1;
                return { ...r, position: quickAssignPosition };
            }
            return r;
        });

        onChangeRows(nextRows);
        setQuickAssignInput('');
        setShowQuickAssign(false);
        onMessage?.({
            type: matched > 0 ? 'success' : 'error',
            text:
                matched > 0
                    ? `Marked ${matched} student(s) as "${quickAssignPosition}".`
                    : 'No matching student names or emails found.',
        });
    };

    const preflight = useMemo(
        () =>
            runPreflightValidation({
                rows,
                templatesByPosition,
                requireEmail,
            }),
        [rows, templatesByPosition, requireEmail]
    );

    const visibleRows = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return rows
            .map((row, idx) => ({ row, idx, check: preflight.rowResults[idx] }))
            .filter(({ row, check }) => {
                if (filterMode === 'issues' && !check?.hasError && !check?.hasWarning) return false;
                if (filterMode === 'winners' && row.position === (defaultPosition || 'Participation')) return false;
                if (!q) return true;
                return (
                    row.recipient_name.toLowerCase().includes(q) ||
                    row.recipient_email.toLowerCase().includes(q) ||
                    row.position.toLowerCase().includes(q)
                );
            });
    }, [rows, preflight.rowResults, searchQuery, filterMode, defaultPosition]);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Import & Column Mapping Card */}
            <div style={panelStyle}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                        <label style={goldBtnStyle}>
                            <FileSpreadsheet size={17} />
                            Upload Google Form Excel / CSV
                            <input
                                type="file"
                                accept=".csv,.xlsx,.xls"
                                onChange={handleFileUpload}
                                style={{ display: 'none' }}
                            />
                        </label>
                        <button type="button" onClick={handleAddManualRow} style={secondaryBtnStyle}>
                            <Plus size={16} />
                            Add Row Manually
                        </button>
                        {rows.length > 0 && (
                            <button type="button" onClick={() => setShowQuickAssign((v) => !v)} style={secondaryBtnStyle}>
                                <Wand2 size={15} />
                                Quick-Assign Winners / Ranks
                            </button>
                        )}
                    </div>

                    {rows.length > 0 && (
                        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                            <button type="button" onClick={handleCleanAllNames} style={secondaryBtnStyle}>
                                <Sparkles size={15} color="#fbbf24" />
                                1-Click Clean Names
                            </button>
                            <button type="button" onClick={handleDeduplicateByEmail} style={secondaryBtnStyle}>
                                <Users size={15} />
                                Remove Duplicate Emails
                            </button>
                        </div>
                    )}
                </div>

                {/* Column Mapper */}
                {sheetHeaders.length > 0 && (
                    <div style={{
                        marginTop: '1rem',
                        paddingTop: '1rem',
                        borderTop: '1px solid rgba(255,255,255,0.1)',
                    }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', marginBottom: '0.75rem' }}>
                            <span style={{ color: '#fbbf24', fontSize: '0.85rem', fontWeight: 700 }}>
                                Column Mapping
                            </span>
                            <label style={radioLabelStyle}>
                                <input
                                    type="radio"
                                    checked={nameMode === 'single'}
                                    onChange={() => {
                                        setNameMode('single');
                                        handleMappingChange({}, 'single');
                                    }}
                                />
                                Single Name Column
                            </label>
                            <label style={radioLabelStyle}>
                                <input
                                    type="radio"
                                    checked={nameMode === 'split'}
                                    onChange={() => {
                                        setNameMode('split');
                                        handleMappingChange({}, 'split');
                                    }}
                                />
                                Join First + Middle + Last
                            </label>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.75rem' }}>
                            {nameMode === 'single' ? (
                                <MapSelect
                                    label="Full Name Column *"
                                    value={mapping.fullNameCol}
                                    headers={sheetHeaders}
                                    onChange={(v) => handleMappingChange({ fullNameCol: v })}
                                />
                            ) : (
                                <>
                                    <MapSelect
                                        label="First Name *"
                                        value={mapping.firstNameCol}
                                        headers={sheetHeaders}
                                        onChange={(v) => handleMappingChange({ firstNameCol: v })}
                                    />
                                    <MapSelect
                                        label="Middle Name (optional)"
                                        value={mapping.middleNameCol}
                                        headers={sheetHeaders}
                                        allowEmpty
                                        onChange={(v) => handleMappingChange({ middleNameCol: v })}
                                    />
                                    <MapSelect
                                        label="Last Name"
                                        value={mapping.lastNameCol}
                                        headers={sheetHeaders}
                                        allowEmpty
                                        onChange={(v) => handleMappingChange({ lastNameCol: v })}
                                    />
                                </>
                            )}

                            <MapSelect
                                label="Email Column"
                                value={mapping.emailCol}
                                headers={sheetHeaders}
                                allowEmpty
                                onChange={(v) => handleMappingChange({ emailCol: v })}
                            />
                            <MapSelect
                                label="Position Column (if any)"
                                value={mapping.positionCol}
                                headers={sheetHeaders}
                                allowEmpty
                                emptyLabel={`Default (${defaultPosition || 'Participation'})`}
                                onChange={(v) => handleMappingChange({ positionCol: v })}
                            />
                        </div>
                    </div>
                )}

                {/* Quick Assign Panel */}
                {showQuickAssign && (
                    <div style={{
                        marginTop: '1rem',
                        padding: '1rem',
                        borderRadius: '10px',
                        background: 'rgba(251, 191, 36, 0.08)',
                        border: '1px solid rgba(251, 191, 36, 0.3)',
                    }}>
                        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.6rem' }}>
                            <strong style={{ color: '#fbbf24', fontSize: '0.9rem' }}>Bulk-mark students as:</strong>
                            <select
                                value={quickAssignPosition}
                                onChange={(e) => setQuickAssignPosition(e.target.value)}
                                style={inputDarkStyle}
                            >
                                {positions.map((p) => (
                                    <option key={p} value={p}>{p}</option>
                                ))}
                            </select>
                        </div>
                        <textarea
                            rows={3}
                            value={quickAssignInput}
                            onChange={(e) => setQuickAssignInput(e.target.value)}
                            placeholder="Paste student names or emails (one per line or comma-separated)..."
                            style={{ ...inputDarkStyle, width: '100%', marginBottom: '0.6rem', resize: 'vertical' }}
                        />
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button type="button" onClick={handleQuickAssignApply} style={goldBtnStyle}>
                                Apply Position
                            </button>
                            <button type="button" onClick={() => setShowQuickAssign(false)} style={secondaryBtnStyle}>
                                Cancel
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Preflight Summary Banner */}
            {rows.length > 0 && (
                <div style={{
                    ...panelStyle,
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                        <Badge bg="rgba(255,255,255,0.1)" color="#fff" text={`${preflight.summary.total} Recipients`} />
                        {preflight.summary.errors > 0 && (
                            <Badge bg="rgba(239,68,68,0.2)" color="#fca5a5" text={`${preflight.summary.errors} Blocking Errors`} />
                        )}
                        {preflight.summary.messyNames > 0 && (
                            <Badge bg="rgba(245,158,11,0.2)" color="#fcd34d" text={`${preflight.summary.messyNames} Messy Names`} />
                        )}
                        {preflight.summary.longNames > 0 && (
                            <Badge bg="rgba(245,158,11,0.2)" color="#fcd34d" text={`${preflight.summary.longNames} Long Names`} />
                        )}
                        {preflight.summary.duplicateEmails > 0 && (
                            <Badge bg="rgba(245,158,11,0.2)" color="#fcd34d" text={`${preflight.summary.duplicateEmails} Duplicate Emails`} />
                        )}
                        {preflight.summary.duplicateNames > 0 && (
                            <Badge bg="rgba(245,158,11,0.2)" color="#fcd34d" text={`${preflight.summary.duplicateNames} Duplicate Names`} />
                        )}
                        {preflight.canIssue && preflight.summary.warnings === 0 && (
                            <Badge bg="rgba(34,197,94,0.2)" color="#86efac" text="All checks passed!" />
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => onOpenPreview?.(rows[0], preflight)}
                        style={secondaryBtnStyle}
                    >
                        <Eye size={15} />
                        Preview Spot Samples
                    </button>
                </div>
            )}

            {/* Recipients Table */}
            {rows.length > 0 && (
                <div style={panelStyle}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'space-between', marginBottom: '0.9rem' }}>
                        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '340px' }}>
                            <Search size={15} color="rgba(255,255,255,0.45)" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search name, email, position..."
                                style={{ ...inputDarkStyle, width: '100%', paddingLeft: '2rem' }}
                            />
                        </div>

                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                            {[
                                { k: 'all', l: `All (${rows.length})` },
                                { k: 'issues', l: `Flagged (${preflight.summary.errors + preflight.summary.warnings})` },
                                { k: 'winners', l: 'Winners / Custom Ranks' },
                            ].map((tab) => (
                                <button
                                    key={tab.k}
                                    type="button"
                                    onClick={() => setFilterMode(tab.k)}
                                    style={{
                                        padding: '0.4rem 0.75rem',
                                        borderRadius: '8px',
                                        border: filterMode === tab.k ? '1px solid #fbbf24' : '1px solid rgba(255,255,255,0.12)',
                                        background: filterMode === tab.k ? 'rgba(251,191,36,0.15)' : 'rgba(255,255,255,0.04)',
                                        color: filterMode === tab.k ? '#fbbf24' : 'rgba(255,255,255,0.75)',
                                        fontSize: '0.82rem',
                                        cursor: 'pointer',
                                    }}
                                >
                                    {tab.l}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div style={{ overflowX: 'auto', maxHeight: '440px', overflowY: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.6)', textAlign: 'left' }}>
                                    <th style={thStyle}>#</th>
                                    <th style={thStyle}>Recipient Name</th>
                                    <th style={thStyle}>Email</th>
                                    <th style={thStyle}>Position</th>
                                    <th style={thStyle}>Preflight Status</th>
                                    <th style={thStyle}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibleRows.map(({ row, idx, check }) => (
                                    <tr key={row._localId} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                                        <td style={tdStyle}>{idx + 1}</td>
                                        <td style={tdStyle}>
                                            <input
                                                type="text"
                                                value={row.recipient_name}
                                                onChange={(e) => handleUpdateRow(row._localId, { recipient_name: e.target.value })}
                                                placeholder="Full Name"
                                                style={{ ...inputDarkStyle, width: '100%', minWidth: '180px' }}
                                            />
                                        </td>
                                        <td style={tdStyle}>
                                            <input
                                                type="email"
                                                value={row.recipient_email}
                                                onChange={(e) => handleUpdateRow(row._localId, { recipient_email: e.target.value })}
                                                placeholder="student@apsit.edu.in"
                                                style={{ ...inputDarkStyle, width: '100%', minWidth: '190px' }}
                                            />
                                        </td>
                                        <td style={tdStyle}>
                                            <select
                                                value={row.position}
                                                onChange={(e) => handleUpdateRow(row._localId, { position: e.target.value })}
                                                style={{ ...inputDarkStyle, minWidth: '140px' }}
                                            >
                                                {positions.map((p) => (
                                                    <option key={p} value={p}>{p}</option>
                                                ))}
                                            </select>
                                        </td>
                                        <td style={tdStyle}>
                                            {check?.errors?.length > 0 ? (
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#fca5a5', fontSize: '0.78rem' }}>
                                                    <AlertCircle size={14} />
                                                    {check.errors[0]}
                                                </span>
                                            ) : check?.warnings?.length > 0 ? (
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#fcd34d', fontSize: '0.78rem' }}>
                                                    <AlertTriangle size={14} />
                                                    {check.warnings[0]}
                                                </span>
                                            ) : (
                                                <span style={{ color: '#86efac', fontSize: '0.78rem' }}>Ready</span>
                                            )}
                                        </td>
                                        <td style={tdStyle}>
                                            <div style={{ display: 'flex', gap: '0.35rem' }}>
                                                <button
                                                    type="button"
                                                    onClick={() => onOpenPreview?.(row, preflight)}
                                                    style={iconBtnStyle}
                                                    title="Preview certificate"
                                                >
                                                    <Eye size={14} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteRow(row._localId)}
                                                    style={{ ...iconBtnStyle, color: '#fca5a5' }}
                                                    title="Remove row"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}

function MapSelect({ label, value, headers, onChange, allowEmpty = false, emptyLabel = '-- None --' }) {
    return (
        <div>
            <label style={{ display: 'block', color: 'rgba(255,255,255,0.65)', fontSize: '0.76rem', marginBottom: '0.25rem' }}>
                {label}
            </label>
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                style={{ ...inputDarkStyle, width: '100%' }}
            >
                {allowEmpty && <option value="">{emptyLabel}</option>}
                {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                ))}
            </select>
        </div>
    );
}

function Badge({ bg, color, text }) {
    return (
        <span style={{
            padding: '0.3rem 0.65rem',
            borderRadius: '999px',
            background: bg,
            color,
            fontSize: '0.78rem',
            fontWeight: 600,
        }}>
            {text}
        </span>
    );
}

const panelStyle = {
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '14px',
    padding: '1.1rem',
};

const inputDarkStyle = {
    background: 'rgba(15, 23, 42, 0.75)',
    border: '1px solid rgba(255, 255, 255, 0.15)',
    borderRadius: '8px',
    color: '#fff',
    padding: '0.45rem 0.65rem',
    fontSize: '0.84rem',
    outline: 'none',
    boxSizing: 'border-box',
};

const radioLabelStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    color: 'rgba(255,255,255,0.85)',
    fontSize: '0.84rem',
    cursor: 'pointer',
};

const goldBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.55rem 1rem',
    borderRadius: '9px',
    background: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
    color: '#0f172a',
    fontWeight: 700,
    fontSize: '0.86rem',
    cursor: 'pointer',
    border: 'none',
};

const secondaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    padding: '0.5rem 0.85rem',
    borderRadius: '9px',
    background: 'rgba(255,255,255,0.08)',
    border: '1px solid rgba(255,255,255,0.16)',
    color: '#fff',
    fontSize: '0.84rem',
    fontWeight: 600,
    cursor: 'pointer',
};

const thStyle = { padding: '0.6rem 0.5rem', fontWeight: 600, whiteSpace: 'nowrap' };
const tdStyle = { padding: '0.5rem', verticalAlign: 'middle' };

const iconBtnStyle = {
    padding: '0.4rem',
    borderRadius: '7px',
    border: '1px solid rgba(255,255,255,0.14)',
    background: 'rgba(255,255,255,0.06)',
    color: '#fff',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
};
