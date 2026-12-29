'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
    ArrowLeft,
    Plus,
    Award,
    Mail,
    AlertTriangle,
    RefreshCw,
    Trash2,
    ExternalLink,
    ShieldCheck,
    Search,
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import { getPublicSiteUrl } from '@/lib/certificates/constants';

function CertificatesHubContent() {
    const [batches, setBatches] = useState([]);
    const [gmail, setGmail] = useState(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [message, setMessage] = useState(null);

    const siteUrl = getPublicSiteUrl();
    const isLocalUrl = siteUrl.includes('localhost') || siteUrl.includes('127.0.0.1');

    useEffect(() => {
        fetchBatches();
    }, []);

    const fetchBatches = async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/admin/certificates/batches');
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to load batches');
            setBatches(data.batches || []);
            setGmail(data.gmail || null);
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteBatch = async (batch) => {
        if (!confirm(`Delete batch "${batch.event_title}" and all ${batch.stats?.total || 0} certificates in it? This cannot be undone.`)) {
            return;
        }
        try {
            const res = await fetch(`/api/admin/certificates/batches/${batch.id}`, {
                method: 'DELETE',
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Delete failed');
            setBatches((prev) => prev.filter((b) => b.id !== batch.id));
            setMessage({ type: 'success', text: `Deleted batch "${batch.event_title}".` });
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        }
    };

    const filtered = batches.filter((b) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
            b.event_title.toLowerCase().includes(q) ||
            (b.code_prefix || '').toLowerCase().includes(q)
        );
    });

    return (
        <div style={{ padding: '2rem', maxWidth: '1150px', margin: '0 auto', color: '#fff' }}>
            {/* Header */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <Link href="/admin" style={backBtnStyle}>
                        <ArrowLeft size={20} />
                    </Link>
                    <div>
                        <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 700 }}>
                            Certificate Generator
                        </h1>
                        <p style={{ margin: '0.2rem 0 0', color: 'rgba(255,255,255,0.6)', fontSize: '0.92rem' }}>
                            Create, preview, verify, export ZIPs, email, and selectively reissue certificates
                        </p>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <Link href="/verify" target="_blank" style={secondaryBtnStyle}>
                        <ShieldCheck size={16} />
                        Public Verification Portal
                        <ExternalLink size={14} />
                    </Link>
                    <Link href="/admin/certificates/new" style={goldBtnStyle}>
                        <Plus size={18} />
                        New Certificate Batch
                    </Link>
                </div>
            </div>

            {/* Environment Status Warnings */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1.25rem' }}>
                {isLocalUrl && (
                    <div style={warningBannerStyle}>
                        <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                        <span>
                            QR verification URL currently uses <code>{siteUrl}</code>. Before issuing real event certificates, set <code>NEXT_PUBLIC_SITE_URL</code> to your permanent live website domain so printed QR codes stay valid everywhere.
                        </span>
                    </div>
                )}
                {gmail && !gmail.configured && (
                    <div style={warningBannerStyle}>
                        <Mail size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                        <span>
                            Gmail OAuth2 sending is not configured yet (ZIP downloads &amp; verification still work). Set <code>GMAIL_CLIENT_ID</code>, <code>GMAIL_CLIENT_SECRET</code>, <code>GMAIL_REFRESH_TOKEN</code>, and <code>GMAIL_SENDER_EMAIL</code> in <code>.env.local</code> to enable automated emails.
                        </span>
                    </div>
                )}
            </div>

            {message && (
                <div style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '10px',
                    marginBottom: '1rem',
                    background: message.type === 'error' ? 'rgba(239,68,68,0.2)' : 'rgba(34,197,94,0.18)',
                    color: message.type === 'error' ? '#fecaca' : '#bbf7d0',
                }}>
                    {message.text}
                </div>
            )}

            {/* Search */}
            <div style={{ marginBottom: '1.25rem', maxWidth: '380px', position: 'relative' }}>
                <Search size={16} color="rgba(255,255,255,0.45)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search past batches by event or prefix..."
                    style={{
                        width: '100%',
                        padding: '0.6rem 0.9rem 0.6rem 2.3rem',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.14)',
                        background: 'rgba(255,255,255,0.06)',
                        color: '#fff',
                        boxSizing: 'border-box',
                    }}
                />
            </div>

            {/* Batches List */}
            {loading ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: 'rgba(255,255,255,0.6)' }}>
                    Loading certificate batches...
                </div>
            ) : filtered.length === 0 ? (
                <div style={{
                    padding: '3.5rem 1.5rem',
                    textAlign: 'center',
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px dashed rgba(255,255,255,0.15)',
                    borderRadius: '16px',
                }}>
                    <Award size={44} color="#fbbf24" style={{ marginBottom: '0.75rem' }} />
                    <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.2rem' }}>No Certificate Batches Yet</h2>
                    <p style={{ color: 'rgba(255,255,255,0.6)', marginBottom: '1.25rem' }}>
                        Upload your Canva templates and Google Form CSV/Excel sheet to generate your first batch.
                    </p>
                    <Link href="/admin/certificates/new" style={goldBtnStyle}>
                        <Plus size={17} />
                        Create First Batch
                    </Link>
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '1.25rem' }}>
                    {filtered.map((b) => (
                        <div
                            key={b.id}
                            style={{
                                background: 'rgba(255,255,255,0.05)',
                                border: '1px solid rgba(255,255,255,0.1)',
                                borderRadius: '16px',
                                padding: '1.35rem',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.85rem',
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                                <div>
                                    <div style={{ fontSize: '0.76rem', color: '#fbbf24', fontWeight: 700, fontFamily: 'monospace' }}>
                                        {b.code_prefix}
                                    </div>
                                    <h3 style={{ margin: '0.15rem 0 0', fontSize: '1.1rem', fontWeight: 700 }}>
                                        {b.event_title}
                                    </h3>
                                    <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.55)', marginTop: '0.2rem' }}>
                                        {b.event_date ? new Date(b.event_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date specified'} • Format: {(b.output_format || 'both').toUpperCase()}
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => handleDeleteBatch(b)}
                                    title="Delete batch"
                                    style={{
                                        padding: '0.4rem',
                                        borderRadius: '8px',
                                        background: 'rgba(239,68,68,0.12)',
                                        border: '1px solid rgba(239,68,68,0.25)',
                                        color: '#fca5a5',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <Trash2 size={15} />
                                </button>
                            </div>

                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', fontSize: '0.76rem' }}>
                                <StatPill label={`${b.stats?.total || 0} Total`} bg="rgba(255,255,255,0.1)" color="#fff" />
                                <StatPill label={`${b.stats?.email_sent || 0} Emailed`} bg="rgba(34,197,94,0.18)" color="#86efac" />
                                {b.stats?.needs_reissue > 0 && (
                                    <StatPill label={`${b.stats.needs_reissue} Needs Reissue`} bg="rgba(251,191,36,0.2)" color="#fbbf24" />
                                )}
                                {b.stats?.email_failed > 0 && (
                                    <StatPill label={`${b.stats.email_failed} Email Failed`} bg="rgba(239,68,68,0.2)" color="#fca5a5" />
                                )}
                                {b.stats?.revoked > 0 && (
                                    <StatPill label={`${b.stats.revoked} Revoked`} bg="rgba(239,68,68,0.2)" color="#fca5a5" />
                                )}
                            </div>

                            <Link
                                href={`/admin/certificates/${b.id}`}
                                style={{
                                    marginTop: 'auto',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '0.45rem',
                                    padding: '0.6rem',
                                    borderRadius: '10px',
                                    background: 'rgba(255,255,255,0.08)',
                                    border: '1px solid rgba(255,255,255,0.14)',
                                    color: '#fff',
                                    textDecoration: 'none',
                                    fontWeight: 600,
                                    fontSize: '0.88rem',
                                }}
                            >
                                <RefreshCw size={15} />
                                Manage, ZIP, Email &amp; Reissue
                            </Link>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function StatPill({ label, bg, color }) {
    return (
        <span style={{ padding: '0.25rem 0.6rem', borderRadius: '999px', background: bg, color, fontWeight: 600 }}>
            {label}
        </span>
    );
}

export default function AdminCertificatesPage() {
    return (
        <AdminLayout>
            <CertificatesHubContent />
        </AdminLayout>
    );
}

const backBtnStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '40px',
    height: '40px',
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: '10px',
    color: '#fff',
    textDecoration: 'none',
};

const goldBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.6rem 1.1rem',
    borderRadius: '10px',
    background: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
    color: '#0f172a',
    fontWeight: 700,
    fontSize: '0.88rem',
    textDecoration: 'none',
};

const secondaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.6rem 1rem',
    borderRadius: '10px',
    background: 'rgba(255,255,255,0.08)',
    border: '1px solid rgba(255,255,255,0.16)',
    color: '#fff',
    fontWeight: 600,
    fontSize: '0.88rem',
    textDecoration: 'none',
};

const warningBannerStyle = {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '0.6rem',
    padding: '0.75rem 1rem',
    borderRadius: '10px',
    background: 'rgba(245,158,11,0.14)',
    border: '1px solid rgba(245,158,11,0.35)',
    color: '#fde68a',
    fontSize: '0.84rem',
};
