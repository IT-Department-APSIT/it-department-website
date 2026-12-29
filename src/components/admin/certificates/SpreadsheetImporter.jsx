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
import {
    guessImportConfig,
    transformSheetRows,
    linkTeamLeaders,
} from '@/lib/certificates/spreadsheetParser';
import {
    ADMIN_TOKENS,
    adminCardStyle,
    adminIconBtnStyle,
    adminInputStyle,
    adminPrimaryBtnStyle,
    adminSecondaryBtnStyle,
} from '@/components/admin/adminTheme';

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
    const [importConfig, setImportConfig] = useState({
        importMode: 'standard',
        nameMode: 'single',
        fullNameCol: '',
        firstNameCol: '',
        middleNameCol: '',
        lastNameCol: '',
        emailCol: '',
        moodleIdCol: '',
        positionCol: '',
        teamCol: '',
        roleCol: '',
        timestampCol: '',
        wideSlots: [],
        packedCols: [],
    });

    const [searchQuery, setSearchQuery] = useState('');
    const [filterMode, setFilterMode] = useState('all'); // 'all' | 'issues' | 'winners'
    const [showQuickAssign, setShowQuickAssign] = useState(false);
    const [quickAssignPosition, setQuickAssignPosition] = useState('Winner');
    const [quickAssignInput, setQuickAssignInput] = useState('');

    const applySheetTransform = (sourceRows, nextCfg) => {
        const result = transformSheetRows({
            rawRows: sourceRows,
            config: nextCfg,
            defaultPosition,
            positions,
        });
        for (const pos of result.discoveredPositions) {
            onAddPosition?.(pos);
        }
        onChangeRows(result.rows);
        return result;
    };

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

            const detected = guessImportConfig(headers, jsonRows);
            setImportConfig(detected);
            const result = applySheetTransform(jsonRows, detected);

            const routedCount = result.rows.filter((r) => r.extra_data?.route_via_leader).length;
            const modeNote =
                detected.importMode === 'wide_team'
                    ? `Detected wide team columns: expanded ${jsonRows.length} team(s) into ${result.rows.length} recipient(s)`
                    : detected.importMode === 'packed_team'
                    ? `Detected packed team cells: expanded ${jsonRows.length} team(s) into ${result.rows.length} recipient(s)`
                    : `Loaded ${result.rows.length} rows from "${file.name}"`;

            const extraNotes = [
                result.skippedDuplicates > 0 ? `${result.skippedDuplicates} self-duplicate slot(s) skipped` : '',
                routedCount > 0 ? `${routedCount} teammate(s) missing email will route via Team Leader` : '',
            ]
                .filter(Boolean)
                .join(' · ');

            onMessage?.({
                type: 'success',
                text: extraNotes ? `${modeNote}. (${extraNotes})` : `${modeNote}. Verify column mapping below if needed.`,
            });
        } catch (err) {
            onMessage?.({ type: 'error', text: 'Failed to read spreadsheet: ' + err.message });
        }
    };

    const handleConfigChange = (patch) => {
        const next = { ...importConfig, ...patch };
        setImportConfig(next);
        if (rawSheetRows.length > 0) {
            applySheetTransform(rawSheetRows, next);
        }
    };

    const handleWideSlotChange = (idx, patch) => {
        const nextSlots = (importConfig.wideSlots || []).map((slot, i) =>
            i === idx ? { ...slot, ...patch } : slot
        );
        handleConfigChange({ wideSlots: nextSlots });
    };

    const togglePackedCol = (col) => {
        const current = importConfig.packedCols || [];
        const nextCols = current.includes(col)
            ? current.filter((c) => c !== col)
            : [...current, col];
        handleConfigChange({ packedCols: nextCols });
    };

    const handleCleanAllNames = () => {
        onChangeRows(
            linkTeamLeaders(
                rows.map((r) => ({
                    ...r,
                    recipient_name: toSmartTitleCase(r.recipient_name),
                    recipient_email: normalizeWhitespace(r.recipient_email).toLowerCase(),
                }))
            )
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
        onChangeRows(linkTeamLeaders(deduped));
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
        const next = rows.map((r) => (r._localId === localId ? { ...r, ...patch } : r));
        onChangeRows(linkTeamLeaders(next));
    };

    const handleDeleteRow = (localId) => {
        onChangeRows(linkTeamLeaders(rows.filter((r) => r._localId !== localId)));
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
            const teamLower = normalizeWhitespace(r.extra_data?.team_name).toLowerCase();
            const isMatch = tokens.some(
                (t) =>
                    emailLower === t ||
                    nameLower === t ||
                    nameLower.includes(t) ||
                    (teamLower && teamLower === t)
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
                    : 'No matching student names, emails, or team names found.',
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

    const hasTeamData = useMemo(
        () => rows.some((r) => Boolean(r.extra_data?.team_name)),
        [rows]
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
                    row.position.toLowerCase().includes(q) ||
                    (row.extra_data?.team_name || '').toLowerCase().includes(q)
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
                                <Sparkles size={15} color={ADMIN_TOKENS.accent} />
                                1-Click Clean Names
                            </button>
                            <button type="button" onClick={handleDeduplicateByEmail} style={secondaryBtnStyle}>
                                <Users size={15} />
                                Remove Duplicate Emails
                            </button>
                        </div>
                    )}
                </div>

                {/* Column & Sheet Mode Mapper */}
                {sheetHeaders.length > 0 && (
                    <div style={{
                        marginTop: '1rem',
                        paddingTop: '1rem',
                        borderTop: `1px solid ${ADMIN_TOKENS.border}`,
                    }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'center', marginBottom: '0.85rem' }}>
                            <span style={{ color: ADMIN_TOKENS.accent, fontSize: '0.85rem', fontWeight: 700 }}>
                                Sheet Format:
                            </span>
                            {[
                                { k: 'standard', label: 'Standard (1 person / row)' },
                                { k: 'wide_team', label: 'Wide Team Columns (Leader + Members)' },
                                { k: 'packed_team', label: 'Packed Team Cells (| ID | Email)' },
                            ].map((m) => (
                                <label key={m.k} style={radioLabelStyle}>
                                    <input
                                        type="radio"
                                        checked={importConfig.importMode === m.k}
                                        onChange={() => handleConfigChange({ importMode: m.k })}
                                    />
                                    {m.label}
                                </label>
                            ))}
                        </div>

                        {importConfig.importMode === 'standard' && (
                            <>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', marginBottom: '0.75rem' }}>
                                    <label style={radioLabelStyle}>
                                        <input
                                            type="radio"
                                            checked={importConfig.nameMode === 'single'}
                                            onChange={() => handleConfigChange({ nameMode: 'single' })}
                                        />
                                        Single Name Column
                                    </label>
                                    <label style={radioLabelStyle}>
                                        <input
                                            type="radio"
                                            checked={importConfig.nameMode === 'split'}
                                            onChange={() => handleConfigChange({ nameMode: 'split' })}
                                        />
                                        Join First + Middle + Last
                                    </label>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.75rem' }}>
                                    {importConfig.nameMode === 'single' ? (
                                        <MapSelect
                                            label="Full Name Column *"
                                            value={importConfig.fullNameCol}
                                            headers={sheetHeaders}
                                            onChange={(v) => handleConfigChange({ fullNameCol: v })}
                                        />
                                    ) : (
                                        <>
                                            <MapSelect
                                                label="First Name *"
                                                value={importConfig.firstNameCol}
                                                headers={sheetHeaders}
                                                onChange={(v) => handleConfigChange({ firstNameCol: v })}
                                            />
                                            <MapSelect
                                                label="Middle Name (optional)"
                                                value={importConfig.middleNameCol}
                                                headers={sheetHeaders}
                                                allowEmpty
                                                onChange={(v) => handleConfigChange({ middleNameCol: v })}
                                            />
                                            <MapSelect
                                                label="Last Name"
                                                value={importConfig.lastNameCol}
                                                headers={sheetHeaders}
                                                allowEmpty
                                                onChange={(v) => handleConfigChange({ lastNameCol: v })}
                                            />
                                        </>
                                    )}

                                    <MapSelect
                                        label="Email Column"
                                        value={importConfig.emailCol}
                                        headers={sheetHeaders}
                                        allowEmpty
                                        onChange={(v) => handleConfigChange({ emailCol: v })}
                                    />
                                    <MapSelect
                                        label="Team Name (optional)"
                                        value={importConfig.teamCol}
                                        headers={sheetHeaders}
                                        allowEmpty
                                        onChange={(v) => handleConfigChange({ teamCol: v })}
                                    />
                                    <MapSelect
                                        label="Role (Leader / Member)"
                                        value={importConfig.roleCol}
                                        headers={sheetHeaders}
                                        allowEmpty
                                        onChange={(v) => handleConfigChange({ roleCol: v })}
                                    />
                                    <MapSelect
                                        label="Position Column (if any)"
                                        value={importConfig.positionCol}
                                        headers={sheetHeaders}
                                        allowEmpty
                                        emptyLabel={`Default (${defaultPosition || 'Participation'})`}
                                        onChange={(v) => handleConfigChange({ positionCol: v })}
                                    />
                                </div>
                            </>
                        )}

                        {importConfig.importMode === 'wide_team' && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '0.75rem' }}>
                                    <MapSelect
                                        label="Team Name Column"
                                        value={importConfig.teamCol}
                                        headers={sheetHeaders}
                                        allowEmpty
                                        onChange={(v) => handleConfigChange({ teamCol: v })}
                                    />
                                    <MapSelect
                                        label="Position Column (if any)"
                                        value={importConfig.positionCol}
                                        headers={sheetHeaders}
                                        allowEmpty
                                        emptyLabel={`Default (${defaultPosition || 'Participation'})`}
                                        onChange={(v) => handleConfigChange({ positionCol: v })}
                                    />
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                                    {(importConfig.wideSlots || []).map((slot, idx) => (
                                        <div
                                            key={slot.key}
                                            style={{
                                                padding: '0.65rem',
                                                borderRadius: ADMIN_TOKENS.radiusControl,
                                                background: ADMIN_TOKENS.surfaceAlt,
                                                border: `1px solid ${ADMIN_TOKENS.border}`,
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '0.45rem',
                                            }}
                                        >
                                            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: ADMIN_TOKENS.accent }}>
                                                {slot.role} Slot
                                            </div>
                                            <MapSelect
                                                label="Name Column"
                                                value={slot.nameCol}
                                                headers={sheetHeaders}
                                                allowEmpty
                                                onChange={(v) => handleWideSlotChange(idx, { nameCol: v })}
                                            />
                                            <MapSelect
                                                label="Email Column (optional)"
                                                value={slot.emailCol}
                                                headers={sheetHeaders}
                                                allowEmpty
                                                emptyLabel="-- Missing (uses Leader email) --"
                                                onChange={(v) => handleWideSlotChange(idx, { emailCol: v })}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {importConfig.importMode === 'packed_team' && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '0.75rem' }}>
                                    <MapSelect
                                        label="Team Name Column"
                                        value={importConfig.teamCol}
                                        headers={sheetHeaders}
                                        allowEmpty
                                        onChange={(v) => handleConfigChange({ teamCol: v })}
                                    />
                                    <MapSelect
                                        label="Position Column (if any)"
                                        value={importConfig.positionCol}
                                        headers={sheetHeaders}
                                        allowEmpty
                                        emptyLabel={`Default (${defaultPosition || 'Participation'})`}
                                        onChange={(v) => handleConfigChange({ positionCol: v })}
                                    />
                                </div>
                                <div>
                                    <div style={{ fontSize: '0.78rem', color: ADMIN_TOKENS.textMuted, fontWeight: 600, marginBottom: '0.4rem' }}>
                                        Columns containing packed member info (<code>Name | ID: ... | Email: ...</code>):
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                                        {sheetHeaders.map((h) => {
                                            const selected = (importConfig.packedCols || []).includes(h);
                                            return (
                                                <button
                                                    key={h}
                                                    type="button"
                                                    onClick={() => togglePackedCol(h)}
                                                    style={{
                                                        padding: '0.3rem 0.65rem',
                                                        borderRadius: ADMIN_TOKENS.radiusControl,
                                                        border: selected ? `1px solid ${ADMIN_TOKENS.accent}` : `1px solid ${ADMIN_TOKENS.borderStrong}`,
                                                        background: selected ? ADMIN_TOKENS.accent : ADMIN_TOKENS.surfaceAlt,
                                                        color: selected ? ADMIN_TOKENS.accentText : ADMIN_TOKENS.textMuted,
                                                        fontSize: '0.78rem',
                                                        fontWeight: 600,
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    {selected ? '✓ ' : ''}{h}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Quick Assign Panel */}
                {showQuickAssign && (
                    <div style={{
                        marginTop: '1rem',
                        padding: '1rem',
                        borderRadius: ADMIN_TOKENS.radiusCard,
                        background: ADMIN_TOKENS.surfaceAlt,
                        border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                    }}>
                        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.6rem' }}>
                            <strong style={{ color: ADMIN_TOKENS.accent, fontSize: '0.9rem' }}>Bulk-mark students or teams as:</strong>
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
                            placeholder="Paste student names, emails, or exact Team Names (one per line or comma-separated)..."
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
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', fontSize: '0.84rem', fontVariantNumeric: 'tabular-nums' }}>
                        <span style={{ color: ADMIN_TOKENS.text, fontWeight: 600 }}>
                            {preflight.summary.total} Recipients
                        </span>
                        {preflight.summary.errors > 0 && (
                            <Badge color={ADMIN_TOKENS.danger} text={`${preflight.summary.errors} Blocking Errors`} />
                        )}
                        {preflight.summary.routedToLeader > 0 && (
                            <Badge color={ADMIN_TOKENS.info} text={`${preflight.summary.routedToLeader} Routed via Leader Email`} />
                        )}
                        {preflight.summary.messyNames > 0 && (
                            <Badge color={ADMIN_TOKENS.warning} text={`${preflight.summary.messyNames} Messy Names`} />
                        )}
                        {preflight.summary.longNames > 0 && (
                            <Badge color={ADMIN_TOKENS.warning} text={`${preflight.summary.longNames} Long Names`} />
                        )}
                        {preflight.summary.duplicateEmails > 0 && (
                            <Badge color={ADMIN_TOKENS.warning} text={`${preflight.summary.duplicateEmails} Duplicate Emails`} />
                        )}
                        {preflight.summary.duplicateNames > 0 && (
                            <Badge color={ADMIN_TOKENS.warning} text={`${preflight.summary.duplicateNames} Duplicate Names`} />
                        )}
                        {preflight.canIssue && preflight.summary.warnings === 0 && (
                            <span style={{ color: ADMIN_TOKENS.success, fontWeight: 600 }}>· All checks passed</span>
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
                            <Search size={15} color={ADMIN_TOKENS.textDim} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder={hasTeamData ? 'Search name, team, email, position...' : 'Search name, email, position...'}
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
                                        borderRadius: ADMIN_TOKENS.radiusControl,
                                        border: filterMode === tab.k ? `1px solid ${ADMIN_TOKENS.accent}` : `1px solid ${ADMIN_TOKENS.borderStrong}`,
                                        background: filterMode === tab.k ? ADMIN_TOKENS.accent : ADMIN_TOKENS.surfaceAlt,
                                        color: filterMode === tab.k ? ADMIN_TOKENS.accentText : ADMIN_TOKENS.textMuted,
                                        fontSize: '0.82rem',
                                        fontWeight: filterMode === tab.k ? 600 : 500,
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
                                <tr style={{ borderBottom: `1px solid ${ADMIN_TOKENS.borderStrong}`, color: ADMIN_TOKENS.textMuted, textAlign: 'left' }}>
                                    <th style={thStyle}>#</th>
                                    <th style={thStyle}>Recipient Name</th>
                                    {hasTeamData && <th style={thStyle}>Team / Role</th>}
                                    <th style={thStyle}>Email</th>
                                    <th style={thStyle}>Position</th>
                                    <th style={thStyle}>Preflight Status</th>
                                    <th style={thStyle}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibleRows.map(({ row, idx, check }) => (
                                    <tr key={row._localId} style={{ borderBottom: `1px solid ${ADMIN_TOKENS.border}` }}>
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
                                        {hasTeamData && (
                                            <td style={tdStyle}>
                                                {row.extra_data?.team_name ? (
                                                    <div>
                                                        <div style={{ fontWeight: 600, fontSize: '0.82rem', color: ADMIN_TOKENS.text }}>
                                                            {row.extra_data.team_name}
                                                        </div>
                                                        {row.extra_data.role && (
                                                            <div style={{ fontSize: '0.73rem', color: ADMIN_TOKENS.textDim }}>
                                                                {row.extra_data.role}
                                                            </div>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span style={{ color: ADMIN_TOKENS.textDim }}>—</span>
                                                )}
                                            </td>
                                        )}
                                        <td style={tdStyle}>
                                            <input
                                                type="email"
                                                value={row.recipient_email}
                                                onChange={(e) => handleUpdateRow(row._localId, { recipient_email: e.target.value })}
                                                placeholder={row.extra_data?.leader_email ? `Via Leader: ${row.extra_data.leader_email}` : 'student@apsit.edu.in'}
                                                style={{ ...inputDarkStyle, width: '100%', minWidth: '190px' }}
                                            />
                                            {!row.recipient_email && row.extra_data?.leader_email && (
                                                <div style={{ fontSize: '0.72rem', color: ADMIN_TOKENS.info, marginTop: '0.2rem' }}>
                                                    Via Leader: {row.extra_data.leader_email}
                                                </div>
                                            )}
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
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: ADMIN_TOKENS.danger, fontSize: '0.78rem' }}>
                                                    <AlertCircle size={14} />
                                                    {check.errors[0]}
                                                </span>
                                            ) : check?.warnings?.length > 0 ? (
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: ADMIN_TOKENS.warning, fontSize: '0.78rem' }}>
                                                    <AlertTriangle size={14} />
                                                    {check.warnings[0]}
                                                </span>
                                            ) : (
                                                <span style={{ color: ADMIN_TOKENS.success, fontSize: '0.78rem' }}>Ready</span>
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
                                                    style={{ ...iconBtnStyle, color: ADMIN_TOKENS.danger }}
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
            <label style={{ display: 'block', color: ADMIN_TOKENS.textMuted, fontSize: '0.76rem', marginBottom: '0.25rem' }}>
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

function Badge({ color, text }) {
    return (
        <span style={{
            padding: '0.22rem 0.55rem',
            borderRadius: ADMIN_TOKENS.radiusControl,
            background: ADMIN_TOKENS.surfaceAlt,
            border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
            color,
            fontSize: '0.78rem',
            fontWeight: 600,
        }}>
            {text}
        </span>
    );
}

const panelStyle = {
    ...adminCardStyle,
    padding: '1.1rem',
};

const inputDarkStyle = {
    ...adminInputStyle,
    width: 'auto',
    padding: '0.45rem 0.65rem',
    fontSize: '0.84rem',
};

const radioLabelStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    color: ADMIN_TOKENS.text,
    fontSize: '0.84rem',
    cursor: 'pointer',
};

const goldBtnStyle = adminPrimaryBtnStyle;

const secondaryBtnStyle = adminSecondaryBtnStyle;

const thStyle = { padding: '0.6rem 0.5rem', fontWeight: 600, whiteSpace: 'nowrap' };
const tdStyle = { padding: '0.5rem', verticalAlign: 'middle' };

const iconBtnStyle = {
    ...adminIconBtnStyle,
    width: '30px',
    height: '30px',
};
