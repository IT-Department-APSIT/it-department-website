"use client";
import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import AdminLayout from '@/components/admin/AdminLayout';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { ADMIN_TOKENS, adminBackBtnStyle, adminCardStyle } from '@/components/admin/adminTheme';

function ManageAdminsContent() {
    const { loading } = useAuth();
    const [admins, setAdmins] = useState([]);
    const [loadingAdmins, setLoadingAdmins] = useState(true);

    useEffect(() => {
        async function fetchAdmins() {
            try {
                const response = await fetch('/api/admin/users');
                const data = await response.json();

                if (response.ok) {
                    setAdmins(data.admins || []);
                }
            } catch (error) {
                console.error('Error fetching admins:', error);
            }
            setLoadingAdmins(false);
        }

        fetchAdmins();
    }, []);

    if (loading || loadingAdmins) {
        return (
            <div style={{
                minHeight: 'calc(100vh - 70px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            }}>
                <div style={{
                    width: '32px',
                    height: '32px',
                    border: `3px solid ${ADMIN_TOKENS.border}`,
                    borderTopColor: ADMIN_TOKENS.accent,
                    borderRadius: '50%',
                    animation: 'spin 0.8s linear infinite',
                }} />
                <style jsx>{`
                    @keyframes spin {
                        to { transform: rotate(360deg); }
                    }
                `}</style>
            </div>
        );
    }

    return (
        <div style={{ padding: '2rem', maxWidth: '780px', margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', marginBottom: '1.75rem' }}>
                <Link href="/admin" style={adminBackBtnStyle}>
                    <ArrowLeft size={18} />
                </Link>
                <div>
                    <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>
                        Admin accounts
                    </h1>
                    <p style={{ color: ADMIN_TOKENS.textMuted, fontSize: '0.88rem', margin: '0.2rem 0 0', fontVariantNumeric: 'tabular-nums' }}>
                        {admins.length} admin{admins.length !== 1 ? 's' : ''} with access
                    </p>
                </div>
            </div>

            <div style={{ ...adminCardStyle, padding: 0, overflow: 'hidden' }}>
                <div style={{
                    padding: '0.85rem 1.25rem',
                    background: ADMIN_TOKENS.surfaceAlt,
                    borderBottom: `1px solid ${ADMIN_TOKENS.border}`,
                    color: ADMIN_TOKENS.textMuted,
                    fontSize: '0.82rem',
                    fontWeight: 600,
                }}>
                    Email address
                </div>

                {admins.map((adminUser, index) => (
                    <div
                        key={adminUser.id}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '1rem',
                            padding: '0.9rem 1.25rem',
                            borderBottom: index < admins.length - 1 ? `1px solid ${ADMIN_TOKENS.border}` : 'none',
                            fontSize: '0.94rem',
                            fontWeight: 500,
                            wordBreak: 'break-all',
                        }}
                    >
                        <span>{adminUser.email}</span>
                        {adminUser.created_at && (
                            <span style={{ color: ADMIN_TOKENS.textDim, fontSize: '0.8rem', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                                Added {new Date(adminUser.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </span>
                        )}
                    </div>
                ))}

                {admins.length === 0 && (
                    <div style={{ padding: '2.5rem', textAlign: 'center', color: ADMIN_TOKENS.textMuted }}>
                        No admins found.
                    </div>
                )}
            </div>
        </div>
    );
}

export default function ManageAdminsPage() {
    return (
        <AdminLayout>
            <ManageAdminsContent />
        </AdminLayout>
    );
}
