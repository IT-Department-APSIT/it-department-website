'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';

export default function VerifySearchPage() {
    const [certCode, setCertCode] = useState('');
    const router = useRouter();

    const handleSubmit = (e) => {
        e.preventDefault();
        const trimmed = certCode.trim();
        if (!trimmed) return;
        router.push(`/verify/${encodeURIComponent(trimmed)}`);
    };

    return (
        <div style={{
            minHeight: 'calc(100vh - 160px)',
            background: '#f8fafc',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '6.5rem 1.25rem 3.5rem',
        }}>
            <div style={{
                width: '100%',
                maxWidth: '500px',
                background: '#ffffff',
                borderRadius: '10px',
                padding: '2rem',
                border: '1px solid #e2e8f0',
            }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#1a365d', marginBottom: '0.4rem' }}>
                    Department of Information Technology, APSIT
                </div>
                <h1 style={{ fontSize: '1.65rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.5rem' }}>
                    Verify a certificate
                </h1>
                <p style={{ color: '#475569', fontSize: '0.94rem', lineHeight: 1.55, margin: '0 0 1.5rem' }}>
                    Enter the certificate ID printed on the document or scan its QR code to confirm authenticity.
                </p>

                <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <input
                        type="text"
                        value={certCode}
                        onChange={(e) => setCertCode(e.target.value)}
                        placeholder="APSIT-IT-2026-7K9M3P"
                        required
                        style={{
                            flex: '1 1 240px',
                            padding: '0.7rem 0.9rem',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            color: '#0f172a',
                            fontSize: '0.94rem',
                            fontFamily: 'monospace',
                            outline: 'none',
                        }}
                    />
                    <button
                        type="submit"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.45rem',
                            padding: '0.7rem 1.25rem',
                            borderRadius: '6px',
                            background: '#1a365d',
                            color: '#ffffff',
                            fontWeight: 600,
                            fontSize: '0.92rem',
                            border: 'none',
                            cursor: 'pointer',
                        }}
                    >
                        <Search size={16} />
                        Verify
                    </button>
                </form>
            </div>
        </div>
    );
}
