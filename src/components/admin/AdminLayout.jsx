"use client";
import { AuthProvider } from '@/context/AuthContext';
import AdminHeader from '@/components/admin/AdminHeader';
import { ADMIN_TOKENS } from '@/components/admin/adminTheme';

export default function AdminLayout({ children }) {
    return (
        <AuthProvider>
            <div style={{
                minHeight: '100vh',
                background: ADMIN_TOKENS.bg,
                color: ADMIN_TOKENS.text,
            }}>
                <AdminHeader />
                <main>
                    {children}
                </main>
            </div>
        </AuthProvider>
    );
}
