"use client";
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { User, LogOut, ChevronDown, Users, Shield } from 'lucide-react';
import { ADMIN_TOKENS } from '@/components/admin/adminTheme';

export default function AdminHeader() {
    const { user, signOut, loading } = useAuth();
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const dropdownRef = useRef(null);
    const router = useRouter();

    useEffect(() => {
        function handleClickOutside(event) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setDropdownOpen(false);
            }
        }

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSignOut = async () => {
        await signOut();
        router.push('/admin/login');
        router.refresh();
    };

    if (loading) {
        return (
            <header style={{
                background: ADMIN_TOKENS.surface,
                borderBottom: `1px solid ${ADMIN_TOKENS.border}`,
                padding: '0.85rem 2rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
            }}>
                <div style={{ width: '140px', height: '22px', background: ADMIN_TOKENS.surfaceAlt, borderRadius: '4px' }} />
                <div style={{ width: '120px', height: '34px', background: ADMIN_TOKENS.surfaceAlt, borderRadius: ADMIN_TOKENS.radiusControl }} />
            </header>
        );
    }

    return (
        <header style={{
            background: ADMIN_TOKENS.surface,
            borderTop: `3px solid ${ADMIN_TOKENS.accent}`,
            borderBottom: `1px solid ${ADMIN_TOKENS.borderStrong}`,
            padding: '0.75rem 2rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            position: 'sticky',
            top: 0,
            zIndex: 100,
        }}>
            <Link
                href="/admin"
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                    textDecoration: 'none',
                    color: ADMIN_TOKENS.text,
                }}
            >
                <Shield size={20} color={ADMIN_TOKENS.accentHighlight} />
                <span style={{ fontSize: '1.05rem', fontWeight: 700, letterSpacing: '-0.01em' }}>
                    IT Department <span style={{ color: ADMIN_TOKENS.accent }}>Admin</span>
                </span>
            </Link>

            <div style={{ position: 'relative' }} ref={dropdownRef}>
                <button
                    type="button"
                    onClick={() => setDropdownOpen(!dropdownOpen)}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.6rem',
                        padding: '0.45rem 0.85rem',
                        background: ADMIN_TOKENS.surfaceAlt,
                        border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                        borderRadius: ADMIN_TOKENS.radiusControl,
                        color: ADMIN_TOKENS.text,
                        cursor: 'pointer',
                        transition: 'border-color 150ms ease, background-color 150ms ease',
                    }}
                    onMouseOver={(e) => {
                        e.currentTarget.style.borderColor = ADMIN_TOKENS.accent;
                    }}
                    onMouseOut={(e) => {
                        e.currentTarget.style.borderColor = ADMIN_TOKENS.borderStrong;
                    }}
                >
                    <User size={16} color={ADMIN_TOKENS.textMuted} />
                    <span style={{
                        fontSize: '0.875rem',
                        fontWeight: 500,
                        maxWidth: '180px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}>
                        {user?.email || 'Admin'}
                    </span>
                    <ChevronDown
                        size={15}
                        color={ADMIN_TOKENS.textMuted}
                        style={{
                            transition: 'transform 150ms ease',
                            transform: dropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        }}
                    />
                </button>

                {dropdownOpen && (
                    <div style={{
                        position: 'absolute',
                        top: 'calc(100% + 0.45rem)',
                        right: 0,
                        width: '235px',
                        background: ADMIN_TOKENS.surface,
                        border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                        borderRadius: ADMIN_TOKENS.radiusCard,
                        boxShadow: '0 6px 16px rgba(15, 23, 42, 0.1)',
                        overflow: 'hidden',
                    }}>
                        <div style={{
                            padding: '0.85rem 1rem',
                            borderBottom: `1px solid ${ADMIN_TOKENS.border}`,
                        }}>
                            <div style={{
                                color: ADMIN_TOKENS.textMuted,
                                fontSize: '0.78rem',
                                marginBottom: '0.2rem',
                            }}>
                                Signed in as
                            </div>
                            <div style={{
                                color: ADMIN_TOKENS.text,
                                fontSize: '0.88rem',
                                fontWeight: 500,
                                wordBreak: 'break-all',
                            }}>
                                {user?.email}
                            </div>
                        </div>

                        <div style={{ padding: '0.4rem' }}>
                            <Link
                                href="/admin/manage-admins"
                                onClick={() => setDropdownOpen(false)}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.65rem',
                                    padding: '0.6rem 0.75rem',
                                    color: ADMIN_TOKENS.text,
                                    textDecoration: 'none',
                                    borderRadius: ADMIN_TOKENS.radiusControl,
                                    fontSize: '0.88rem',
                                    transition: 'background-color 150ms ease',
                                }}
                                onMouseOver={(e) => {
                                    e.currentTarget.style.background = ADMIN_TOKENS.surfaceAlt;
                                }}
                                onMouseOut={(e) => {
                                    e.currentTarget.style.background = 'transparent';
                                }}
                            >
                                <Users size={16} color={ADMIN_TOKENS.textMuted} />
                                Manage Admins
                            </Link>
                        </div>

                        <div style={{
                            padding: '0.4rem',
                            borderTop: `1px solid ${ADMIN_TOKENS.border}`,
                        }}>
                            <button
                                type="button"
                                onClick={handleSignOut}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.65rem',
                                    width: '100%',
                                    padding: '0.6rem 0.75rem',
                                    background: 'transparent',
                                    border: 'none',
                                    color: ADMIN_TOKENS.danger,
                                    cursor: 'pointer',
                                    borderRadius: ADMIN_TOKENS.radiusControl,
                                    fontSize: '0.88rem',
                                    fontWeight: 500,
                                    transition: 'background-color 150ms ease',
                                }}
                                onMouseOver={(e) => {
                                    e.currentTarget.style.background = ADMIN_TOKENS.surfaceAlt;
                                }}
                                onMouseOut={(e) => {
                                    e.currentTarget.style.background = 'transparent';
                                }}
                            >
                                <LogOut size={16} />
                                Sign Out
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </header>
    );
}
