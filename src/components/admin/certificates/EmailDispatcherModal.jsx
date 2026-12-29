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

    const activeCerts = useMemo(
        () => (certificates || []).filter((c) => c.status === 'active' && c.recipient_email),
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
        setProgress({ done: 0, total, sent: 0, failed: 0 });

        try {
            // Dynamic chunking: max 2 file attachments OR max 12 link-only items per API request
            let cursor = 0;
            while (cursor < total && !abortRef.current) {
                const slice = [];
                let attachmentCount = 0;

                while (cursor < total && slice.length < 12) {
                    const candidate = targetCerts[cursor];
                    const hasAttachment = resolveFormatForCert(candidate) !== 'link';
                    if (hasAttachment && attachmentCount >= 2 && slice.length > 0) {
                        break;
                    }
                    slice.push(candidate);
                    if (hasAttachment) attachmentCount += 1;
                    cursor += 1;
                    if (attachmentCount >= 2) break;
                }

                const items = [];
                for (const cert of slice) {
                    const attachments = await buildAttachmentForCert(cert);
                    items.push({ certId: cert.id, attachments });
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
                    ? `Paused after ${done} emails (${sent} sent, ${failed} failed). Remaining stay queued.`
                    : `Completed! ${sent} sent, ${failed} failed.`,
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
                background: 'rgba(0,0,0,0.78)',
                backdropFilter: 'blur(4px)',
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
                    background: '#16213e',
                    border: '1px solid rgba(255,255,255,0.14)',
                    borderRadius: '16px',
                    padding: '1.5rem',
                    color: '#fff',
                    maxHeight: '90vh',
                    overflowY: 'auto',
                }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <Mail size={20} color="#fbbf24" />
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
                    <div style={{
                        padding: '0.85rem 1rem',
                        borderRadius: '10px',
                        background: 'rgba(239, 68, 68, 0.16)',
                        border: '1px solid rgba(239, 68, 68, 0.4)',
                        color: '#fecaca',
                        fontSize: '0.86rem',
                        marginBottom: '1rem',
                        display: 'flex',
                        gap: '0.6rem',
                        alignItems: 'flex-start',
                    }}>
                        <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                        <div>
                            <strong>Gmail OAuth2 is not configured yet.</strong> Add <code>GMAIL_CLIENT_ID</code>, <code>GMAIL_CLIENT_SECRET</code>, <code>GMAIL_REFRESH_TOKEN</code>, and <code>GMAIL_SENDER_EMAIL</code> to your environment variables and restart the server.
                        </div>
                    </div>
                )}

                {gmailConfig?.configured && (
                    <div style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.7)', marginBottom: '1rem' }}>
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
                        borderRadius: '10px',
                        background: 'rgba(251, 191, 36, 0.08)',
                        border: '1px solid rgba(251, 191, 36, 0.28)',
                        marginBottom: '0.9rem',
                    }}>
                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#fbbf24', marginBottom: '0.5rem' }}>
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
                                            padding: '0.35rem 0.75rem',
                                            borderRadius: '999px',
                                            border: selected ? '1px solid #fbbf24' : '1px solid rgba(255,255,255,0.18)',
                                            background: selected ? 'rgba(251,191,36,0.22)' : 'rgba(255,255,255,0.05)',
                                            color: selected ? '#fbbf24' : 'rgba(255,255,255,0.72)',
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
                        <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.68)' }}>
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
                        Message Body <span style={{ color: 'rgba(255,255,255,0.45)' }}>(placeholders: {'{{name}}, {{event}}, {{position}}, {{cert_id}}, {{verify_url}}, {{date}}'})</span>
                    </label>
                    <textarea
                        rows={6}
                        value={bodyTemplate}
                        onChange={(e) => setBodyTemplate(e.target.value)}
                        disabled={sending}
                        style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }}
                    />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem', color: 'rgba(255,255,255,0.8)', marginBottom: '1rem' }}>
                    <input
                        type="checkbox"
                        checked={clearReissueOnSend}
                        onChange={(e) => setClearReissueOnSend(e.target.checked)}
                        disabled={sending}
                    />
                    Clear &ldquo;Needs Reissue&rdquo; badge automatically once sent
                </label>

                {/* Test Send */}
                <div style={{
                    padding: '0.85rem',
                    borderRadius: '10px',
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.1)',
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
                            marginTop: '0.6rem',
                            padding: '0.55rem 0.75rem',
                            borderRadius: '8px',
                            fontSize: '0.82rem',
                            background: testStatusMsg.type === 'error' ? 'rgba(239,68,68,0.22)' : 'rgba(34,197,94,0.18)',
                            color: testStatusMsg.type === 'error' ? '#fecaca' : '#bbf7d0',
                        }}>
                            {testStatusMsg.text}
                        </div>
                    )}
                </div>

                {/* Progress */}
                {(sending || progress.total > 0) && (
                    <div style={{
                        padding: '0.85rem',
                        borderRadius: '10px',
                        background: 'rgba(15,23,42,0.7)',
                        marginBottom: '1rem',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '0.45rem' }}>
                            <span>Progress: {progress.done} / {progress.total}</span>
                            <span style={{ color: '#86efac' }}>Sent: {progress.sent}</span>
                            {progress.failed > 0 && <span style={{ color: '#fca5a5' }}>Failed: {progress.failed}</span>}
                        </div>
                        <div style={{ height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '999px', overflow: 'hidden' }}>
                            <div style={{
                                width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                                height: '100%',
                                background: 'linear-gradient(90deg, #fbbf24, #34d399)',
                                transition: 'width 0.25s ease',
                            }} />
                        </div>
                    </div>
                )}

                {statusMsg && (
                    <div style={{
                        padding: '0.75rem 1rem',
                        borderRadius: '10px',
                        marginBottom: '1rem',
                        fontSize: '0.86rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        background: statusMsg.type === 'error' ? 'rgba(239,68,68,0.2)' : 'rgba(34,197,94,0.16)',
                        color: statusMsg.type === 'error' ? '#fecaca' : '#bbf7d0',
                    }}>
                        <CheckCircle2 size={16} />
                        {statusMsg.text}
                    </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                    {sending ? (
                        <button
                            type="button"
                            onClick={() => { abortRef.current = true; }}
                            style={{ ...secondaryBtnStyle, background: 'rgba(239,68,68,0.25)', color: '#fecaca' }}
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
                                Send to {targetCerts.length} Recipient{targetCerts.length === 1 ? '' : 's'}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

const labelStyle = { display: 'block', fontSize: '0.8rem', color: 'rgba(255,255,255,0.7)', marginBottom: '0.3rem' };
const inputStyle = {
    width: '100%',
    background: 'rgba(15, 23, 42, 0.8)',
    border: '1px solid rgba(255,255,255,0.16)',
    borderRadius: '8px',
    color: '#fff',
    padding: '0.5rem 0.7rem',
    fontSize: '0.86rem',
    boxSizing: 'border-box',
};
const closeBtnStyle = {
    width: 34,
    height: 34,
    borderRadius: '8px',
    border: '1px solid rgba(255,255,255,0.15)',
    background: 'rgba(255,255,255,0.08)',
    color: '#fff',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
};
const goldBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.58rem 1.1rem',
    borderRadius: '9px',
    background: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
    color: '#0f172a',
    fontWeight: 700,
    fontSize: '0.88rem',
    cursor: 'pointer',
    border: 'none',
};
const secondaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.55rem 1rem',
    borderRadius: '9px',
    background: 'rgba(255,255,255,0.08)',
    border: '1px solid rgba(255,255,255,0.16)',
    color: '#fff',
    fontWeight: 600,
    fontSize: '0.86rem',
    cursor: 'pointer',
};
