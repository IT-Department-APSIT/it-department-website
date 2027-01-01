"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Mail, Lock, Eye, EyeOff, LogIn, AlertCircle } from 'lucide-react';
import {
    ADMIN_TOKENS,
    adminInputStyle,
    adminPrimaryBtnStyle,
    adminStatusBannerStyle,
} from '@/components/admin/adminTheme';

export default function AdminLoginPage() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const router = useRouter();
    const supabase = createClient();

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const { error: signInError } = await supabase.auth.signInWithPassword({
                email,
                password,
            });

            if (signInError) {
                setError(signInError.message);
                setLoading(false);
                return;
            }

            router.push('/admin');
            router.refresh();
        } catch {
            setError('An unexpected error occurred. Please try again.');
            setLoading(false);
        }
    };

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
            <div style={{
                width: '100%',
                maxWidth: '400px',
                background: ADMIN_TOKENS.surface,
                borderRadius: ADMIN_TOKENS.radiusCard,
                border: `1px solid ${ADMIN_TOKENS.border}`,
                padding: '2.25rem 2rem',
            }}>
                <div style={{ marginBottom: '1.75rem' }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600, color: ADMIN_TOKENS.accent, marginBottom: '0.35rem' }}>
                        IT Department, APSIT
                    </div>
                    <h1 style={{ fontSize: '1.6rem', fontWeight: 700, margin: '0 0 0.35rem' }}>
                        Admin sign in
                    </h1>
                    <p style={{ color: ADMIN_TOKENS.textMuted, fontSize: '0.9rem', margin: 0 }}>
                        Sign in to manage website content and certificates.
                    </p>
                </div>

                {error && (
                    <div style={{ ...adminStatusBannerStyle('error'), marginBottom: '1.25rem' }}>
                        <AlertCircle size={17} color={ADMIN_TOKENS.danger} style={{ flexShrink: 0, marginTop: 2 }} />
                        <span><strong style={{ color: ADMIN_TOKENS.danger }}>Error:</strong> {error}</span>
                    </div>
                )}

                <form onSubmit={handleLogin}>
                    <div style={{ marginBottom: '1.1rem' }}>
                        <label style={labelStyle}>Email address</label>
                        <div style={{ position: 'relative' }}>
                            <Mail
                                size={16}
                                color={ADMIN_TOKENS.textDim}
                                style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }}
                            />
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="admin@apsit.edu.in"
                                required
                                style={{ ...adminInputStyle, padding: '0.68rem 0.9rem 0.68rem 2.45rem' }}
                                onFocus={(e) => { e.target.style.borderColor = ADMIN_TOKENS.accent; }}
                                onBlur={(e) => { e.target.style.borderColor = ADMIN_TOKENS.borderStrong; }}
                            />
                        </div>
                    </div>

                    <div style={{ marginBottom: '1.65rem' }}>
                        <label style={labelStyle}>Password</label>
                        <div style={{ position: 'relative' }}>
                            <Lock
                                size={16}
                                color={ADMIN_TOKENS.textDim}
                                style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }}
                            />
                            <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                required
                                style={{ ...adminInputStyle, padding: '0.68rem 2.65rem 0.68rem 2.45rem' }}
                                onFocus={(e) => { e.target.style.borderColor = ADMIN_TOKENS.accent; }}
                                onBlur={(e) => { e.target.style.borderColor = ADMIN_TOKENS.borderStrong; }}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                style={{
                                    position: 'absolute',
                                    right: '0.75rem',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    padding: '0.2rem',
                                    color: ADMIN_TOKENS.textDim,
                                }}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                            >
                                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        style={{
                            ...adminPrimaryBtnStyle,
                            width: '100%',
                            padding: '0.75rem 1rem',
                            fontSize: '0.94rem',
                            opacity: loading ? 0.65 : 1,
                            cursor: loading ? 'not-allowed' : 'pointer',
                        }}
                    >
                        {loading ? (
                            <>
                                <div style={{
                                    width: '17px',
                                    height: '17px',
                                    border: '2px solid rgba(15, 23, 42, 0.28)',
                                    borderTopColor: ADMIN_TOKENS.accentText,
                                    borderRadius: '50%',
                                    animation: 'spin 0.8s linear infinite',
                                }} />
                                Signing in...
                            </>
                        ) : (
                            <>
                                <LogIn size={17} />
                                Sign in
                            </>
                        )}
                    </button>
                </form>

                <style jsx>{`
                    @keyframes spin {
                        to { transform: rotate(360deg); }
                    }
                `}</style>
            </div>
        </div>
    );
}

const labelStyle = {
    display: 'block',
    color: ADMIN_TOKENS.textMuted,
    fontSize: '0.84rem',
    fontWeight: 500,
    marginBottom: '0.4rem',
};
