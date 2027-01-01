"use client";
import Link from 'next/link';
import { Home, Calendar, Award, Info, Users, ArrowRight } from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_TOKENS } from '@/components/admin/adminTheme';

function AdminDashboardContent() {
    const { admin, loading } = useAuth();

    const sections = [
        {
            name: 'Home',
            description: 'Manage homepage hero slides, Hall of Fame spotlights, department software showcase, testimonials, and media gallery.',
            href: '/admin/home',
            Icon: Home,
        },
        {
            name: 'Events',
            description: 'Create and edit department event listings, posters, venues, registration links, and event media galleries.',
            href: '/admin/events',
            Icon: Calendar,
        },
        {
            name: 'Certificates',
            description: 'Design Canva certificate layouts, import student lists, run preflight checks, export ZIPs, email, and reissue.',
            href: '/admin/certificates',
            Icon: Award,
        },
        {
            name: 'About',
            description: 'Update IT Department overview details and manage faculty profile listings.',
            href: '/admin/about',
            Icon: Info,
        },
        {
            name: 'ITSA',
            description: 'Manage Information Technology Students Association content and updates.',
            href: '/admin/itsa',
            Icon: Users,
        },
    ];

    if (loading) {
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
        <div style={{ padding: '2.75rem 2rem', maxWidth: '1200px', margin: '0 auto' }}>
            <div style={{ marginBottom: '2rem' }}>
                <h1 style={{ fontSize: '1.9rem', fontWeight: 700, margin: '0 0 0.4rem', color: ADMIN_TOKENS.text }}>
                    {admin?.name ? `Dashboard — ${admin.name}` : 'Admin Dashboard'}
                </h1>
                <p style={{ color: ADMIN_TOKENS.textMuted, fontSize: '0.96rem', margin: 0 }}>
                    Select a section to manage website content or issue department certificates.
                </p>
            </div>

            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))',
                gap: '1.35rem',
            }}>
                {sections.map(({ name, description, href, Icon }) => (
                    <Link
                        key={name}
                        href={href}
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            minHeight: '175px',
                            padding: '1.75rem',
                            background: ADMIN_TOKENS.surface,
                            borderRadius: ADMIN_TOKENS.radiusCard,
                            border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                            textDecoration: 'none',
                            color: ADMIN_TOKENS.text,
                            transition: 'background-color 150ms ease, border-color 150ms ease',
                        }}
                        onMouseOver={(e) => {
                            e.currentTarget.style.background = ADMIN_TOKENS.surfaceAlt;
                            e.currentTarget.style.borderColor = ADMIN_TOKENS.accentHighlight;
                        }}
                        onMouseOut={(e) => {
                            e.currentTarget.style.background = ADMIN_TOKENS.surface;
                            e.currentTarget.style.borderColor = ADMIN_TOKENS.borderStrong;
                        }}
                    >
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.65rem' }}>
                                <Icon size={22} color={ADMIN_TOKENS.accentHighlight} />
                                <span style={{ fontSize: '1.22rem', fontWeight: 700 }}>{name}</span>
                            </div>
                            <p style={{ margin: 0, fontSize: '0.92rem', color: ADMIN_TOKENS.textMuted, lineHeight: 1.55 }}>
                                {description}
                            </p>
                        </div>

                        <div style={{
                            marginTop: '1.25rem',
                            paddingTop: '0.85rem',
                            borderTop: `1px solid ${ADMIN_TOKENS.border}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: '0.86rem',
                            fontWeight: 600,
                            color: ADMIN_TOKENS.accent,
                        }}>
                            <span>Open {name}</span>
                            <ArrowRight size={15} color={ADMIN_TOKENS.accentHighlight} />
                        </div>
                    </Link>
                ))}
            </div>
        </div>
    );
}

export default function AdminPage() {
    return (
        <AdminLayout>
            <AdminDashboardContent />
        </AdminLayout>
    );
}
