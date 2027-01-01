/**
 * Shared design tokens and reusable inline styles for /admin pages.
 * Light Studio + APSIT Blue (#1a365d / #2c5282 / #3182ce) palette matching globals.css,
 * flat surfaces, hairline borders, and a 2-step radius scale (10px cards / 6px controls).
 */

export const ADMIN_TOKENS = {
    bg: '#edf2f7',
    surface: '#ffffff',
    surfaceAlt: '#f4f8fc',
    surfaceInput: '#ffffff',
    border: '#dbe4f0',
    borderStrong: '#cbd5e1',
    text: '#0f172a',
    textMuted: '#475569',
    textDim: '#64748b',
    accent: '#2c5282',
    accentHover: '#1a365d',
    accentHighlight: '#3182ce',
    accentSoft: '#ebf4ff',
    accentText: '#ffffff',
    accentWarm: '#c2410c',
    danger: '#dc2626',
    dangerSolid: '#dc2626',
    success: '#15803d',
    warning: '#b45309',
    info: '#2563eb',
    radiusCard: '10px',
    radiusControl: '6px',
};

export const adminCardStyle = {
    background: ADMIN_TOKENS.surface,
    border: `1px solid ${ADMIN_TOKENS.border}`,
    borderRadius: ADMIN_TOKENS.radiusCard,
    padding: '1.25rem',
};

export const adminInputStyle = {
    width: '100%',
    background: ADMIN_TOKENS.surfaceInput,
    border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
    borderRadius: ADMIN_TOKENS.radiusControl,
    color: ADMIN_TOKENS.text,
    padding: '0.5rem 0.75rem',
    fontSize: '0.875rem',
    outline: 'none',
    boxSizing: 'border-box',
    transition: 'border-color 150ms ease',
};

export const adminPrimaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.45rem',
    padding: '0.55rem 1rem',
    borderRadius: ADMIN_TOKENS.radiusControl,
    background: ADMIN_TOKENS.accent,
    color: ADMIN_TOKENS.accentText,
    fontWeight: 600,
    fontSize: '0.875rem',
    border: 'none',
    cursor: 'pointer',
    textDecoration: 'none',
    transition: 'background-color 150ms ease',
};

export const adminSecondaryBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.45rem',
    padding: '0.5rem 0.9rem',
    borderRadius: ADMIN_TOKENS.radiusControl,
    background: ADMIN_TOKENS.surface,
    border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
    color: ADMIN_TOKENS.text,
    fontWeight: 600,
    fontSize: '0.85rem',
    cursor: 'pointer',
    textDecoration: 'none',
    transition: 'background-color 150ms ease, border-color 150ms ease',
};

export const adminDangerBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.4rem',
    padding: '0.5rem 0.85rem',
    borderRadius: ADMIN_TOKENS.radiusControl,
    background: ADMIN_TOKENS.surface,
    border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
    color: ADMIN_TOKENS.danger,
    fontWeight: 600,
    fontSize: '0.84rem',
    cursor: 'pointer',
    textDecoration: 'none',
    transition: 'background-color 150ms ease, border-color 150ms ease',
};

export const adminIconBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '34px',
    height: '34px',
    borderRadius: ADMIN_TOKENS.radiusControl,
    background: ADMIN_TOKENS.surface,
    border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
    color: ADMIN_TOKENS.text,
    cursor: 'pointer',
    textDecoration: 'none',
    transition: 'background-color 150ms ease, border-color 150ms ease',
};

export const adminBackBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '38px',
    height: '38px',
    background: ADMIN_TOKENS.surface,
    border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
    borderRadius: ADMIN_TOKENS.radiusControl,
    color: ADMIN_TOKENS.text,
    textDecoration: 'none',
    transition: 'background-color 150ms ease, border-color 150ms ease',
};

export function adminStatusBannerStyle(type = 'info') {
    const accentColor =
        type === 'error'
            ? ADMIN_TOKENS.danger
            : type === 'success'
            ? ADMIN_TOKENS.success
            : type === 'warning'
            ? ADMIN_TOKENS.warning
            : ADMIN_TOKENS.info;

    return {
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.6rem',
        padding: '0.75rem 1rem',
        borderRadius: ADMIN_TOKENS.radiusControl,
        background: ADMIN_TOKENS.surface,
        border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
        borderLeft: `3px solid ${accentColor}`,
        color: ADMIN_TOKENS.text,
        fontSize: '0.86rem',
        lineHeight: 1.5,
    };
}
