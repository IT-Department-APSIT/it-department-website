'use client';

import { useEffect, useRef, useState } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { renderCertificateToCanvas } from '@/lib/certificates/renderer';
import { ADMIN_TOKENS, adminIconBtnStyle, adminSecondaryBtnStyle } from '@/components/admin/adminTheme';

export default function CertificatePreviewModal({
    open,
    onClose,
    samples,
    initialIndex = 0,
    templatesByPosition,
    batch,
}) {
    const [index, setIndex] = useState(initialIndex);
    const [rendering, setRendering] = useState(false);
    const [errMsg, setErrMsg] = useState('');
    const canvasRef = useRef(null);

    useEffect(() => {
        setIndex(initialIndex);
    }, [initialIndex, open]);

    const current = samples[index] || null;

    useEffect(() => {
        if (!open || !current) return;
        let cancelled = false;

        async function draw() {
            setRendering(true);
            setErrMsg('');
            try {
                const template =
                    templatesByPosition[current.position] || Object.values(templatesByPosition)[0];
                if (!template?.image_url) {
                    throw new Error(`No Canva design uploaded for "${current.position}"`);
                }

                const rendered = await renderCertificateToCanvas({
                    template,
                    certificate: {
                        recipient_name: current.recipient_name || 'Sample Student',
                        position: current.position || 'Participation',
                        cert_code: current.cert_code || `${batch?.code_prefix || 'APSIT-IT'}-PREVIEW`,
                    },
                    batch,
                });

                if (cancelled || !canvasRef.current) return;
                const target = canvasRef.current;
                target.width = rendered.width;
                target.height = rendered.height;
                target.getContext('2d').drawImage(rendered, 0, 0);
            } catch (err) {
                if (!cancelled) setErrMsg(err.message);
            } finally {
                if (!cancelled) setRendering(false);
            }
        }

        draw();
        return () => {
            cancelled = true;
        };
    }, [open, current, templatesByPosition, batch]);

    if (!open || !current) return null;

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
                    maxWidth: '900px',
                    background: ADMIN_TOKENS.surface,
                    border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                    borderRadius: ADMIN_TOKENS.radiusCard,
                    padding: '1.25rem',
                    color: ADMIN_TOKENS.text,
                }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
                    <div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                            {current.recipient_name || 'Unnamed Recipient'} ({current.position})
                        </div>
                        <div style={{ fontSize: '0.82rem', color: ADMIN_TOKENS.textMuted, fontVariantNumeric: 'tabular-nums' }}>
                            Sample {index + 1} of {samples.length} {current.label ? `· ${current.label}` : ''}
                        </div>
                    </div>
                    <button type="button" onClick={onClose} style={adminIconBtnStyle} aria-label="Close preview">
                        <X size={18} />
                    </button>
                </div>

                {errMsg ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: ADMIN_TOKENS.danger }}>{errMsg}</div>
                ) : (
                    <div style={{
                        position: 'relative',
                        background: ADMIN_TOKENS.surfaceInput,
                        border: `1px solid ${ADMIN_TOKENS.border}`,
                        borderRadius: ADMIN_TOKENS.radiusControl,
                        overflow: 'hidden',
                    }}>
                        <canvas
                            ref={canvasRef}
                            style={{ width: '100%', height: 'auto', display: 'block', maxHeight: '70vh', objectFit: 'contain' }}
                        />
                        {rendering && (
                            <div style={{
                                position: 'absolute',
                                inset: 0,
                                background: 'rgba(15,23,42,0.65)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.9rem',
                            }}>
                                Rendering preview...
                            </div>
                        )}
                    </div>
                )}

                {samples.length > 1 && (
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', marginTop: '0.9rem' }}>
                        <button
                            type="button"
                            onClick={() => setIndex((i) => (i - 1 + samples.length) % samples.length)}
                            style={navBtnStyle}
                        >
                            <ChevronLeft size={16} /> Prev
                        </button>
                        <button
                            type="button"
                            onClick={() => setIndex((i) => (i + 1) % samples.length)}
                            style={navBtnStyle}
                        >
                            Next <ChevronRight size={16} />
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

const navBtnStyle = {
    ...adminSecondaryBtnStyle,
    padding: '0.45rem 0.9rem',
};
