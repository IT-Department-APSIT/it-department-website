'use client';

import { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { X, Upload, ArrowRight, CheckCircle2 } from 'lucide-react';
import { normalizeWhitespace } from '@/lib/certificates/validation';
import {
    ADMIN_TOKENS,
    adminIconBtnStyle,
    adminInputStyle,
    adminPrimaryBtnStyle,
    adminSecondaryBtnStyle,
} from '@/components/admin/adminTheme';

function guessCol(headers, patterns) {
    for (const pat of patterns) {
        const match = headers.find((h) => pat.test(h.toLowerCase()));
        if (match) return match;
    }
    return '';
}

export default function BulkDiffReissueModal({
    open,
    onClose,
    certificates,
    defaultPosition,
    onApplyUpdates,
}) {
    const [headers, setHeaders] = useState([]);
    const [rawRows, setRawRows] = useState([]);
    const [nameMode, setNameMode] = useState('single');
    const [mapCfg, setMapCfg] = useState({
        certCodeCol: '',
        fullNameCol: '',
        firstCol: '',
        middleCol: '',
        lastCol: '',
        emailCol: '',
        positionCol: '',
    });
    const [applying, setApplying] = useState(false);

    const handleUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = '';

        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(sheet, { defval: '' });
        if (!json.length) return;

        const cols = Object.keys(json[0]);
        setHeaders(cols);
        setRawRows(json);

        const certCodeCol = guessCol(cols, [/cert_?code/, /certificate\s*id/]);
        const fullNameCol = guessCol(cols, [/recipient_?name/, /^full\s*name/, /^name$/]);
        const firstCol = guessCol(cols, [/first\s*name/]);
        const middleCol = guessCol(cols, [/middle\s*name/]);
        const lastCol = guessCol(cols, [/last\s*name/, /surname/]);
        const emailCol = guessCol(cols, [/recipient_?email/, /e-?mail/]);
        const positionCol = guessCol(cols, [/position/, /award/, /rank/]);

        setNameMode(!fullNameCol && firstCol ? 'split' : 'single');
        setMapCfg({ certCodeCol, fullNameCol, firstCol, middleCol, lastCol, emailCol, positionCol });
    };

    const diff = useMemo(() => {
        if (!rawRows.length) return { modified: [], unchangedCount: 0, unmatchedRows: [] };

        const byCode = new Map(certificates.map((c) => [c.cert_code.toLowerCase(), c]));
        const byEmail = new Map();
        certificates.forEach((c) => {
            if (c.recipient_email) byEmail.set(c.recipient_email.toLowerCase(), c);
        });

        const modified = [];
        const unmatchedRows = [];
        let unchangedCount = 0;

        rawRows.forEach((raw, idx) => {
            const code = mapCfg.certCodeCol ? normalizeWhitespace(raw[mapCfg.certCodeCol]).toLowerCase() : '';
            const email = mapCfg.emailCol ? normalizeWhitespace(raw[mapCfg.emailCol]).toLowerCase() : '';

            const nextName =
                nameMode === 'split'
                    ? [raw[mapCfg.firstCol], raw[mapCfg.middleCol], raw[mapCfg.lastCol]]
                          .map((p) => normalizeWhitespace(p))
                          .filter(Boolean)
                          .join(' ')
                    : normalizeWhitespace(raw[mapCfg.fullNameCol]);

            const nextPosition = mapCfg.positionCol
                ? normalizeWhitespace(raw[mapCfg.positionCol]) || defaultPosition
                : null;

            const existing =
                (code && byCode.get(code)) ||
                (email && byEmail.get(email)) ||
                (!mapCfg.certCodeCol && !mapCfg.emailCol ? certificates[idx] : null);

            if (!existing) {
                unmatchedRows.push({
                    recipient_name: nextName,
                    recipient_email: email,
                    position: nextPosition || defaultPosition || 'Participation',
                });
                return;
            }

            const finalName = nextName || existing.recipient_name;
            const finalEmail = email || existing.recipient_email || '';
            const finalPos = nextPosition || existing.position;

            const changed =
                finalName !== existing.recipient_name ||
                finalEmail !== (existing.recipient_email || '') ||
                finalPos !== existing.position;

            if (changed) {
                modified.push({
                    id: existing.id,
                    cert_code: existing.cert_code,
                    before: {
                        recipient_name: existing.recipient_name,
                        recipient_email: existing.recipient_email || '',
                        position: existing.position,
                    },
                    after: {
                        recipient_name: finalName,
                        recipient_email: finalEmail,
                        position: finalPos,
                    },
                });
            } else {
                unchangedCount += 1;
            }
        });

        return { modified, unchangedCount, unmatchedRows };
    }, [rawRows, certificates, mapCfg, nameMode, defaultPosition]);

    const handleApply = async () => {
        if (diff.modified.length === 0) return;
        setApplying(true);
        try {
            await onApplyUpdates(
                diff.modified.map((m) => ({
                    id: m.id,
                    recipient_name: m.after.recipient_name,
                    recipient_email: m.after.recipient_email,
                    position: m.after.position,
                    needs_reissue: true,
                }))
            );
            onClose();
        } finally {
            setApplying(false);
        }
    };

    if (!open) return null;

    return (
        <div
            onClick={onClose}
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.72)',
                zIndex: 1000,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1.25rem',
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    width: '100%',
                    maxWidth: '820px',
                    maxHeight: '90vh',
                    overflowY: 'auto',
                    background: ADMIN_TOKENS.surface,
                    border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                    borderRadius: ADMIN_TOKENS.radiusCard,
                    padding: '1.5rem',
                    color: ADMIN_TOKENS.text,
                }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>
                        Bulk Correction &amp; Partial Reissue
                    </h2>
                    <button type="button" onClick={onClose} style={closeBtnStyle}>
                        <X size={18} />
                    </button>
                </div>

                <p style={{ color: ADMIN_TOKENS.textMuted, fontSize: '0.88rem', lineHeight: 1.5, marginBottom: '1rem' }}>
                    Upload a corrected spreadsheet (either your exported Batch CSV with <code>cert_code</code>, or your fixed Google Form sheet matched by Email). Only changed rows will be updated and flagged for partial reissue.
                </p>

                <label style={goldBtnStyle}>
                    <Upload size={16} />
                    Upload Corrected CSV / Excel
                    <input type="file" accept=".csv,.xlsx,.xls" onChange={handleUpload} style={{ display: 'none' }} />
                </label>

                {headers.length > 0 && (
                    <div style={{
                        marginTop: '1rem',
                        padding: '0.9rem',
                        background: ADMIN_TOKENS.surfaceAlt,
                        border: `1px solid ${ADMIN_TOKENS.border}`,
                        borderRadius: ADMIN_TOKENS.radiusControl,
                    }}>
                        <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.7rem', fontSize: '0.84rem' }}>
                            <label><input type="radio" checked={nameMode === 'single'} onChange={() => setNameMode('single')} /> Single Name Col</label>
                            <label><input type="radio" checked={nameMode === 'split'} onChange={() => setNameMode('split')} /> First + Middle + Last</label>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem' }}>
                            <SelectBox label="Cert Code (optional)" value={mapCfg.certCodeCol} options={headers} onChange={(v) => setMapCfg((p) => ({ ...p, certCodeCol: v }))} />
                            <SelectBox label="Email (for matching)" value={mapCfg.emailCol} options={headers} onChange={(v) => setMapCfg((p) => ({ ...p, emailCol: v }))} />
                            {nameMode === 'single' ? (
                                <SelectBox label="Full Name" value={mapCfg.fullNameCol} options={headers} onChange={(v) => setMapCfg((p) => ({ ...p, fullNameCol: v }))} />
                            ) : (
                                <>
                                    <SelectBox label="First Name" value={mapCfg.firstCol} options={headers} onChange={(v) => setMapCfg((p) => ({ ...p, firstCol: v }))} />
                                    <SelectBox label="Middle Name" value={mapCfg.middleCol} options={headers} onChange={(v) => setMapCfg((p) => ({ ...p, middleCol: v }))} />
                                    <SelectBox label="Last Name" value={mapCfg.lastCol} options={headers} onChange={(v) => setMapCfg((p) => ({ ...p, lastCol: v }))} />
                                </>
                            )}
                            <SelectBox label="Position (optional)" value={mapCfg.positionCol} options={headers} onChange={(v) => setMapCfg((p) => ({ ...p, positionCol: v }))} />
                        </div>
                    </div>
                )}

                {rawRows.length > 0 && (
                    <div style={{ marginTop: '1rem' }}>
                        <div style={{ display: 'flex', gap: '0.9rem', flexWrap: 'wrap', marginBottom: '0.75rem', fontSize: '0.84rem', fontVariantNumeric: 'tabular-nums' }}>
                            <span style={{ color: ADMIN_TOKENS.warning, fontWeight: 600 }}>
                                {diff.modified.length} modified (will reissue)
                            </span>
                            <span style={{ color: ADMIN_TOKENS.textMuted }}>
                                · {diff.unchangedCount} unchanged
                            </span>
                            {diff.unmatchedRows.length > 0 && (
                                <span style={{ color: ADMIN_TOKENS.textDim }}>
                                    · {diff.unmatchedRows.length} unmatched
                                </span>
                            )}
                        </div>

                        {diff.modified.length > 0 ? (
                            <div style={{
                                maxHeight: '260px',
                                overflowY: 'auto',
                                border: `1px solid ${ADMIN_TOKENS.border}`,
                                borderRadius: ADMIN_TOKENS.radiusControl,
                                background: ADMIN_TOKENS.surfaceInput,
                                padding: '0.5rem',
                            }}>
                                {diff.modified.map((m) => (
                                    <div key={m.id} style={{
                                        display: 'flex',
                                        flexWrap: 'wrap',
                                        alignItems: 'center',
                                        gap: '0.6rem',
                                        padding: '0.45rem 0.5rem',
                                        borderBottom: `1px solid ${ADMIN_TOKENS.border}`,
                                        fontSize: '0.83rem',
                                    }}>
                                        <code style={{ color: ADMIN_TOKENS.info }}>{m.cert_code}</code>
                                        <span style={{ color: ADMIN_TOKENS.danger, textDecoration: 'line-through' }}>
                                            {m.before.recipient_name} ({m.before.position})
                                        </span>
                                        <ArrowRight size={14} color={ADMIN_TOKENS.accent} />
                                        <span style={{ color: ADMIN_TOKENS.success, fontWeight: 600 }}>
                                            {m.after.recipient_name} ({m.after.position})
                                        </span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div style={{ padding: '1rem', color: ADMIN_TOKENS.textMuted, fontSize: '0.88rem' }}>
                                No differences detected against existing certificates.
                            </div>
                        )}
                    </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                    <button type="button" onClick={onClose} style={secondaryBtnStyle}>Cancel</button>
                    <button
                        type="button"
                        onClick={handleApply}
                        disabled={applying || diff.modified.length === 0}
                        style={{
                            ...goldBtnStyle,
                            opacity: applying || diff.modified.length === 0 ? 0.55 : 1,
                            cursor: applying || diff.modified.length === 0 ? 'not-allowed' : 'pointer',
                        }}
                    >
                        <CheckCircle2 size={16} />
                        {applying ? 'Applying...' : `Apply ${diff.modified.length} Corrections & Flag Reissue`}
                    </button>
                </div>
            </div>
        </div>
    );
}

function SelectBox({ label, value, options, onChange }) {
    return (
        <div>
            <label style={{ display: 'block', fontSize: '0.76rem', color: ADMIN_TOKENS.textMuted, marginBottom: '0.2rem' }}>{label}</label>
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                style={{ ...adminInputStyle, padding: '0.4rem', fontSize: '0.82rem' }}
            >
                <option value="">-- None --</option>
                {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
        </div>
    );
}

const closeBtnStyle = adminIconBtnStyle;
const goldBtnStyle = adminPrimaryBtnStyle;
const secondaryBtnStyle = adminSecondaryBtnStyle;
