'use client';

import { useState, useEffect, useMemo, useCallback, use } from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import {
    ArrowLeft,
    Download,
    Mail,
    RefreshCw,
    Edit2,
    Save,
    X,
    Eye,
    Ban,
    RotateCcw,
    FileSpreadsheet,
    Sliders,
    Plus,
    ExternalLink,
    Search,
    CheckCircle2,
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import TemplateDesigner from '@/components/admin/certificates/TemplateDesigner';
import CertificatePreviewModal from '@/components/admin/certificates/CertificatePreviewModal';
import EmailDispatcherModal from '@/components/admin/certificates/EmailDispatcherModal';
import BulkDiffReissueModal from '@/components/admin/certificates/BulkDiffReissueModal';
import {
    generateCertificatesZip,
    triggerBlobDownload,
} from '@/lib/certificates/renderer';
import { getPublicSiteUrl } from '@/lib/certificates/constants';
import { sanitizeFilename } from '@/lib/certificates/validation';
import {
    ADMIN_TOKENS,
    adminBackBtnStyle,
    adminCardStyle,
    adminIconBtnStyle,
    adminInputStyle,
    adminPrimaryBtnStyle,
    adminSecondaryBtnStyle,
    adminStatusBannerStyle,
} from '@/components/admin/adminTheme';

function BatchDetailContent({ batchId }) {
    const [batch, setBatch] = useState(null);
    const [templates, setTemplates] = useState([]);
    const [certificates, setCertificates] = useState([]);
    const [gmailConfig, setGmailConfig] = useState(null);
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState(null);

    const [filterTab, setFilterTab] = useState('all'); // 'all' | 'reissue' | 'pending' | 'failed' | 'revoked'
    const [search, setSearch] = useState('');
    const [selectedIds, setSelectedIds] = useState([]);

    // Inline row edit
    const [editingRowId, setEditingRowId] = useState(null);
    const [editDraft, setEditDraft] = useState({ recipient_name: '', recipient_email: '', position: '' });

    // Add latecomer form
    const [showAddRow, setShowAddRow] = useState(false);
    const [newRow, setNewRow] = useState({ recipient_name: '', recipient_email: '', position: 'Participation' });

    // Design Editor drawer
    const [showDesignEditor, setShowDesignEditor] = useState(false);
    const [draftTemplatesByPos, setDraftTemplatesByPos] = useState({});
    const [positions, setPositions] = useState([]);
    const [savingDesigns, setSavingDesigns] = useState(false);

    // ZIP Export
    const [zipFormat, setZipFormat] = useState('pdf');
    const [zipScope, setZipScope] = useState('active'); // 'active' | 'reissue' | 'selected'
    const [zipProgress, setZipProgress] = useState(null);

    // Modals
    const [previewCert, setPreviewCert] = useState(null);
    const [emailModalOpen, setEmailModalOpen] = useState(false);
    const [diffModalOpen, setDiffModalOpen] = useState(false);

    const loadBatch = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch(`/api/admin/certificates/batches/${batchId}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to load batch');

            setBatch(data.batch);
            setTemplates(data.templates || []);
            setCertificates(data.certificates || []);
            setGmailConfig(data.gmail || null);

            const posSet = new Set([
                ...(data.templates || []).map((t) => t.position_name),
                ...(data.certificates || []).map((c) => c.position),
            ]);
            setPositions([...posSet]);

            const tMap = {};
            (data.templates || []).forEach((t) => {
                tMap[t.position_name] = t;
            });
            setDraftTemplatesByPos(tMap);

            if (data.batch?.output_format === 'png') setZipFormat('png');
            else if (data.batch?.output_format === 'pdf') setZipFormat('pdf');
            else setZipFormat('both');

            setNewRow((prev) => ({
                ...prev,
                position: data.batch?.default_position || 'Participation',
            }));
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setLoading(false);
        }
    }, [batchId]);

    useEffect(() => {
        loadBatch();
    }, [loadBatch]);

    const templatesByPosition = useMemo(() => {
        const map = {};
        templates.forEach((t) => {
            map[t.position_name] = t;
        });
        return map;
    }, [templates]);

    const stats = useMemo(() => {
        return {
            total: certificates.length,
            active: certificates.filter((c) => c.status === 'active').length,
            reissue: certificates.filter((c) => c.needs_reissue).length,
            pending: certificates.filter((c) => c.status === 'active' && c.email_status === 'pending').length,
            failed: certificates.filter((c) => c.email_status === 'failed').length,
            sent: certificates.filter((c) => c.email_status === 'sent').length,
            revoked: certificates.filter((c) => c.status === 'revoked').length,
        };
    }, [certificates]);

    const filteredCerts = useMemo(() => {
        const q = search.trim().toLowerCase();
        return certificates.filter((c) => {
            if (filterTab === 'reissue' && !c.needs_reissue) return false;
            if (filterTab === 'pending' && c.email_status !== 'pending') return false;
            if (filterTab === 'failed' && c.email_status !== 'failed') return false;
            if (filterTab === 'revoked' && c.status !== 'revoked') return false;
            if (!q) return true;
            return (
                c.recipient_name.toLowerCase().includes(q) ||
                (c.recipient_email || '').toLowerCase().includes(q) ||
                (c.extra_data?.team_name || '').toLowerCase().includes(q) ||
                (c.extra_data?.leader_email || '').toLowerCase().includes(q) ||
                c.cert_code.toLowerCase().includes(q) ||
                c.position.toLowerCase().includes(q)
            );
        });
    }, [certificates, filterTab, search]);

    const toggleSelectAllFiltered = () => {
        const filteredIds = filteredCerts.map((c) => c.id);
        const allSelected = filteredIds.length > 0 && filteredIds.every((id) => selectedIds.includes(id));
        if (allSelected) {
            setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
        } else {
            setSelectedIds((prev) => [...new Set([...prev, ...filteredIds])]);
        }
    };

    const toggleRow = (id) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const handleDownloadZip = async () => {
        let targets = certificates.filter((c) => c.status === 'active');
        if (zipScope === 'reissue') {
            targets = targets.filter((c) => c.needs_reissue);
        } else if (zipScope === 'selected') {
            const set = new Set(selectedIds);
            targets = targets.filter((c) => set.has(c.id));
        }

        if (targets.length === 0) {
            setMessage({ type: 'error', text: 'No matching active certificates to download.' });
            return;
        }

        setZipProgress({ done: 0, total: targets.length });
        setMessage(null);
        try {
            const zipBlob = await generateCertificatesZip({
                certificates: targets,
                templatesByPosition,
                batch,
                format: zipFormat,
                groupByPosition: true,
                siteUrl: getPublicSiteUrl(),
                onProgress: (done, total) => setZipProgress({ done, total }),
            });

            const suffix = zipScope === 'reissue' ? '_reissued' : zipScope === 'selected' ? '_selected' : '';
            triggerBlobDownload(zipBlob, `${sanitizeFilename(batch.event_title)}${suffix}_certificates.zip`);

            if (zipScope === 'reissue') {
                await fetch(`/api/admin/certificates/batches/${batchId}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'mark_reissued',
                        ids: targets.map((t) => t.id),
                    }),
                });
                await loadBatch();
            }

            setMessage({ type: 'success', text: `Downloaded ZIP with ${targets.length} certificate(s).` });
        } catch (err) {
            setMessage({ type: 'error', text: 'ZIP generation failed: ' + err.message });
        } finally {
            setZipProgress(null);
        }
    };

    const handleExportBatchCsv = () => {
        const exportRows = certificates.map((c) => ({
            cert_code: c.cert_code,
            recipient_name: c.recipient_name,
            team_name: c.extra_data?.team_name || '',
            role: c.extra_data?.role || '',
            recipient_email: c.recipient_email || '',
            leader_email_fallback: !c.recipient_email ? (c.extra_data?.leader_email || '') : '',
            position: c.position,
            status: c.status,
            email_status: c.email_status,
            version: c.version,
            verify_url: `${getPublicSiteUrl()}/verify/${c.cert_code}`,
        }));
        const ws = XLSX.utils.json_to_sheet(exportRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Certificates');
        XLSX.writeFile(wb, `${sanitizeFilename(batch.event_title)}_recipients.csv`);
    };

    const handleSaveInlineRow = async (certId) => {
        try {
            const res = await fetch(`/api/admin/certificates/batches/${batchId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'bulk_update_rows',
                    updates: [{ id: certId, ...editDraft, needs_reissue: true }],
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Update failed');
            setCertificates(data.certificates || []);
            setEditingRowId(null);
            setMessage({ type: 'success', text: 'Updated certificate and flagged for partial reissue.' });
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        }
    };

    const handleBulkDiffApply = async (updates) => {
        const res = await fetch(`/api/admin/certificates/batches/${batchId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'bulk_update_rows',
                updates,
            }),
        });
        const data = await res.json();
        if (!res.ok) {
            setMessage({ type: 'error', text: data.error || 'Bulk update failed' });
            return;
        }
        setCertificates(data.certificates || []);
        setFilterTab('reissue');
        setZipScope('reissue');
        setMessage({
            type: 'success',
            text: `Applied ${data.updatedCount} correction(s). Only those ${data.updatedCount} certificates are flagged for reissue!`,
        });
    };

    const handleAddLatecomer = async (e) => {
        e.preventDefault();
        if (!newRow.recipient_name.trim()) return;
        try {
            const res = await fetch(`/api/admin/certificates/batches/${batchId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'add_rows',
                    rows: [newRow],
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to add recipient');
            setCertificates(data.certificates || []);
            setNewRow({ recipient_name: '', recipient_email: '', position: batch.default_position || 'Participation' });
            setShowAddRow(false);
            setMessage({ type: 'success', text: 'Added new recipient and flagged for ZIP/Email.' });
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        }
    };

    const handleRevokeOrRestore = async (cert, action) => {
        let reason = '';
        if (action === 'revoke') {
            const input = prompt(`Reason for revoking ${cert.recipient_name}'s certificate (${cert.cert_code}):`, 'Incorrect details / issued in error');
            if (input === null) return;
            reason = input;
        }
        try {
            const res = await fetch(`/api/admin/certificates/batches/${batchId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action,
                    ids: [cert.id],
                    reason,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Status update failed');
            setCertificates(data.certificates || []);
            setMessage({
                type: 'success',
                text: action === 'revoke' ? `Revoked ${cert.cert_code}.` : `Restored ${cert.cert_code}.`,
            });
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        }
    };

    const handleSaveDesigns = async () => {
        const list = Object.values(draftTemplatesByPos).filter((t) => t?.image_url);
        if (list.length === 0) return;

        setSavingDesigns(true);
        try {
            const res = await fetch(`/api/admin/certificates/batches/${batchId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'update_templates',
                    templates: list,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to save templates');
            setTemplates(data.templates || []);
            setShowDesignEditor(false);
            setMessage({ type: 'success', text: 'Updated designs and element coordinates.' });
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setSavingDesigns(false);
        }
    };

    if (loading) {
        return <div style={{ padding: '3rem', textAlign: 'center', color: ADMIN_TOKENS.textMuted }}>Loading batch...</div>;
    }

    if (!batch) {
        return <div style={{ padding: '3rem', textAlign: 'center', color: ADMIN_TOKENS.danger }}>Batch not found.</div>;
    }

    return (
        <div style={{ padding: '2rem', maxWidth: '1260px', margin: '0 auto', color: ADMIN_TOKENS.text }}>
            {/* Top Header */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <Link href="/admin/certificates" style={backBtnStyle}>
                        <ArrowLeft size={20} />
                    </Link>
                    <div>
                        <div style={{ fontSize: '0.78rem', color: ADMIN_TOKENS.accent, fontFamily: 'monospace', fontWeight: 700 }}>
                            {batch.code_prefix} • {stats.total} Recipients
                        </div>
                        <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 700 }}>
                            {batch.event_title}
                        </h1>
                    </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                    <button type="button" onClick={() => setShowDesignEditor((v) => !v)} style={secondaryBtnStyle}>
                        <Sliders size={15} />
                        {showDesignEditor ? 'Hide Design Editor' : 'Edit Canva Designs / Positions'}
                    </button>
                    <button type="button" onClick={() => setDiffModalOpen(true)} style={secondaryBtnStyle}>
                        <RefreshCw size={15} color={ADMIN_TOKENS.accent} />
                        Bulk Correct &amp; Partial Reissue
                    </button>
                    <button type="button" onClick={handleExportBatchCsv} style={secondaryBtnStyle}>
                        <FileSpreadsheet size={15} />
                        Export CSV (with IDs)
                    </button>
                    <button type="button" onClick={() => setEmailModalOpen(true)} style={goldBtnStyle}>
                        <Mail size={16} />
                        Send Emails
                    </button>
                </div>
            </div>

            {message && (
                <div style={{
                    ...adminStatusBannerStyle(message.type === 'error' ? 'error' : 'success'),
                    marginBottom: '1rem',
                }}>
                    <CheckCircle2 size={16} color={message.type === 'error' ? ADMIN_TOKENS.danger : ADMIN_TOKENS.success} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{message.text}</span>
                </div>
            )}

            {/* Collapsible Design Editor */}
            {showDesignEditor && (
                <div style={{ marginBottom: '1.5rem' }}>
                    <TemplateDesigner
                        positions={positions}
                        onAddPosition={(p) => setPositions((prev) => (prev.includes(p) ? prev : [...prev, p]))}
                        templatesByPosition={draftTemplatesByPos}
                        onChangeTemplates={setDraftTemplatesByPos}
                        eventDate={batch.event_date}
                        onMessage={setMessage}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.85rem' }}>
                        <button type="button" onClick={() => setShowDesignEditor(false)} style={secondaryBtnStyle}>Cancel</button>
                        <button type="button" onClick={handleSaveDesigns} disabled={savingDesigns} style={goldBtnStyle}>
                            <Save size={15} />
                            {savingDesigns ? 'Saving...' : 'Save Design Changes'}
                        </button>
                    </div>
                </div>
            )}

            {/* ZIP Export & Reissue Control Bar */}
            <div style={{
                ...panelStyle,
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.9rem',
                marginBottom: '1.25rem',
            }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                    <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>ZIP Download:</span>
                    <select value={zipScope} onChange={(e) => setZipScope(e.target.value)} style={inputDarkStyle}>
                        <option value="active">All Active ({stats.active})</option>
                        <option value="reissue">Modified / Needs Reissue Only ({stats.reissue})</option>
                        <option value="selected">Selected Rows Only ({selectedIds.length})</option>
                    </select>
                    <select value={zipFormat} onChange={(e) => setZipFormat(e.target.value)} style={inputDarkStyle}>
                        <option value="pdf">PDF</option>
                        <option value="png">PNG</option>
                        <option value="both">Both PNG &amp; PDF</option>
                    </select>
                    <button
                        type="button"
                        onClick={handleDownloadZip}
                        disabled={Boolean(zipProgress)}
                        style={goldBtnStyle}
                    >
                        <Download size={16} />
                        {zipProgress ? `Rendering ${zipProgress.done}/${zipProgress.total}...` : 'Download ZIP'}
                    </button>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <button type="button" onClick={() => setShowAddRow((v) => !v)} style={secondaryBtnStyle}>
                        <Plus size={15} />
                        Add Recipient
                    </button>
                </div>
            </div>

            {/* Add Latecomer Row */}
            {showAddRow && (
                <form
                    onSubmit={handleAddLatecomer}
                    style={{
                        ...panelStyle,
                        marginBottom: '1.25rem',
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '0.65rem',
                        alignItems: 'center',
                    }}
                >
                    <input
                        type="text"
                        required
                        value={newRow.recipient_name}
                        onChange={(e) => setNewRow((p) => ({ ...p, recipient_name: e.target.value }))}
                        placeholder="Recipient Full Name"
                        style={{ ...inputDarkStyle, flex: '1 1 200px' }}
                    />
                    <input
                        type="email"
                        value={newRow.recipient_email}
                        onChange={(e) => setNewRow((p) => ({ ...p, recipient_email: e.target.value }))}
                        placeholder="Email (optional)"
                        style={{ ...inputDarkStyle, flex: '1 1 200px' }}
                    />
                    <select
                        value={newRow.position}
                        onChange={(e) => setNewRow((p) => ({ ...p, position: e.target.value }))}
                        style={inputDarkStyle}
                    >
                        {positions.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                    <button type="submit" style={goldBtnStyle}>Add &amp; Flag Reissue</button>
                </form>
            )}

            {/* Filters & Table */}
            <div style={panelStyle}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                        {[
                            { k: 'all', l: `All (${stats.total})` },
                            { k: 'reissue', l: `Needs Reissue (${stats.reissue})` },
                            { k: 'pending', l: `Email Pending (${stats.pending})` },
                            { k: 'failed', l: `Email Failed (${stats.failed})` },
                            { k: 'revoked', l: `Revoked (${stats.revoked})` },
                        ].map((tab) => (
                            <button
                                key={tab.k}
                                type="button"
                                onClick={() => setFilterTab(tab.k)}
                                style={{
                                    padding: '0.4rem 0.75rem',
                                    borderRadius: ADMIN_TOKENS.radiusControl,
                                    border: filterTab === tab.k ? `1px solid ${ADMIN_TOKENS.accent}` : `1px solid ${ADMIN_TOKENS.borderStrong}`,
                                    background: filterTab === tab.k ? ADMIN_TOKENS.accent : ADMIN_TOKENS.surfaceAlt,
                                    color: filterTab === tab.k ? ADMIN_TOKENS.accentText : ADMIN_TOKENS.textMuted,
                                    fontSize: '0.82rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                {tab.l}
                            </button>
                        ))}
                    </div>

                    <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: '300px' }}>
                        <Search size={15} color={ADMIN_TOKENS.textDim} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search name, email, cert ID..."
                            style={{ ...inputDarkStyle, width: '100%', paddingLeft: '2rem' }}
                        />
                    </div>
                </div>

                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                        <thead>
                            <tr style={{ borderBottom: `1px solid ${ADMIN_TOKENS.borderStrong}`, color: ADMIN_TOKENS.textMuted, textAlign: 'left' }}>
                                <th style={thStyle}>
                                    <input
                                        type="checkbox"
                                        checked={filteredCerts.length > 0 && filteredCerts.every((c) => selectedIds.includes(c.id))}
                                        onChange={toggleSelectAllFiltered}
                                    />
                                </th>
                                <th style={thStyle}>Cert ID</th>
                                <th style={thStyle}>Recipient</th>
                                <th style={thStyle}>Email</th>
                                <th style={thStyle}>Position</th>
                                <th style={thStyle}>Status</th>
                                <th style={thStyle}>Email</th>
                                <th style={thStyle}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredCerts.map((c) => {
                                const isEditing = editingRowId === c.id;
                                return (
                                    <tr key={c.id} style={{ borderBottom: `1px solid ${ADMIN_TOKENS.border}` }}>
                                        <td style={tdStyle}>
                                            <input
                                                type="checkbox"
                                                checked={selectedIds.includes(c.id)}
                                                onChange={() => toggleRow(c.id)}
                                            />
                                        </td>
                                        <td style={tdStyle}>
                                            <code style={{ color: ADMIN_TOKENS.info, fontSize: '0.8rem' }}>{c.cert_code}</code>
                                            {c.version > 1 && (
                                                <span style={{ marginLeft: '0.35rem', fontSize: '0.72rem', color: ADMIN_TOKENS.warning }}>v{c.version}</span>
                                            )}
                                        </td>
                                        <td style={tdStyle}>
                                            {isEditing ? (
                                                <input
                                                    type="text"
                                                    value={editDraft.recipient_name}
                                                    onChange={(e) => setEditDraft((p) => ({ ...p, recipient_name: e.target.value }))}
                                                    style={{ ...inputDarkStyle, minWidth: '170px' }}
                                                />
                                            ) : (
                                                <div>
                                                    <div style={{ fontWeight: 600 }}>{c.recipient_name}</div>
                                                    {c.extra_data?.team_name && (
                                                        <div style={{ fontSize: '0.73rem', color: ADMIN_TOKENS.textDim }}>
                                                            Team: {c.extra_data.team_name}
                                                            {c.extra_data.role ? ` (${c.extra_data.role})` : ''}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        <td style={tdStyle}>
                                            {isEditing ? (
                                                <input
                                                    type="email"
                                                    value={editDraft.recipient_email}
                                                    onChange={(e) => setEditDraft((p) => ({ ...p, recipient_email: e.target.value }))}
                                                    style={{ ...inputDarkStyle, minWidth: '180px' }}
                                                />
                                            ) : c.recipient_email ? (
                                                <span style={{ color: ADMIN_TOKENS.textMuted }}>{c.recipient_email}</span>
                                            ) : c.extra_data?.leader_email ? (
                                                <span
                                                    title={`Student email missing — routed to Team Leader (${c.extra_data.leader_email})`}
                                                    style={{ color: ADMIN_TOKENS.info, fontSize: '0.79rem', fontWeight: 500 }}
                                                >
                                                    Via Leader: {c.extra_data.leader_email}
                                                </span>
                                            ) : (
                                                <span style={{ color: ADMIN_TOKENS.textDim }}>—</span>
                                            )}
                                        </td>
                                        <td style={tdStyle}>
                                            {isEditing ? (
                                                <select
                                                    value={editDraft.position}
                                                    onChange={(e) => setEditDraft((p) => ({ ...p, position: e.target.value }))}
                                                    style={inputDarkStyle}
                                                >
                                                    {positions.map((p) => <option key={p} value={p}>{p}</option>)}
                                                </select>
                                            ) : (
                                                c.position
                                            )}
                                        </td>
                                        <td style={tdStyle}>
                                            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                <span style={{
                                                    padding: '0.18rem 0.5rem',
                                                    borderRadius: ADMIN_TOKENS.radiusControl,
                                                    fontSize: '0.75rem',
                                                    fontWeight: 600,
                                                    background: ADMIN_TOKENS.surfaceAlt,
                                                    border: `1px solid ${ADMIN_TOKENS.border}`,
                                                    color: c.status === 'revoked' ? ADMIN_TOKENS.danger : ADMIN_TOKENS.success,
                                                }}>
                                                    {c.status}
                                                </span>
                                                {c.needs_reissue && (
                                                    <span style={{
                                                        padding: '0.18rem 0.5rem',
                                                        borderRadius: ADMIN_TOKENS.radiusControl,
                                                        fontSize: '0.75rem',
                                                        fontWeight: 600,
                                                        background: ADMIN_TOKENS.surfaceAlt,
                                                        border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                                                        color: ADMIN_TOKENS.warning,
                                                    }}>
                                                        Reissue
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td style={tdStyle}>
                                            <span
                                                title={c.email_error || ''}
                                                style={{
                                                    fontSize: '0.78rem',
                                                    color:
                                                        c.email_status === 'sent'
                                                            ? ADMIN_TOKENS.success
                                                            : c.email_status === 'failed'
                                                            ? ADMIN_TOKENS.danger
                                                            : ADMIN_TOKENS.textDim,
                                                }}
                                            >
                                                {c.email_status}
                                            </span>
                                        </td>
                                        <td style={tdStyle}>
                                            <div style={{ display: 'flex', gap: '0.35rem' }}>
                                                {isEditing ? (
                                                    <>
                                                        <button type="button" onClick={() => handleSaveInlineRow(c.id)} style={{ ...iconBtnStyle, color: ADMIN_TOKENS.success }} title="Save">
                                                            <Save size={14} />
                                                        </button>
                                                        <button type="button" onClick={() => setEditingRowId(null)} style={iconBtnStyle} title="Cancel">
                                                            <X size={14} />
                                                        </button>
                                                    </>
                                                ) : (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingRowId(c.id);
                                                                setEditDraft({
                                                                    recipient_name: c.recipient_name,
                                                                    recipient_email: c.recipient_email || '',
                                                                    position: c.position,
                                                                });
                                                            }}
                                                            style={iconBtnStyle}
                                                            title="Edit row"
                                                        >
                                                            <Edit2 size={14} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreviewCert(c)}
                                                            style={iconBtnStyle}
                                                            title="Preview certificate"
                                                        >
                                                            <Eye size={14} />
                                                        </button>
                                                        <Link
                                                            href={`/verify/${encodeURIComponent(c.cert_code)}`}
                                                            target="_blank"
                                                            style={iconBtnStyle}
                                                            title="Open verification page"
                                                        >
                                                            <ExternalLink size={14} />
                                                        </Link>
                                                        {c.status === 'active' ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRevokeOrRestore(c, 'revoke')}
                                                                style={{ ...iconBtnStyle, color: ADMIN_TOKENS.danger }}
                                                                title="Revoke certificate"
                                                            >
                                                                <Ban size={14} />
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRevokeOrRestore(c, 'restore')}
                                                                style={{ ...iconBtnStyle, color: ADMIN_TOKENS.success }}
                                                                title="Restore certificate"
                                                            >
                                                                <RotateCcw size={14} />
                                                            </button>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            <CertificatePreviewModal
                open={Boolean(previewCert)}
                onClose={() => setPreviewCert(null)}
                samples={previewCert ? [previewCert] : []}
                templatesByPosition={templatesByPosition}
                batch={batch}
            />

            <EmailDispatcherModal
                open={emailModalOpen}
                onClose={() => setEmailModalOpen(false)}
                batch={batch}
                templatesByPosition={templatesByPosition}
                certificates={certificates}
                selectedIds={selectedIds}
                gmailConfig={gmailConfig}
                onComplete={loadBatch}
            />

            <BulkDiffReissueModal
                open={diffModalOpen}
                onClose={() => setDiffModalOpen(false)}
                certificates={certificates}
                defaultPosition={batch.default_position}
                onApplyUpdates={handleBulkDiffApply}
            />
        </div>
    );
}

export default function BatchDetailPage({ params }) {
    const resolved = use(params);
    return (
        <AdminLayout>
            <BatchDetailContent batchId={resolved.batchId} />
        </AdminLayout>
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
const backBtnStyle = adminBackBtnStyle;
const goldBtnStyle = adminPrimaryBtnStyle;
const secondaryBtnStyle = adminSecondaryBtnStyle;
const thStyle = { padding: '0.6rem 0.5rem', fontWeight: 600, whiteSpace: 'nowrap' };
const tdStyle = { padding: '0.55rem 0.5rem', verticalAlign: 'middle' };
const iconBtnStyle = {
    ...adminIconBtnStyle,
    width: '30px',
    height: '30px',
};
