'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
    CheckCircle2,
    XCircle,
    Download,
    Copy,
    Check,
    Award,
    Calendar,
    Building2,
    ShieldCheck,
    Search,
    RefreshCw,
} from 'lucide-react';
import {
    renderCertificateToCanvas,
    canvasToPngBlob,
    canvasToPdfBytes,
    buildCertificateFilename,
    triggerBlobDownload,
} from '@/lib/certificates/renderer';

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
                <div style={cardStyle}>
                    <div style={{
                        width: 68,
                        height: 68,
                        borderRadius: '50%',
                        background: '#fee2e2',
                        color: '#dc2626',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 1.25rem',
                    }}>
                        <XCircle size={36} />
                    </div>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 700, color: '#0f172a', textAlign: 'center', marginBottom: '0.5rem' }}>
                        Certificate Not Found
                    </h1>
                    <p style={{ color: '#475569', textAlign: 'center', marginBottom: '1.5rem' }}>
                        No certificate matching ID <strong>{requestedCode}</strong> exists in the IT Department registry.
                        Please check the ID and try again.
                    </p>
                    <div style={{ textAlign: 'center' }}>
                        <Link href="/verify" style={primaryBtnStyle}>
                            <Search size={18} />
                            Verify Another Certificate
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div style={pageWrapStyle}>
            <div style={{ width: '100%', maxWidth: '960px', margin: '0 auto' }}>
                {/* Status Banner */}
                <div style={{
                    ...cardStyle,
                    borderTop: `6px solid ${isRevoked ? '#dc2626' : '#16a34a'}`,
                    marginBottom: '1.5rem',
                }}>
                    <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        paddingBottom: '1.25rem',
                        borderBottom: '1px solid #e2e8f0',
                        marginBottom: '1.5rem',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
                            <div style={{
                                width: 52,
                                height: 52,
                                borderRadius: '14px',
                                background: isRevoked ? '#fee2e2' : '#dcfce7',
                                color: isRevoked ? '#dc2626' : '#16a34a',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                            }}>
                                {isRevoked ? <XCircle size={30} /> : <CheckCircle2 size={30} />}
                            </div>
                            <div>
                                <div style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    letterSpacing: '0.06em',
                                    textTransform: 'uppercase',
                                    color: isRevoked ? '#b91c1c' : '#15803d',
                                }}>
                                    <ShieldCheck size={15} />
                                    {isRevoked ? 'Certificate Revoked' : 'Official Verified Certificate'}
                                </div>
                                <h1 style={{ fontSize: '1.65rem', fontWeight: 700, color: '#0f172a', margin: '0.15rem 0 0' }}>
                                    {cert.recipient_name}
                                </h1>
                            </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            {cert.version > 1 && (
                                <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem',
                                    padding: '0.35rem 0.75rem',
                                    borderRadius: '999px',
                                    background: '#eff6ff',
                                    color: '#1d4ed8',
                                    fontSize: '0.8rem',
                                    fontWeight: 600,
                                }}>
                                    <RefreshCw size={13} />
                                    Updated (v{cert.version})
                                </span>
                            )}
                            <button
                                type="button"
                                onClick={handleCopyId}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                    padding: '0.45rem 0.85rem',
                                    borderRadius: '10px',
                                    border: '1px solid #cbd5e1',
                                    background: '#f8fafc',
                                    color: '#0f172a',
                                    fontFamily: 'monospace',
                                    fontSize: '0.88rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                {cert.cert_code}
                                {copied ? <Check size={15} color="#16a34a" /> : <Copy size={15} color="#64748b" />}
                            </button>
                        </div>
                    </div>

                    {isRevoked && (
                        <div style={{
                            padding: '1rem 1.25rem',
                            borderRadius: '12px',
                            background: '#fef2f2',
                            border: '1px solid #fecaca',
                            color: '#991b1b',
                            marginBottom: '1.25rem',
                            fontSize: '0.95rem',
                        }}>
                            <strong>This certificate is no longer valid.</strong>
                            {cert.revoked_reason && <> Reason: {cert.revoked_reason}</>}
                            {cert.revoked_at && <> (Revoked on {formatDate(cert.revoked_at)})</>}
                        </div>
                    )}

                    {/* Verified Metadata Grid */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                        gap: '1rem',
                    }}>
                        <DetailBox icon={<Award size={18} color="#1a365d" />} label="Event / Occasion" value={batch?.event_title || 'Department Event'} />
                        <DetailBox icon={<ShieldCheck size={18} color="#b45309" />} label="Position / Award" value={cert.position} />
                        <DetailBox icon={<Calendar size={18} color="#0369a1" />} label="Event Date" value={formatDate(batch?.event_date || cert.issued_at)} />
                        <DetailBox icon={<Building2 size={18} color="#15803d" />} label="Issued By" value={batch?.issuer_name || 'Department of Information Technology, APSIT'} />
                    </div>

                    {/* Download Actions */}
                    {isValid && template?.image_url && (
                        <div style={{
                            marginTop: '1.5rem',
                            paddingTop: '1.25rem',
                            borderTop: '1px solid #e2e8f0',
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '1rem',
                        }}>
                            <span style={{ color: '#475569', fontSize: '0.9rem' }}>
                                Need a copy? Download your verified certificate directly:
                            </span>
                            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                                {(batch?.output_format === 'png' || batch?.output_format === 'both' || !batch?.output_format) && (
                                    <button
                                        type="button"
                                        onClick={handleDownloadPng}
                                        disabled={rendering || !renderedCanvas || Boolean(downloading)}
                                        style={secondaryBtnStyle}
                                    >
                                        <Download size={17} />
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
                                        <Download size={17} />
                                        {downloading === 'pdf' ? 'Preparing PDF...' : 'Download PDF'}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Live Certificate Preview */}
                {isValid && template?.image_url && (
                    <div style={cardStyle}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <h2 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#0f172a', margin: 0 }}>
                                Certificate Preview
                            </h2>
                            {rendering && (
                                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Rendering high-res certificate...</span>
                            )}
                        </div>
                        {renderError ? (
                            <p style={{ color: '#dc2626', fontSize: '0.9rem' }}>{renderError}</p>
                        ) : (
                            <div style={{
                                borderRadius: '12px',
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
                    </div>
                )}

                <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
                    <Link href="/verify" style={{ color: '#1a365d', fontWeight: 600, fontSize: '0.9rem', textDecoration: 'none' }}>
                        ← Verify another Certificate ID
                    </Link>
                </div>
            </div>
        </div>
    );
}

function DetailBox({ icon, label, value }) {
    return (
        <div style={{
            padding: '0.9rem 1rem',
            borderRadius: '12px',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#64748b', fontSize: '0.78rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>
                {icon}
                {label}
            </div>
            <div style={{ color: '#0f172a', fontWeight: 600, fontSize: '0.98rem', wordBreak: 'break-word' }}>
                {value}
            </div>
        </div>
    );
}

const pageWrapStyle = {
    minHeight: 'calc(100vh - 160px)',
    background: '#f1f5f9',
    padding: '6.5rem 1.25rem 3.5rem',
};

const cardStyle = {
    background: '#ffffff',
    borderRadius: '18px',
    padding: '1.75rem',
    boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
    border: '1px solid #e2e8f0',
};

const primaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.65rem 1.25rem',
    borderRadius: '10px',
    background: '#1a365d',
    color: '#ffffff',
    fontWeight: 600,
    fontSize: '0.92rem',
    border: 'none',
    cursor: 'pointer',
    textDecoration: 'none',
};

const secondaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.65rem 1.25rem',
    borderRadius: '10px',
    background: '#ffffff',
    color: '#1a365d',
    fontWeight: 600,
    fontSize: '0.92rem',
    border: '1px solid #cbd5e1',
    cursor: 'pointer',
    textDecoration: 'none',
};
