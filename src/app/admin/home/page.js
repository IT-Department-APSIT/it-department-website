"use client";
import Link from 'next/link';
import { Image as ImageIcon, Trophy, Code, MessageSquareQuote, Images, ArrowLeft } from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import { ADMIN_TOKENS, adminBackBtnStyle } from '@/components/admin/adminTheme';

function HomeManagementContent() {
    const sections = [
        { name: 'Hero', description: 'Reorder or replace homepage hero slides', href: '/admin/home/hero', Icon: ImageIcon },
        { name: 'Hall of Fame', description: 'Manage student achievement spotlights', href: '/admin/home/hall-of-fame', Icon: Trophy },
        { name: 'Department Created Softwares', description: 'Showcase student and department software projects', href: '/admin/home/softwares', Icon: Code },
        { name: 'Testimonials', description: 'Manage alumni and student quotes', href: '/admin/home/testimonials', Icon: MessageSquareQuote },
        { name: 'Manage Gallery', description: 'Curate photos, videos, and event media imports', href: '/admin/home/manage-gallery', Icon: Images },
    ];

    return (
        <div style={{ padding: '2.5rem 2rem', maxWidth: '1160px', margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', marginBottom: '1.75rem' }}>
                <Link href="/admin" style={adminBackBtnStyle}>
                    <ArrowLeft size={18} />
                </Link>
                <h1 style={{ fontSize: '1.65rem', fontWeight: 700, margin: 0 }}>
                    Home management
                </h1>
            </div>

            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: '1.25rem',
            }}>
                {sections.map(({ name, description, href, Icon }) => (
                    <Link
                        key={name}
                        href={href}
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            minHeight: '150px',
                            gap: '0.5rem',
                            padding: '1.65rem',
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <Icon size={20} color={ADMIN_TOKENS.accentHighlight} />
                            <span style={{ fontSize: '1.08rem', fontWeight: 600 }}>{name}</span>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.86rem', color: ADMIN_TOKENS.textMuted, lineHeight: 1.45 }}>
                            {description}
                        </p>
                    </Link>
                ))}
            </div>
        </div>
    );
}

export default function AdminHomePage() {
    return (
        <AdminLayout>
            <HomeManagementContent />
        </AdminLayout>
    );
}
