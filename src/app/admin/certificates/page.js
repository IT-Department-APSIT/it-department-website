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
import {
    ADMIN_TOKENS,
    adminBackBtnStyle,
    adminCardStyle,
    adminDangerBtnStyle,
    adminInputStyle,
    adminPrimaryBtnStyle,
    adminSecondaryBtnStyle,
    adminStatusBannerStyle,
} from '@/components/admin/adminTheme';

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
        <div style={{ padding: '2rem', maxWidth: '1150px', margin: '0 auto', color: ADMIN_TOKENS.text }}>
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
                        <p style={{ margin: '0.2rem 0 0', color: ADMIN_TOKENS.textMuted, fontSize: '0.92rem' }}>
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
                    ...adminStatusBannerStyle(message.type === 'error' ? 'error' : 'success'),
                    marginBottom: '1rem',
                }}>
                    <span>
                        <strong style={{ color: message.type === 'error' ? ADMIN_TOKENS.danger : ADMIN_TOKENS.success }}>
                            {message.type === 'error' ? 'Error:' : 'Done:'}
                        </strong>{' '}
                        {message.text}
                    </span>
                </div>
            )}

            {/* Search */}
            <div style={{ marginBottom: '1.25rem', maxWidth: '380px', position: 'relative' }}>
                <Search size={16} color={ADMIN_TOKENS.textDim} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search past batches by event or prefix..."
                    style={{ ...adminInputStyle, paddingLeft: '2.3rem' }}
                />
            </div>

            {/* Batches List */}
            {loading ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: ADMIN_TOKENS.textMuted }}>
                    Loading certificate batches...
                </div>
            ) : filtered.length === 0 ? (
                <div style={{
                    ...adminCardStyle,
                    padding: '3rem 1.5rem',
                    textAlign: 'center',
                    borderStyle: 'dashed',
                }}>
                    <Award size={36} color={ADMIN_TOKENS.textDim} style={{ marginBottom: '0.65rem' }} />
                    <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.15rem' }}>No Certificate Batches Yet</h2>
                    <p style={{ color: ADMIN_TOKENS.textMuted, marginBottom: '1.25rem', fontSize: '0.9rem' }}>
                        Upload your Canva templates and Google Form CSV/Excel sheet to generate your first batch.
                    </p>
                    <Link href="/admin/certificates/new" style={goldBtnStyle}>
                        <Plus size={16} />
                        Create First Batch
                    </Link>
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '1.1rem' }}>
                    {filtered.map((b) => (
                        <div
                            key={b.id}
                            style={{
                                ...adminCardStyle,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.8rem',
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                                <div>
                                    <div style={{ fontSize: '0.76rem', color: ADMIN_TOKENS.accent, fontFamily: 'monospace', fontWeight: 700 }}>
                                        {b.code_prefix}
                                    </div>
                                    <h3 style={{ margin: '0.15rem 0 0', fontSize: '1.08rem', fontWeight: 700 }}>
                                        {b.event_title}
                                    </h3>
                                    <div style={{ fontSize: '0.8rem', color: ADMIN_TOKENS.textMuted, marginTop: '0.2rem' }}>
                                        {b.event_date ? new Date(b.event_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date specified'} · {(b.output_format || 'both').toUpperCase()}
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => handleDeleteBatch(b)}
                                    title="Delete batch"
                                    style={{ ...adminDangerBtnStyle, padding: '0.38rem 0.5rem' }}
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>

                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums' }}>
                                <span style={{ color: ADMIN_TOKENS.text, fontWeight: 600 }}>
                                    {b.stats?.total || 0} total
                                </span>
                                <span style={{ color: ADMIN_TOKENS.textMuted }}>
                                    · {b.stats?.email_sent || 0} emailed
                                </span>
                                {b.stats?.needs_reissue > 0 && (
                                    <StatFlag label={`${b.stats.needs_reissue} reissue`} color={ADMIN_TOKENS.warning} />
                                )}
                                {b.stats?.email_failed > 0 && (
                                    <StatFlag label={`${b.stats.email_failed} failed`} color={ADMIN_TOKENS.danger} />
                                )}
                                {b.stats?.revoked > 0 && (
                                    <StatFlag label={`${b.stats.revoked} revoked`} color={ADMIN_TOKENS.danger} />
                                )}
                            </div>

                            <Link
                                href={`/admin/certificates/${b.id}`}
                                style={{ ...adminSecondaryBtnStyle, marginTop: 'auto' }}
                            >
                                <RefreshCw size={14} />
                                Manage, ZIP, Email &amp; Reissue
                            </Link>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function StatFlag({ label, color }) {
    return (
        <span style={{
            padding: '0.15rem 0.48rem',
            borderRadius: ADMIN_TOKENS.radiusControl,
            background: ADMIN_TOKENS.surfaceAlt,
            border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
            color,
            fontSize: '0.75rem',
            fontWeight: 600,
        }}>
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

const backBtnStyle = adminBackBtnStyle;
const goldBtnStyle = adminPrimaryBtnStyle;
const secondaryBtnStyle = adminSecondaryBtnStyle;
const warningBannerStyle = {
    ...adminStatusBannerStyle('warning'),
};
