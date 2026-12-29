'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    Sparkles,
    AlertCircle,
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import TemplateDesigner from '@/components/admin/certificates/TemplateDesigner';
import SpreadsheetImporter from '@/components/admin/certificates/SpreadsheetImporter';
import CertificatePreviewModal from '@/components/admin/certificates/CertificatePreviewModal';
import {
    DEFAULT_POSITIONS,
    DEFAULT_EMAIL_BODY,
    DEFAULT_EMAIL_SUBJECT,
    getPublicSiteUrl,
} from '@/lib/certificates/constants';
import { runPreflightValidation } from '@/lib/certificates/validation';
import {
    ADMIN_TOKENS,
    adminBackBtnStyle,
    adminCardStyle,
    adminInputStyle,
    adminPrimaryBtnStyle,
    adminSecondaryBtnStyle,
    adminStatusBannerStyle,
} from '@/components/admin/adminTheme';

function suggestPrefixClient(title, date) {
    const year = date ? new Date(date).getFullYear() : new Date().getFullYear();
    const safeYear = Number.isNaN(year) ? new Date().getFullYear() : year;
    const words = String(title || '')
        .toUpperCase()
        .replace(/[^A-Z0-9\s]/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (!words.length) return `APSIT-IT-${safeYear}`;
    if (words.length === 1) return `${words[0].slice(0, 10)}-${safeYear}`;
    return `APSIT-${words.map((w) => w[0]).join('').slice(0, 6)}-${safeYear}`;
}

function NewBatchContent() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const [step, setStep] = useState(1); // 1: Event, 2: Designs, 3: Recipients & Preflight
    const [events, setEvents] = useState([]);
    const [message, setMessage] = useState(null);
    const [issuing, setIssuing] = useState(false);

    // Step 1: Batch metadata
    const [eventId, setEventId] = useState('');
    const [eventTitle, setEventTitle] = useState('');
    const [eventDate, setEventDate] = useState('');
    const [issuerName, setIssuerName] = useState('Department of Information Technology, APSIT');
    const [codePrefix, setCodePrefix] = useState(`APSIT-IT-${new Date().getFullYear()}`);
    const [prefixManuallyEdited, setPrefixManuallyEdited] = useState(false);
    const [outputFormat, setOutputFormat] = useState('both');
    const [defaultPosition, setDefaultPosition] = useState('Participation');

    // Step 2: Positions & Canva Templates
    const [positions, setPositions] = useState(DEFAULT_POSITIONS);
    const [templatesByPosition, setTemplatesByPosition] = useState({});

    // Step 3: Recipients
    const [rows, setRows] = useState([]);
    const [requireEmailForValidation, setRequireEmailForValidation] = useState(false);

    // Spot Preview Modal
    const [previewOpen, setPreviewOpen] = useState(false);
    const [previewSamples, setPreviewSamples] = useState([]);
    const [previewStartIdx, setPreviewStartIdx] = useState(0);

    useEffect(() => {
        fetch('/api/admin/certificates/batches')
            .then((r) => r.json())
            .then((data) => {
                const list = data.events || [];
                setEvents(list);

                const prefillEventId = searchParams?.get('eventId');
                if (prefillEventId) {
                    const match = list.find((ev) => ev.id === prefillEventId);
                    if (match) {
                        setEventId(match.id);
                        setEventTitle(match.event_name || '');
                        setEventDate(match.event_date ? String(match.event_date).slice(0, 10) : '');
                        setCodePrefix(suggestPrefixClient(match.event_name, match.event_date));
                    }
                }
            })
            .catch(() => {});
    }, [searchParams]);

    const handleEventSelect = (id) => {
        setEventId(id);
        if (!id) return;
        const found = events.find((e) => e.id === id);
        if (found) {
            setEventTitle(found.event_name || '');
            const d = found.event_date ? String(found.event_date).slice(0, 10) : '';
            setEventDate(d);
            if (!prefixManuallyEdited) {
                setCodePrefix(suggestPrefixClient(found.event_name, d));
            }
        }
    };

    const handleAddPosition = (posName) => {
        const clean = posName.trim();
        if (!clean || positions.includes(clean)) return;
        setPositions((prev) => [...prev, clean]);
    };

    const preflight = useMemo(
        () =>
            runPreflightValidation({
                rows,
                templatesByPosition,
                requireEmail: requireEmailForValidation,
            }),
        [rows, templatesByPosition, requireEmailForValidation]
    );

    const handleOpenSpotPreview = (clickedRow) => {
        const samples = [];
        if (clickedRow) {
            samples.push({ ...clickedRow, label: 'Selected Row' });
        }

        // Longest name
        const sortedByLen = [...rows].sort(
            (a, b) => (b.recipient_name?.length || 0) - (a.recipient_name?.length || 0)
        );
        if (sortedByLen[0]) {
            samples.push({ ...sortedByLen[0], label: 'Longest Name' });
        }

        // First Winner / special position
        const winner = rows.find((r) => r.position !== defaultPosition);
        if (winner) {
            samples.push({ ...winner, label: winner.position });
        }

        // First default participant
        const participant = rows.find((r) => r.position === defaultPosition);
        if (participant) {
            samples.push({ ...participant, label: defaultPosition });
        }

        const deduped = [];
        const seen = new Set();
        samples.forEach((s) => {
            if (!seen.has(s._localId)) {
                seen.add(s._localId);
                deduped.push(s);
            }
        });

        setPreviewSamples(deduped.length > 0 ? deduped : [{ recipient_name: 'Sample Student', position: defaultPosition }]);
        setPreviewStartIdx(0);
        setPreviewOpen(true);
    };

    const handleIssueBatch = async () => {
        if (!eventTitle.trim()) {
            setMessage({ type: 'error', text: 'Event / occasion title is required.' });
            setStep(1);
            return;
        }
        if (!preflight.canIssue) {
            setMessage({ type: 'error', text: 'Fix all blocking errors before issuing the batch.' });
            return;
        }

        // Only save templates for positions actually used or uploaded
        const usedPositions = new Set(rows.map((r) => r.position || defaultPosition));
        const templatesToSave = Object.values(templatesByPosition).filter(
            (t) => t?.image_url && (usedPositions.has(t.position_name) || t.position_name === defaultPosition)
        );

        setIssuing(true);
        setMessage(null);
        try {
            const res = await fetch('/api/admin/certificates/batches', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    event_id: eventId || null,
                    event_title: eventTitle.trim(),
                    event_date: eventDate || null,
                    issuer_name: issuerName.trim(),
                    code_prefix: codePrefix.trim(),
                    default_position: defaultPosition,
                    output_format: outputFormat,
                    email_subject: DEFAULT_EMAIL_SUBJECT,
                    email_body: DEFAULT_EMAIL_BODY,
                    templates: templatesToSave,
                    recipients: rows.map((r) => ({
                        recipient_name: r.recipient_name,
                        recipient_email: r.recipient_email,
                        position: r.position || defaultPosition,
                        extra_data: r.extra_data || {},
                    })),
                }),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to issue certificate batch');

            router.push(`/admin/certificates/${data.batch.id}`);
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setIssuing(false);
        }
    };

    const uploadedDesignsCount = Object.values(templatesByPosition).filter((t) => t?.image_url).length;

    return (
        <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto', color: ADMIN_TOKENS.text }}>
            {/* Header */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <Link href="/admin/certificates" style={backBtnStyle}>
                        <ArrowLeft size={20} />
                    </Link>
                    <div>
                        <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 700 }}>New Certificate Batch</h1>
                        <p style={{ margin: '0.2rem 0 0', color: ADMIN_TOKENS.textMuted, fontSize: '0.88rem' }}>
                            QR Verification Base URL: <code>{getPublicSiteUrl()}/verify/...</code>
                        </p>
                    </div>
                </div>

                {/* Step Tabs */}
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                    {[
                        { num: 1, label: '1. Event Info' },
                        { num: 2, label: `2. Canva Designs (${uploadedDesignsCount})` },
                        { num: 3, label: `3. Recipients & Preflight (${rows.length})` },
                    ].map((s) => (
                        <button
                            key={s.num}
                            type="button"
                            onClick={() => setStep(s.num)}
                            style={{
                                padding: '0.48rem 0.88rem',
                                borderRadius: ADMIN_TOKENS.radiusControl,
                                border: step === s.num ? `1px solid ${ADMIN_TOKENS.accent}` : `1px solid ${ADMIN_TOKENS.borderStrong}`,
                                background: step === s.num ? ADMIN_TOKENS.accent : ADMIN_TOKENS.surface,
                                color: step === s.num ? ADMIN_TOKENS.accentText : ADMIN_TOKENS.textMuted,
                                fontWeight: 600,
                                fontSize: '0.84rem',
                                cursor: 'pointer',
                            }}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>
            </div>

            {message && (
                <div style={{
                    ...adminStatusBannerStyle(message.type === 'error' ? 'error' : 'success'),
                    marginBottom: '1.1rem',
                }}>
                    <AlertCircle size={17} color={message.type === 'error' ? ADMIN_TOKENS.danger : ADMIN_TOKENS.success} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{message.text}</span>
                </div>
            )}

            {/* Step 1: Event Details */}
            {step === 1 && (
                <div style={panelStyle}>
                    <h2 style={{ margin: '0 0 1rem', fontSize: '1.15rem' }}>Event &amp; Batch Details</h2>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
                        <div>
                            <label style={labelStyle}>Link to Existing Website Event (Optional)</label>
                            <select
                                value={eventId}
                                onChange={(e) => handleEventSelect(e.target.value)}
                                style={inputStyle}
                            >
                                <option value="">-- Standalone / Unlisted Event --</option>
                                {events.map((ev) => (
                                    <option key={ev.id} value={ev.id}>
                                        {ev.event_name} {ev.event_date ? `(${String(ev.event_date).slice(0, 10)})` : ''}
                                    </option>
                                ))}
                            </select>
                            <span style={hintStyle}>Works independently even if the event is not listed on the website.</span>
                        </div>

                        <div>
                            <label style={labelStyle}>Event / Occasion Title *</label>
                            <input
                                type="text"
                                value={eventTitle}
                                onChange={(e) => {
                                    const v = e.target.value;
                                    setEventTitle(v);
                                    if (!prefixManuallyEdited) {
                                        setCodePrefix(suggestPrefixClient(v, eventDate));
                                    }
                                }}
                                placeholder="e.g. HackScript 2026"
                                style={inputStyle}
                            />
                        </div>

                        <div>
                            <label style={labelStyle}>Event / Issue Date</label>
                            <input
                                type="date"
                                value={eventDate}
                                onChange={(e) => {
                                    setEventDate(e.target.value);
                                    if (!prefixManuallyEdited) {
                                        setCodePrefix(suggestPrefixClient(eventTitle, e.target.value));
                                    }
                                }}
                                style={inputStyle}
                            />
                        </div>

                        <div>
                            <label style={labelStyle}>Certificate ID Prefix</label>
                            <input
                                type="text"
                                value={codePrefix}
                                onChange={(e) => {
                                    setPrefixManuallyEdited(true);
                                    setCodePrefix(e.target.value.toUpperCase());
                                }}
                                placeholder="APSIT-IT-2026"
                                style={{ ...inputStyle, fontFamily: 'monospace' }}
                            />
                            <span style={hintStyle}>IDs look like <code>{codePrefix || 'APSIT-IT'}-7K9M3P</code></span>
                        </div>

                        <div>
                            <label style={labelStyle}>Issuing Body / Department</label>
                            <input
                                type="text"
                                value={issuerName}
                                onChange={(e) => setIssuerName(e.target.value)}
                                style={inputStyle}
                            />
                        </div>

                        <div>
                            <label style={labelStyle}>Allowed Download Formats</label>
                            <select
                                value={outputFormat}
                                onChange={(e) => setOutputFormat(e.target.value)}
                                style={inputStyle}
                            >
                                <option value="both">Both PNG &amp; PDF (Recommended)</option>
                                <option value="pdf">PDF Only</option>
                                <option value="png">PNG Only</option>
                            </select>
                        </div>

                        <div>
                            <label style={labelStyle}>Default Position (when CSV lacks position column)</label>
                            <select
                                value={defaultPosition}
                                onChange={(e) => setDefaultPosition(e.target.value)}
                                style={inputStyle}
                            >
                                {positions.map((p) => (
                                    <option key={p} value={p}>{p}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
                        <button
                            type="button"
                            onClick={() => {
                                if (!eventTitle.trim()) {
                                    setMessage({ type: 'error', text: 'Please enter an Event / Occasion Title first.' });
                                    return;
                                }
                                setMessage(null);
                                setStep(2);
                            }}
                            style={goldBtnStyle}
                        >
                            Next: Upload Canva Designs
                            <ArrowRight size={17} />
                        </button>
                    </div>
                </div>
            )}

            {/* Step 2: Visual Template Designer */}
            {step === 2 && (
                <div>
                    <TemplateDesigner
                        positions={positions}
                        onAddPosition={handleAddPosition}
                        templatesByPosition={templatesByPosition}
                        onChangeTemplates={setTemplatesByPosition}
                        eventDate={eventDate}
                        onMessage={setMessage}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.25rem' }}>
                        <button type="button" onClick={() => setStep(1)} style={secondaryBtnStyle}>
                            <ArrowLeft size={16} /> Back
                        </button>
                        <button type="button" onClick={() => setStep(3)} style={goldBtnStyle}>
                            Next: Import Recipients &amp; Validate
                            <ArrowRight size={17} />
                        </button>
                    </div>
                </div>
            )}

            {/* Step 3: Recipients & Preflight */}
            {step === 3 && (
                <div>
                    <div style={{ ...panelStyle, marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem', color: ADMIN_TOKENS.text }}>
                            <input
                                type="checkbox"
                                checked={requireEmailForValidation}
                                onChange={(e) => setRequireEmailForValidation(e.target.checked)}
                            />
                            Require valid email for every student (check this if you plan to email certificates)
                        </label>
                        <span style={{ fontSize: '0.82rem', color: ADMIN_TOKENS.textMuted }}>
                            Missing designs or invalid names block issuance until resolved.
                        </span>
                    </div>

                    <SpreadsheetImporter
                        rows={rows}
                        onChangeRows={setRows}
                        positions={positions}
                        defaultPosition={defaultPosition}
                        onAddPosition={handleAddPosition}
                        templatesByPosition={templatesByPosition}
                        requireEmail={requireEmailForValidation}
                        onOpenPreview={handleOpenSpotPreview}
                        onMessage={setMessage}
                    />

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                        <button type="button" onClick={() => setStep(2)} style={secondaryBtnStyle}>
                            <ArrowLeft size={16} /> Back to Designs
                        </button>

                        <button
                            type="button"
                            onClick={handleIssueBatch}
                            disabled={issuing || !preflight.canIssue}
                            style={{
                                ...goldBtnStyle,
                                opacity: issuing || !preflight.canIssue ? 0.55 : 1,
                                cursor: issuing || !preflight.canIssue ? 'not-allowed' : 'pointer',
                            }}
                        >
                            {issuing ? (
                                <>
                                    <Sparkles size={17} /> Issuing {rows.length} Certificates...
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 size={17} /> Issue {rows.length} Certificates Now
                                </>
                            )}
                        </button>
                    </div>
                </div>
            )}

            <CertificatePreviewModal
                open={previewOpen}
                onClose={() => setPreviewOpen(false)}
                samples={previewSamples}
                initialIndex={previewStartIdx}
                templatesByPosition={templatesByPosition}
                batch={{ event_title: eventTitle, event_date: eventDate, code_prefix: codePrefix }}
            />
        </div>
    );
}

export default function NewCertificateBatchPage() {
    return (
        <AdminLayout>
            <Suspense fallback={<div style={{ padding: '3rem', textAlign: 'center', color: ADMIN_TOKENS.textMuted }}>Loading certificate builder...</div>}>
                <NewBatchContent />
            </Suspense>
        </AdminLayout>
    );
}

const panelStyle = {
    ...adminCardStyle,
    padding: '1.35rem',
};
const labelStyle = { display: 'block', color: ADMIN_TOKENS.textMuted, fontSize: '0.84rem', fontWeight: 600, marginBottom: '0.35rem' };
const hintStyle = { display: 'block', color: ADMIN_TOKENS.textDim, fontSize: '0.76rem', marginTop: '0.25rem' };
const inputStyle = adminInputStyle;
const backBtnStyle = adminBackBtnStyle;
const goldBtnStyle = adminPrimaryBtnStyle;
const secondaryBtnStyle = adminSecondaryBtnStyle;
