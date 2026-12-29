'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
    CheckCircle2,
    XCircle,
    Download,
    Copy,
    Check,
    Search,
    Building2,
    Flag,
    Calendar,
} from 'lucide-react';
import {
    renderCertificateToCanvas,
    canvasToPngBlob,
    canvasToPdfBytes,
    buildCertificateFilename,
    triggerBlobDownload,
} from '@/lib/certificates/renderer';

function PedestalIcon({ size = 15, color = 'currentColor' }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={{ flexShrink: 0 }}
        >
            <rect x="2" y="13" width="6" height="8" rx="1" />
            <rect x="9" y="7" width="6" height="14" rx="1" />
            <rect x="16" y="16" width="6" height="5" rx="1" />
        </svg>
    );
}

export default function VerifyCertificateClient({ data, requestedCode }) {
    const canvasRef = useRef(null);
    const [renderedCanvas, setRenderedCanvas] = useState(null);
    const [rendering, setRendering] = useState(false);
    const [downloading, setDownloading] = useState('');
    const [copied, setCopied] = useState(false);
    const [renderError, setRenderError] = useState('');

    const cert = data?.certificate;
    const batch = data?.batch;
    const template = data?.template;
    const isRevoked = cert?.status === 'revoked';
    const isValid = Boolean(cert && !isRevoked);

    useEffect(() => {
        let cancelled = false;

        async function renderPreview() {
            if (!isValid || !template?.image_url || !cert) return;
            setRendering(true);
            setRenderError('');
            try {
                const canvas = await renderCertificateToCanvas({
                    template,
                    certificate: cert,
                    batch,
                });
                if (cancelled) return;
                setRenderedCanvas(canvas);
                if (canvasRef.current) {
                    const target = canvasRef.current;
                    target.width = canvas.width;
                    target.height = canvas.height;
                    const ctx = target.getContext('2d');
                    ctx.clearRect(0, 0, target.width, target.height);
                    ctx.drawImage(canvas, 0, 0);
                }
            } catch (err) {
                if (!cancelled) {
                    console.error('Preview render failed:', err);
                    setRenderError('Preview could not be rendered right now.');
                }
            } finally {
                if (!cancelled) setRendering(false);
            }
        }

        renderPreview();
        return () => {
            cancelled = true;
        };
    }, [isValid, template, cert, batch]);

    const handleDownloadPng = async () => {
        if (!renderedCanvas || !cert) return;
        setDownloading('png');
        try {
            const blob = await canvasToPngBlob(renderedCanvas);
            triggerBlobDownload(blob, buildCertificateFilename(cert, 'png'));
        } finally {
            setDownloading('');
        }
    };

    const handleDownloadPdf = async () => {
        if (!renderedCanvas || !cert) return;
        setDownloading('pdf');
        try {
            const pdfBytes = await canvasToPdfBytes(renderedCanvas);
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            triggerBlobDownload(blob, buildCertificateFilename(cert, 'pdf'));
        } finally {
            setDownloading('');
        }
    };

    const handleCopyId = async () => {
        if (!cert?.cert_code) return;
        await navigator.clipboard.writeText(cert.cert_code);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return 'N/A';
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return dateStr;
        return d.toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });
    };

    if (!data) {
        return (
            <div style={pageWrapStyle}>
                <div style={{ ...cardStyle, maxWidth: '520px', margin: '0 auto', padding: '2rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#b91c1c', fontWeight: 600, fontSize: '0.92rem', marginBottom: '0.5rem' }}>
                        <XCircle size={19} />
                        Not found in registry
                    </div>
                    <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.5rem' }}>
                        Certificate not found
                    </h1>
                    <p style={{ color: '#475569', lineHeight: 1.55, margin: '0 0 1.5rem' }}>
                        No certificate matching ID <code style={{ fontFamily: 'monospace', color: '#0f172a' }}>{requestedCode}</code> exists in the IT Department registry.
                    </p>
                    <Link href="/verify" style={primaryBtnStyle}>
                        <Search size={16} />
                        Verify another certificate
                    </Link>
                </div>
            </div>
        );
    }

    const issuerLabel = batch?.issuer_name || 'Department of Information Technology, APSIT';

    return (
        <div style={pageWrapStyle}>
            <div style={{ width: '100%', maxWidth: '920px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Verification Credential Card */}
                <section style={{ ...cardStyle, padding: '1.75rem' }}>
                    {/* Top Status + Copyable Cert ID Row */}
                    <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        marginBottom: '0.75rem',
                    }}>
                        <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            fontSize: '0.88rem',
                            fontWeight: 600,
                            color: isRevoked ? '#b91c1c' : '#15803d',
                        }}>
                            {isRevoked ? <XCircle size={17} /> : <CheckCircle2 size={17} />}
                            <span>{isRevoked ? 'Certificate revoked' : 'Verified certificate'}</span>
                            {cert.version > 1 && (
                                <span style={{ color: '#64748b', fontWeight: 500, fontSize: '0.82rem' }}>
                                    · Updated v{cert.version}
                                </span>
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={handleCopyId}
                            title="Copy certificate ID"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.45rem',
                                padding: '0.35rem 0.7rem',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                background: '#f8fafc',
                                color: '#1a365d',
                                fontFamily: 'monospace',
                                fontSize: '0.84rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                            }}
                        >
                            {cert.cert_code}
                            {copied ? <Check size={14} color="#15803d" /> : <Copy size={14} color="#64748b" />}
                        </button>
                    </div>

                    {/* Recipient Name + Compact Issuer Line */}
                    <div style={{ marginBottom: '1.35rem' }}>
                        <h1 style={{ fontSize: '2rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.4rem', lineHeight: 1.2 }}>
                            {cert.recipient_name}
                        </h1>
                        <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            fontSize: '0.88rem',
                            color: '#475569',
                        }}>
                            <Building2 size={15} color="#2c5282" style={{ flexShrink: 0 }} />
                            <span>
                                Issued by <strong style={{ color: '#0f172a', fontWeight: 600 }}>{issuerLabel}</strong>
                            </span>
                        </div>
                    </div>

                    {isRevoked && (
                        <div style={{
                            marginBottom: '1.35rem',
                            padding: '0.85rem 1rem',
                            borderRadius: '6px',
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderLeft: '3px solid #dc2626',
                            color: '#0f172a',
                            fontSize: '0.92rem',
                            lineHeight: 1.5,
                        }}>
                            <strong style={{ color: '#b91c1c' }}>Revoked:</strong> This certificate is no longer valid.
                            {cert.revoked_reason && <> Reason: {cert.revoked_reason}.</>}
                            {cert.revoked_at && <> (Revoked on {formatDate(cert.revoked_at)})</>}
                        </div>
                    )}

                    {/* Structured 3-Column Event Summary Band */}
                    <dl style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                        gap: '1px',
                        background: '#e2e8f0',
                        border: '1px solid #e2e8f0',
                        borderRadius: '6px',
                        overflow: 'hidden',
                        margin: 0,
                    }}>
                        <div style={summaryCellStyle}>
                            <dt style={summaryLabelStyle}>
                                <Flag size={14} color="#2c5282" />
                                Event
                            </dt>
                            <dd style={summaryValueStyle}>{batch?.event_title || 'Department Event'}</dd>
                        </div>
                        <div style={summaryCellStyle}>
                            <dt style={summaryLabelStyle}>
                                <PedestalIcon size={15} color="#2c5282" />
                                Position
                            </dt>
                            <dd style={{ ...summaryValueStyle, color: '#2c5282' }}>{cert.position}</dd>
                        </div>
                        <div style={summaryCellStyle}>
                            <dt style={summaryLabelStyle}>
                                <Calendar size={14} color="#2c5282" />
                                Event Date
                            </dt>
                            <dd style={{ ...summaryValueStyle, fontVariantNumeric: 'tabular-nums' }}>
                                {formatDate(batch?.event_date || cert.issued_at)}
                            </dd>
                        </div>
                    </dl>

                    {/* Download Actions */}
                    {isValid && template?.image_url && (
                        <div style={{
                            marginTop: '1.35rem',
                            paddingTop: '1.15rem',
                            borderTop: '1px solid #e2e8f0',
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.85rem',
                        }}>
                            <div style={{ color: '#0f172a', fontWeight: 600, fontSize: '0.92rem' }}>
                                Download your verified copy
                            </div>
                            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                                {(batch?.output_format === 'png' || batch?.output_format === 'both' || !batch?.output_format) && (
                                    <button
                                        type="button"
                                        onClick={handleDownloadPng}
                                        disabled={rendering || !renderedCanvas || Boolean(downloading)}
                                        style={secondaryBtnStyle}
                                    >
                                        <Download size={16} />
                                        {downloading === 'png' ? 'Preparing PNG...' : 'Download PNG'}
                                    </button>
                                )}
                                {(batch?.output_format === 'pdf' || batch?.output_format === 'both' || !batch?.output_format) && (
                                    <button
                                        type="button"
                                        onClick={handleDownloadPdf}
                                        disabled={rendering || !renderedCanvas || Boolean(downloading)}
                                        style={primaryBtnStyle}
                                    >
                                        <Download size={16} />
                                        {downloading === 'pdf' ? 'Preparing PDF...' : 'Download PDF'}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </section>

                {/* Certificate Preview */}
                {isValid && template?.image_url && (
                    <section style={{ ...cardStyle, padding: '1.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
                            <h2 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#0f172a', margin: 0 }}>
                                Certificate preview
                            </h2>
                            {rendering && (
                                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Rendering...</span>
                            )}
                        </div>
                        {renderError ? (
                            <p style={{ color: '#b91c1c', fontSize: '0.9rem', margin: 0 }}>{renderError}</p>
                        ) : (
                            <div style={{
                                borderRadius: '6px',
                                overflow: 'hidden',
                                border: '1px solid #e2e8f0',
                                background: '#f8fafc',
                                display: 'flex',
                                justifyContent: 'center',
                            }}>
                                <canvas
                                    ref={canvasRef}
                                    style={{
                                        width: '100%',
                                        height: 'auto',
                                        display: 'block',
                                        maxHeight: '720px',
                                        objectFit: 'contain',
                                    }}
                                />
                            </div>
                        )}
                    </section>
                )}

                <div style={{ textAlign: 'center' }}>
                    <Link href="/verify" style={{ color: '#1a365d', fontWeight: 600, fontSize: '0.9rem', textDecoration: 'none' }}>
                        ← Verify another certificate
                    </Link>
                </div>
            </div>
        </div>
    );
}

const pageWrapStyle = {
    minHeight: 'calc(100vh - 160px)',
    background: '#f3f5f8',
    padding: '6.5rem 1.25rem 3.5rem',
};

const cardStyle = {
    background: '#ffffff',
    borderRadius: '10px',
    border: '1px solid #cbd5e1',
};

const summaryCellStyle = {
    background: '#f8fafc',
    padding: '0.95rem 1.15rem',
    margin: 0,
};

const summaryLabelStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: '0.4rem',
    color: '#64748b',
    fontSize: '0.8rem',
    fontWeight: 600,
    marginBottom: '0.35rem',
};

const summaryValueStyle = {
    margin: 0,
    color: '#0f172a',
    fontWeight: 700,
    fontSize: '1.02rem',
    wordBreak: 'break-word',
};

const primaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.6rem 1.15rem',
    borderRadius: '6px',
    background: '#2c5282',
    color: '#ffffff',
    fontWeight: 600,
    fontSize: '0.9rem',
    border: 'none',
    cursor: 'pointer',
    textDecoration: 'none',
};

const secondaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.6rem 1.15rem',
    borderRadius: '6px',
    background: '#ffffff',
    color: '#0f172a',
    fontWeight: 600,
    fontSize: '0.9rem',
    border: '1px solid #cbd5e1',
    cursor: 'pointer',
    textDecoration: 'none',
};
