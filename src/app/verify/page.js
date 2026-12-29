'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Search } from 'lucide-react';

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
            background: '#f1f5f9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '6.5rem 1.25rem 3.5rem',
        }}>
            <div style={{
                width: '100%',
                maxWidth: '520px',
                background: '#ffffff',
                borderRadius: '20px',
                padding: '2.25rem',
                boxShadow: '0 12px 35px rgba(15, 23, 42, 0.08)',
                border: '1px solid #e2e8f0',
                textAlign: 'center',
            }}>
                <div style={{
                    width: 64,
                    height: 64,
                    borderRadius: '16px',
                    background: '#eff6ff',
                    color: '#1a365d',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 1.25rem',
                }}>
                    <ShieldCheck size={34} />
                </div>

                <h1 style={{ fontSize: '1.65rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem' }}>
                    Verify a Certificate
                </h1>
                <p style={{ color: '#475569', fontSize: '0.95rem', marginBottom: '1.75rem' }}>
                    Enter the Certificate ID printed on the certificate (or scan its QR code) to verify authenticity with the IT Department, APSIT.
                </p>

                <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <input
                        type="text"
                        value={certCode}
                        onChange={(e) => setCertCode(e.target.value)}
                        placeholder="e.g. APSIT-IT-2026-7K9M3P"
                        required
                        style={{
                            flex: '1 1 240px',
                            padding: '0.85rem 1rem',
                            borderRadius: '10px',
                            border: '1px solid #cbd5e1',
                            fontSize: '0.98rem',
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
                            padding: '0.85rem 1.35rem',
                            borderRadius: '10px',
                            background: '#1a365d',
                            color: '#ffffff',
                            fontWeight: 600,
                            border: 'none',
                            cursor: 'pointer',
                        }}
                    >
                        <Search size={18} />
                        Verify
                    </button>
                </form>
            </div>
        </div>
    );
}
