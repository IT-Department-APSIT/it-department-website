'use client';

import { useState, useRef, useMemo, useEffect } from 'react';
import { X, Mail, Send, AlertTriangle, CheckCircle2, StopCircle } from 'lucide-react';
import {
    DEFAULT_EMAIL_BODY,
    DEFAULT_EMAIL_SUBJECT,
    getPublicSiteUrl,
} from '@/lib/certificates/constants';
import {
    renderCertificateToCanvas,
    canvasToPngBlob,
    canvasToPdfBytes,
    buildCertificateFilename,
    blobOrBytesToBase64,
} from '@/lib/certificates/renderer';
import {
    ADMIN_TOKENS,
    adminIconBtnStyle,
    adminInputStyle,
    adminPrimaryBtnStyle,
    adminSecondaryBtnStyle,
    adminStatusBannerStyle,
} from '@/components/admin/adminTheme';

export default function EmailDispatcherModal({
    open,
    onClose,
    batch,
    templatesByPosition,
    certificates,
    selectedIds,
    gmailConfig,
    onComplete,
}) {
    const [targetScope, setTargetScope] = useState('pending'); // 'pending' | 'failed' | 'reissue' | 'selected' | 'all'
    const [attachMode, setAttachMode] = useState('link'); // 'link' | 'pdf_winners_link_rest' | 'pdf' | 'png'
    const [pdfPositions, setPdfPositions] = useState([]);
    const [subject, setSubject] = useState(batch?.email_subject || DEFAULT_EMAIL_SUBJECT);
    const [bodyTemplate, setBodyTemplate] = useState(batch?.email_body || DEFAULT_EMAIL_BODY);
    const [clearReissueOnSend, setClearReissueOnSend] = useState(true);
    const [testEmail, setTestEmail] = useState('');

    const [sending, setSending] = useState(false);
    const [sendingTest, setSendingTest] = useState(false);
    const [testStatusMsg, setTestStatusMsg] = useState(null);
    const [progress, setProgress] = useState({ done: 0, total: 0, sent: 0, failed: 0 });
    const [statusMsg, setStatusMsg] = useState(null);
    const abortRef = useRef(false);

    const availablePositions = useMemo(() => {
        const set = new Set();
        (certificates || []).forEach((c) => {
            if (c.position) set.add(c.position);
        });
        Object.keys(templatesByPosition || {}).forEach((p) => set.add(p));
        return Array.from(set);
    }, [certificates, templatesByPosition]);

    useEffect(() => {
        if (!open) return;
        setSubject(batch?.email_subject || DEFAULT_EMAIL_SUBJECT);
        setBodyTemplate(batch?.email_body || DEFAULT_EMAIL_BODY);
        setTestStatusMsg(null);
        setStatusMsg(null);

        const defaultPos = (batch?.default_position || 'Participation').toLowerCase();
        const nonDefault = availablePositions.filter((p) => p.toLowerCase() !== defaultPos);
        setPdfPositions(nonDefault);
    }, [open, batch?.id, batch?.email_subject, batch?.email_body, batch?.default_position, availablePositions]);

    const resolveDelivery = (cert) => {
        const ownEmail = String(cert?.recipient_email || '').trim().toLowerCase();
        if (ownEmail) {
            return {
                email: ownEmail,
                viaLeader: false,
                teamName: cert?.extra_data?.team_name || '',
                leaderName: cert?.extra_data?.leader_name || '',
            };
        }
        const leaderEmail = String(cert?.extra_data?.leader_email || '').trim().toLowerCase();
        if (leaderEmail) {
            return {
                email: leaderEmail,
                viaLeader: true,
                teamName: cert?.extra_data?.team_name || '',
                leaderName: cert?.extra_data?.leader_name || '',
            };
        }
        return { email: '', viaLeader: false, teamName: '', leaderName: '' };
    };

    const activeCerts = useMemo(
        () => (certificates || []).filter((c) => c.status === 'active' && Boolean(resolveDelivery(c).email)),
        [certificates]
    );

    const sampleForTest = useMemo(() => {
        const list = (certificates || []).filter((c) => c.status === 'active');
        const fallback = list[0] || (certificates || [])[0] || null;
        if (!fallback) return null;
        if (attachMode === 'pdf_winners_link_rest' && pdfPositions.length > 0) {
            return list.find((c) => pdfPositions.includes(c.position)) || fallback;
        }
        return fallback;
    }, [certificates, attachMode, pdfPositions]);

    const targetCerts = useMemo(() => {
        if (targetScope === 'selected') {
            const set = new Set(selectedIds || []);
            return activeCerts.filter((c) => set.has(c.id));
        }
        if (targetScope === 'reissue') {
            return activeCerts.filter((c) => c.needs_reissue);
        }
        if (targetScope === 'failed') {
            return activeCerts.filter((c) => c.email_status === 'failed');
        }
        if (targetScope === 'pending') {
            return activeCerts.filter((c) => c.email_status === 'pending');
        }
        return activeCerts;
    }, [activeCerts, targetScope, selectedIds]);

    const togglePdfPosition = (pos) => {
        setPdfPositions((prev) =>
            prev.includes(pos) ? prev.filter((p) => p !== pos) : [...prev, pos]
        );
    };

    const resolveFormatForCert = (cert) => {
        if (attachMode === 'link') return 'link';
        if (attachMode === 'pdf') return 'pdf';
        if (attachMode === 'png') return 'png';
        if (attachMode === 'pdf_winners_link_rest') {
            return pdfPositions.includes(cert.position) ? 'pdf' : 'link';
        }
        return 'link';
    };

    const buildAttachmentForCert = async (cert) => {
        const fmt = resolveFormatForCert(cert);
        if (fmt === 'link') return [];

        const template = templatesByPosition[cert.position] || Object.values(templatesByPosition)[0];
        if (!template?.image_url) return [];

        const canvas = await renderCertificateToCanvas({
            template,
            certificate: cert,
            batch,
            siteUrl: getPublicSiteUrl(),
        });

        if (fmt === 'png') {
            const blob = await canvasToPngBlob(canvas);
            const base64 = await blobOrBytesToBase64(blob);
            return [
                {
                    filename: buildCertificateFilename(cert, 'png'),
                    mimeType: 'image/png',
                    contentBase64: base64,
                },
            ];
        }

        const pdfBytes = await canvasToPdfBytes(canvas);
        const base64 = await blobOrBytesToBase64(pdfBytes);
        return [
            {
                filename: buildCertificateFilename(cert, 'pdf'),
                mimeType: 'application/pdf',
                contentBase64: base64,
            },
        ];
    };

    const handleSendTest = async () => {
        setTestStatusMsg(null);

        if (!gmailConfig?.configured) {
            setTestStatusMsg({
                type: 'error',
                text: 'Gmail OAuth2 env variables are missing. Add them to .env.local and restart the dev server.',
            });
            return;
        }
        if (!testEmail.trim()) {
            setTestStatusMsg({ type: 'error', text: 'Enter an email address to receive the test email.' });
            return;
        }
        if (!sampleForTest) {
            setTestStatusMsg({
                type: 'error',
                text: 'This batch has no certificates yet to use as a test sample.',
            });
            return;
        }

        setSendingTest(true);
        try {
            const attachments = await buildAttachmentForCert(sampleForTest);

            const res = await fetch('/api/admin/certificates/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    batchId: batch.id,
                    subject,
                    bodyTemplate,
                    siteUrl: getPublicSiteUrl(),
                    testMode: true,
                    testRecipientEmail: testEmail.trim(),
                    items: [{ certId: sampleForTest.id, attachments }],
                }),
            });

            const raw = await res.text();
            let data = {};
            try {
                data = JSON.parse(raw);
            } catch {
                data = { error: raw || `Server returned ${res.status}` };
            }

            if (!res.ok) throw new Error(data.error || 'Failed to send test email');
            const first = data.results?.[0];
            if (!first?.success) throw new Error(first?.error || 'Failed to send test email');

            const attachNote =
                attachments.length > 0
                    ? `with ${attachments[0].filename} attached`
                    : 'with verification link';
            setTestStatusMsg({
                type: 'success',
                text: `Test email sent to ${testEmail.trim()} (${sampleForTest.position} sample, ${attachNote})!`,
            });
        } catch (err) {
            setTestStatusMsg({ type: 'error', text: err.message });
        } finally {
            setSendingTest(false);
        }
    };

    const dispatchPlan = useMemo(() => {
        const routedViaLeaderCerts = [];
        const groupsByLeaderKey = new Map();
        const standaloneCerts = [];

        for (const c of targetCerts) {
            const del = resolveDelivery(c);
            if (!del.email) continue;
            if (del.viaLeader) {
                routedViaLeaderCerts.push(c);
            }
            const teamKey = (c.extra_data?.team_name || '').trim().toLowerCase();
            if (del.viaLeader || teamKey) {
                const groupKey = `${del.email}::${teamKey}`;
                if (!groupsByLeaderKey.has(groupKey)) {
                    groupsByLeaderKey.set(groupKey, {
                        targetEmail: del.email,
                        teamName: del.teamName || c.extra_data?.team_name || '',
                        leaderName: del.leaderName || c.extra_data?.leader_name || '',
                        certs: [],
                        routedViaLeaderCerts: [],
                    });
                }
                const g = groupsByLeaderKey.get(groupKey);
                g.certs.push(c);
                if (del.viaLeader) g.routedViaLeaderCerts.push(c);
            } else {
                standaloneCerts.push({
                    isLeaderBundle: false,
                    targetEmail: del.email,
                    teamName: '',
                    leaderName: '',
                    certs: [c],
                    routedViaLeaderCerts: [],
                });
            }
        }

        const bundles = [...standaloneCerts];
        const activeLeaderGroups = [];

        for (const g of groupsByLeaderKey.values()) {
            if (g.routedViaLeaderCerts.length > 0) {
                // Team has missing-email teammates routed to leader: send 1 bundled email to leader
                bundles.push({
                    isLeaderBundle: true,
                    targetEmail: g.targetEmail,
                    teamName: g.teamName,
                    leaderName: g.leaderName,
                    certs: g.certs,
                    routedViaLeaderCerts: g.routedViaLeaderCerts,
                });
                activeLeaderGroups.push(g);
            } else {
                // Every member has their own email: send each their own individual email
                for (const c of g.certs) {
                    const del = resolveDelivery(c);
                    bundles.push({
                        isLeaderBundle: false,
                        targetEmail: del.email,
                        teamName: g.teamName,
                        leaderName: g.leaderName,
                        certs: [c],
                        routedViaLeaderCerts: [],
                    });
                }
            }
        }

        return {
            bundles,
            routedCount: routedViaLeaderCerts.length,
            leaderGroups: activeLeaderGroups,
        };
    }, [targetCerts]);

    const handleStartDispatch = async () => {
        if (targetCerts.length === 0) return;

        await fetch(`/api/admin/certificates/batches/${batch.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'update_batch',
                email_subject: subject,
                email_body: bodyTemplate,
            }),
        }).catch(() => {});

        abortRef.current = false;
        setSending(true);
        setStatusMsg(null);

        let done = 0;
        let sent = 0;
        let failed = 0;
        const total = targetCerts.length;
        const bundles = dispatchPlan.bundles;
        setProgress({ done: 0, total, sent: 0, failed: 0 });

        try {
            // Dynamic chunking: max 3 attachments OR max 10 link-only email bundles per API request
            let cursor = 0;
            while (cursor < bundles.length && !abortRef.current) {
                const slice = [];
                let attachmentCount = 0;

                while (cursor < bundles.length && slice.length < 10) {
                    const candidate = bundles[cursor];
                    const bundleAttCount = candidate.certs.filter(
                        (c) => resolveFormatForCert(c) !== 'link'
                    ).length;

                    if (bundleAttCount > 0 && attachmentCount + bundleAttCount > 3 && slice.length > 0) {
                        break;
                    }
                    slice.push(candidate);
                    attachmentCount += bundleAttCount;
                    cursor += 1;
                    if (attachmentCount >= 3) break;
                }

                const items = [];
                for (const bundle of slice) {
                    const allAttachments = [];
                    for (const cert of bundle.certs) {
                        const att = await buildAttachmentForCert(cert);
                        allAttachments.push(...att);
                    }
                    items.push({
                        certId: bundle.certs[0].id,
                        certIds: bundle.certs.map((c) => c.id),
                        targetEmail: bundle.targetEmail,
                        isLeaderBundle: bundle.isLeaderBundle,
                        teamName: bundle.teamName,
                        leaderName: bundle.leaderName,
                        attachments: allAttachments,
                    });
                }

                const res = await fetch('/api/admin/certificates/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        batchId: batch.id,
                        subject,
                        bodyTemplate,
                        siteUrl: getPublicSiteUrl(),
                        clearReissue: clearReissueOnSend,
                        items,
                    }),
                });

                const data = await res.json();
                if (!res.ok) {
                    throw new Error(data.error || 'Dispatch request failed');
                }

                for (const r of data.results || []) {
                    done += 1;
                    if (r.success) sent += 1;
                    else failed += 1;
                }
                setProgress({ done, total, sent, failed });
            }

            setStatusMsg({
                type: failed > 0 ? 'warning' : 'success',
                text: abortRef.current
                    ? `Paused after ${done} certificate(s) (${sent} sent, ${failed} failed). Remaining stay queued.`
                    : `Completed! ${sent} certificate email status(es) marked sent across ${bundles.length} dispatched email(s), ${failed} failed.`,
            });
            await onComplete?.();
        } catch (err) {
            setStatusMsg({ type: 'error', text: err.message });
            await onComplete?.();
        } finally {
            setSending(false);
        }
    };

    if (!open) return null;

    const pdfCountInTarget =
        attachMode === 'pdf_winners_link_rest'
            ? targetCerts.filter((c) => pdfPositions.includes(c.position)).length
            : attachMode === 'pdf' || attachMode === 'png'
            ? targetCerts.length
            : 0;
    const linkOnlyCountInTarget = targetCerts.length - pdfCountInTarget;

    return (
        <div
            onClick={() => !sending && onClose()}
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.72)',
                zIndex: 1000,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1.25rem',
                overflowY: 'auto',
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    width: '100%',
                    maxWidth: '740px',
                    background: ADMIN_TOKENS.surface,
                    border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                    borderRadius: ADMIN_TOKENS.radiusCard,
                    padding: '1.5rem',
                    color: ADMIN_TOKENS.text,
                    maxHeight: '90vh',
                    overflowY: 'auto',
                }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <Mail size={20} color={ADMIN_TOKENS.accent} />
                        <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>
                            Dispatch Certificate Emails
                        </h2>
                    </div>
                    {!sending && (
                        <button type="button" onClick={onClose} style={closeBtnStyle}>
                            <X size={18} />
                        </button>
                    )}
                </div>

                {!gmailConfig?.configured && (
                    <div style={{ ...adminStatusBannerStyle('error'), marginBottom: '1rem' }}>
                        <AlertTriangle size={17} color={ADMIN_TOKENS.danger} style={{ flexShrink: 0, marginTop: 2 }} />
                        <div>
                            <strong style={{ color: ADMIN_TOKENS.danger }}>Gmail OAuth2 not configured:</strong> Add <code>GMAIL_CLIENT_ID</code>, <code>GMAIL_CLIENT_SECRET</code>, <code>GMAIL_REFRESH_TOKEN</code>, and <code>GMAIL_SENDER_EMAIL</code> to your environment variables and restart the server.
                        </div>
                    </div>
                )}

                {gmailConfig?.configured && (
                    <div style={{ fontSize: '0.82rem', color: ADMIN_TOKENS.textMuted, marginBottom: '1rem' }}>
                        Sending as <strong>{gmailConfig.senderName}</strong> &lt;{gmailConfig.senderEmail}&gt;
                    </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', marginBottom: '0.85rem' }}>
                    <div>
                        <label style={labelStyle}>Recipients to Email</label>
                        <select
                            value={targetScope}
                            onChange={(e) => setTargetScope(e.target.value)}
                            disabled={sending}
                            style={inputStyle}
                        >
                            <option value="pending">
                                Pending / Unsent ({activeCerts.filter((c) => c.email_status === 'pending').length})
                            </option>
                            <option value="reissue">
                                Reissued / Modified Only ({activeCerts.filter((c) => c.needs_reissue).length})
                            </option>
                            <option value="failed">
                                Failed Only — Retry ({activeCerts.filter((c) => c.email_status === 'failed').length})
                            </option>
                            {selectedIds?.length > 0 && (
                                <option value="selected">
                                    Selected Rows ({activeCerts.filter((c) => selectedIds.includes(c.id)).length})
                                </option>
                            )}
                            <option value="all">
                                All Active with Email ({activeCerts.length})
                            </option>
                        </select>
                    </div>

                    <div>
                        <label style={labelStyle}>Delivery Mode</label>
                        <select
                            value={attachMode}
                            onChange={(e) => setAttachMode(e.target.value)}
                            disabled={sending}
                            style={inputStyle}
                        >
                            <option value="link">Verification &amp; Download Link Only (Fastest)</option>
                            <option value="pdf_winners_link_rest">
                                Attach PDF for Winners &amp; Runner-Ups, Link Only for Others
                            </option>
                            <option value="pdf">Attach PDF + Verification Link (Everyone)</option>
                            <option value="png">Attach PNG + Verification Link (Everyone)</option>
                        </select>
                    </div>
                </div>

                {/* Position selector chips for hybrid mode */}
                {attachMode === 'pdf_winners_link_rest' && (
                    <div style={{
                        padding: '0.85rem',
                        borderRadius: ADMIN_TOKENS.radiusCard,
                        background: ADMIN_TOKENS.surfaceAlt,
                        border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                        marginBottom: '0.9rem',
                    }}>
                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: ADMIN_TOKENS.accent, marginBottom: '0.5rem' }}>
                            Select which positions receive an attached PDF (unchecked positions get the verification/download link only):
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.5rem' }}>
                            {availablePositions.map((pos) => {
                                const selected = pdfPositions.includes(pos);
                                return (
                                    <button
                                        key={pos}
                                        type="button"
                                        disabled={sending}
                                        onClick={() => togglePdfPosition(pos)}
                                        style={{
                                            padding: '0.32rem 0.7rem',
                                            borderRadius: ADMIN_TOKENS.radiusControl,
                                            border: selected ? `1px solid ${ADMIN_TOKENS.accent}` : `1px solid ${ADMIN_TOKENS.borderStrong}`,
                                            background: selected ? ADMIN_TOKENS.accent : ADMIN_TOKENS.surfaceAlt,
                                            color: selected ? ADMIN_TOKENS.accentText : ADMIN_TOKENS.textMuted,
                                            fontSize: '0.8rem',
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {selected ? '✓ ' : ''}{pos}
                                    </button>
                                );
                            })}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: ADMIN_TOKENS.textMuted }}>
                            In current selection: <strong>{pdfCountInTarget}</strong> PDF attachment(s),{' '}
                            <strong>{linkOnlyCountInTarget}</strong> link-only email(s).
                        </div>
                    </div>
                )}

                <div style={{ marginBottom: '0.85rem' }}>
                    <label style={labelStyle}>Email Subject</label>
                    <input
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        disabled={sending}
                        style={inputStyle}
                    />
                </div>

                <div style={{ marginBottom: '0.85rem' }}>
                    <label style={labelStyle}>
                        Message Body <span style={{ color: ADMIN_TOKENS.textDim }}>(placeholders: {'{{name}}, {{team}}, {{event}}, {{position}}, {{cert_id}}, {{verify_url}}, {{date}}'})</span>
                    </label>
                    <textarea
                        rows={6}
                        value={bodyTemplate}
                        onChange={(e) => setBodyTemplate(e.target.value)}
                        disabled={sending}
                        style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }}
                    />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem', color: ADMIN_TOKENS.text, marginBottom: '1rem' }}>
                    <input
                        type="checkbox"
                        checked={clearReissueOnSend}
                        onChange={(e) => setClearReissueOnSend(e.target.checked)}
                        disabled={sending}
                    />
                    Clear &ldquo;Needs Reissue&rdquo; badge automatically once sent
                </label>

                {/* Missing teammate email -> Team Leader fallback visibility */}
                {dispatchPlan.routedCount > 0 && (
                    <div style={{
                        ...adminStatusBannerStyle('warning'),
                        marginBottom: '1rem',
                        flexDirection: 'column',
                        gap: '0.45rem',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <AlertTriangle size={16} color={ADMIN_TOKENS.warning} style={{ flexShrink: 0 }} />
                            <strong style={{ color: ADMIN_TOKENS.warning }}>
                                {dispatchPlan.routedCount} teammate certificate(s) missing email — routing to Team Leader
                            </strong>
                        </div>
                        <div style={{ fontSize: '0.82rem', color: ADMIN_TOKENS.textMuted }}>
                            For teammates without their own email, all individual certificates (and attachments) for that team are bundled into <strong>1 email per Team Leader</strong>:
                        </div>
                        <ul style={{ margin: '0.15rem 0 0', paddingLeft: '1.15rem', fontSize: '0.8rem', color: ADMIN_TOKENS.text }}>
                            {dispatchPlan.leaderGroups.slice(0, 5).map((g) => (
                                <li key={`${g.targetEmail}_${g.teamName}`}>
                                    <strong>{g.teamName || 'Team'}</strong> → <code>{g.targetEmail}</code> ({g.certs.length} cert{g.certs.length === 1 ? '' : 's'}: {g.routedViaLeaderCerts.length} teammate{g.routedViaLeaderCerts.length === 1 ? '' : 's'} missing email{g.certs.length > g.routedViaLeaderCerts.length ? ' + Leader' : ''})
                                </li>
                            ))}
                            {dispatchPlan.leaderGroups.length > 5 && (
                                <li style={{ color: ADMIN_TOKENS.textMuted }}>
                                    + {dispatchPlan.leaderGroups.length - 5} more team(s) routed to leaders
                                </li>
                            )}
                        </ul>
                    </div>
                )}

                {/* Test Send */}
                <div style={{
                    padding: '0.85rem',
                    borderRadius: ADMIN_TOKENS.radiusCard,
                    background: ADMIN_TOKENS.surfaceAlt,
                    border: `1px solid ${ADMIN_TOKENS.border}`,
                    marginBottom: '1rem',
                }}>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <input
                            type="email"
                            value={testEmail}
                            onChange={(e) => setTestEmail(e.target.value)}
                            placeholder="Enter your email to send a test..."
                            disabled={sending || sendingTest}
                            style={{ ...inputStyle, flex: '1 1 220px' }}
                        />
                        <button
                            type="button"
                            onClick={handleSendTest}
                            disabled={sending || sendingTest}
                            style={{
                                ...secondaryBtnStyle,
                                opacity: sending || sendingTest ? 0.6 : 1,
                            }}
                        >
                            {sendingTest ? 'Sending Test...' : 'Send Test Email'}
                        </button>
                    </div>
                    {testStatusMsg && (
                        <div style={{
                            ...adminStatusBannerStyle(testStatusMsg.type === 'error' ? 'error' : 'success'),
                            marginTop: '0.65rem',
                            padding: '0.55rem 0.75rem',
                            fontSize: '0.82rem',
                        }}>
                            <span>
                                <strong style={{ color: testStatusMsg.type === 'error' ? ADMIN_TOKENS.danger : ADMIN_TOKENS.success }}>
                                    {testStatusMsg.type === 'error' ? 'Error:' : 'Sent:'}
                                </strong>{' '}
                                {testStatusMsg.text}
                            </span>
                        </div>
                    )}
                </div>

                {/* Progress */}
                {(sending || progress.total > 0) && (
                    <div style={{
                        padding: '0.85rem',
                        borderRadius: ADMIN_TOKENS.radiusControl,
                        background: ADMIN_TOKENS.surfaceInput,
                        border: `1px solid ${ADMIN_TOKENS.border}`,
                        marginBottom: '1rem',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '0.45rem', fontVariantNumeric: 'tabular-nums' }}>
                            <span>Progress: {progress.done} / {progress.total}</span>
                            <span style={{ color: ADMIN_TOKENS.success }}>Sent: {progress.sent}</span>
                            {progress.failed > 0 && <span style={{ color: ADMIN_TOKENS.danger }}>Failed: {progress.failed}</span>}
                        </div>
                        <div style={{ height: '6px', background: ADMIN_TOKENS.surfaceAlt, borderRadius: ADMIN_TOKENS.radiusControl, overflow: 'hidden' }}>
                            <div style={{
                                width: '100%',
                                height: '100%',
                                background: ADMIN_TOKENS.accent,
                                transformOrigin: 'left',
                                transform: `scaleX(${progress.total ? progress.done / progress.total : 0})`,
                                transition: 'transform 180ms ease',
                            }} />
                        </div>
                    </div>
                )}

                {statusMsg && (
                    <div style={{
                        ...adminStatusBannerStyle(statusMsg.type === 'error' ? 'error' : statusMsg.type === 'warning' ? 'warning' : 'success'),
                        marginBottom: '1rem',
                    }}>
                        <CheckCircle2 size={16} color={statusMsg.type === 'error' ? ADMIN_TOKENS.danger : statusMsg.type === 'warning' ? ADMIN_TOKENS.warning : ADMIN_TOKENS.success} style={{ flexShrink: 0, marginTop: 2 }} />
                        <span>{statusMsg.text}</span>
                    </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                    {sending ? (
                        <button
                            type="button"
                            onClick={() => { abortRef.current = true; }}
                            style={{ ...secondaryBtnStyle, borderColor: ADMIN_TOKENS.danger, color: ADMIN_TOKENS.danger }}
                        >
                            <StopCircle size={16} />
                            Pause Sending
                        </button>
                    ) : (
                        <>
                            <button type="button" onClick={onClose} style={secondaryBtnStyle}>
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={handleStartDispatch}
                                disabled={!gmailConfig?.configured || targetCerts.length === 0}
                                style={{
                                    ...goldBtnStyle,
                                    opacity: !gmailConfig?.configured || targetCerts.length === 0 ? 0.55 : 1,
                                    cursor: !gmailConfig?.configured || targetCerts.length === 0 ? 'not-allowed' : 'pointer',
                                }}
                            >
                                <Send size={16} />
                                {dispatchPlan.routedCount > 0
                                    ? `Send ${dispatchPlan.bundles.length} Email${dispatchPlan.bundles.length === 1 ? '' : 's'} (${targetCerts.length} Certs)`
                                    : `Send to ${targetCerts.length} Recipient${targetCerts.length === 1 ? '' : 's'}`}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

const labelStyle = { display: 'block', fontSize: '0.8rem', color: ADMIN_TOKENS.textMuted, marginBottom: '0.3rem' };
const inputStyle = adminInputStyle;
const closeBtnStyle = adminIconBtnStyle;
const goldBtnStyle = adminPrimaryBtnStyle;
const secondaryBtnStyle = adminSecondaryBtnStyle;
