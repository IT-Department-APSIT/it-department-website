"use client";
import Link from 'next/link';
import { ShieldX, Home, ArrowLeft } from 'lucide-react';
import {
    ADMIN_TOKENS,
    adminCardStyle,
    adminPrimaryBtnStyle,
    adminSecondaryBtnStyle,
} from '@/components/admin/adminTheme';

export default function UnauthorizedPage() {
    return (
        <div style={{
            minHeight: '100vh',
            background: ADMIN_TOKENS.bg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem',
            color: ADMIN_TOKENS.text,
        }}>
            <div style={{ ...adminCardStyle, maxWidth: '440px', width: '100%', padding: '2rem' }}>
                <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    color: ADMIN_TOKENS.danger,
                    fontWeight: 600,
                    fontSize: '0.9rem',
                    marginBottom: '0.5rem',
                }}>
                    <ShieldX size={18} />
                    Unauthorized
                </div>

                <h1 style={{ fontSize: '1.6rem', fontWeight: 700, margin: '0 0 0.65rem' }}>
                    Access denied
                </h1>

                <p style={{
                    color: ADMIN_TOKENS.textMuted,
                    fontSize: '0.94rem',
                    lineHeight: 1.6,
                    margin: '0 0 1.5rem',
                }}>
                    You don&apos;t have permission to access the admin panel. Contact an administrator if you believe this is an error.
                </p>

                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <Link href="/" style={adminPrimaryBtnStyle}>
                        <Home size={16} />
                        Go to homepage
                    </Link>

                    <Link href="/admin/login" style={adminSecondaryBtnStyle}>
                        <ArrowLeft size={16} />
                        Back to login
                    </Link>
                </div>
            </div>
        </div>
    );
}
