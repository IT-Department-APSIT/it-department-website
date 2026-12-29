'use client';

import { useEffect, useRef, useState } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { renderCertificateToCanvas } from '@/lib/certificates/renderer';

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
                background: 'rgba(0,0,0,0.78)',
                backdropFilter: 'blur(4px)',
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
                    background: '#16213e',
                    border: '1px solid rgba(255,255,255,0.14)',
                    borderRadius: '16px',
                    padding: '1.25rem',
                    color: '#fff',
                }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
                    <div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                            {current.recipient_name || 'Unnamed Recipient'} ({current.position})
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.6)' }}>
                            Sample {index + 1} of {samples.length} {current.label ? `• ${current.label}` : ''}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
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
                        }}
                    >
                        <X size={18} />
                    </button>
                </div>

                {errMsg ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#fca5a5' }}>{errMsg}</div>
                ) : (
                    <div style={{ position: 'relative', background: '#0f172a', borderRadius: '10px', overflow: 'hidden' }}>
                        <canvas
                            ref={canvasRef}
                            style={{ width: '100%', height: 'auto', display: 'block', maxHeight: '70vh', objectFit: 'contain' }}
                        />
                        {rendering && (
                            <div style={{
                                position: 'absolute',
                                inset: 0,
                                background: 'rgba(15,23,42,0.55)',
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
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.45rem 0.9rem',
    borderRadius: '8px',
    border: '1px solid rgba(255,255,255,0.16)',
    background: 'rgba(255,255,255,0.08)',
    color: '#fff',
    cursor: 'pointer',
};
