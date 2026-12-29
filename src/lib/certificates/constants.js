/**
 * Shared constants, built-in fonts, default layouts, and helpers for certificates.
 */

export const CERTIFICATE_FONTS = [
    { label: 'Playfair Display (Serif)', value: 'Playfair Display' },
    { label: 'Poppins (Modern Sans)', value: 'Poppins' },
    { label: 'Inter (Clean Sans)', value: 'Inter' },
    { label: 'Montserrat (Geometric)', value: 'Montserrat' },
    { label: 'Cinzel (Classic Formal)', value: 'Cinzel' },
    { label: 'Dancing Script (Script)', value: 'Dancing Script' },
    { label: 'Great Vibes (Calligraphy)', value: 'Great Vibes' },
    { label: 'Georgia (System Serif)', value: 'Georgia' },
];

export const GOOGLE_FONTS_CSS_URL =
    'https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=Dancing+Script:wght@500;600;700&family=Great+Vibes&family=Inter:wght@400;500;600;700&family=Montserrat:wght@500;600;700&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500;1,600;1,700&family=Poppins:wght@400;500;600;700&display=swap';

export const DEFAULT_POSITIONS = [
    'Participation',
    'Winner',
    '1st Runner-Up',
    '2nd Runner-Up',
];

export const DEFAULT_LAYOUT_CONFIG = {
    nameBox: {
        enabled: true,
        label: 'Recipient Name',
        x: 18,
        y: 44,
        w: 64,
        h: 10,
        align: 'center',
        fontFamily: 'Playfair Display',
        fontWeight: '700',
        italic: false,
        color: '#1e293b',
        fontSize: 64,
        autoShrink: true,
        minFontSize: 22,
    },
    qrBox: {
        enabled: true,
        label: 'QR Code',
        x: 80,
        y: 72,
        w: 12,
        h: 16,
        bgColor: '#ffffff',
        fgColor: '#000000',
        padding: 8,
    },
    idBox: {
        enabled: true,
        label: 'Certificate ID',
        x: 72,
        y: 89,
        w: 24,
        h: 4.5,
        align: 'center',
        fontFamily: 'Inter',
        fontWeight: '600',
        italic: false,
        color: '#334155',
        fontSize: 18,
        prefix: 'ID: ',
    },
    positionBox: {
        enabled: false,
        label: 'Position / Award',
        x: 32,
        y: 56,
        w: 36,
        h: 6,
        align: 'center',
        fontFamily: 'Poppins',
        fontWeight: '600',
        italic: false,
        color: '#b45309',
        fontSize: 28,
    },
    dateBox: {
        enabled: false,
        label: 'Event Date',
        x: 8,
        y: 82,
        w: 26,
        h: 5,
        align: 'left',
        fontFamily: 'Inter',
        fontWeight: '500',
        italic: false,
        color: '#475569',
        fontSize: 20,
    },
};

export function cloneDefaultLayout() {
    return JSON.parse(JSON.stringify(DEFAULT_LAYOUT_CONFIG));
}

export const DEFAULT_EMAIL_SUBJECT = 'Congratulations! Your Certificate for {{event}} — {{position}}';

export const DEFAULT_EMAIL_BODY = `Dear {{name}},

Congratulations and thank you for participating in {{event}} organized by the Department of Information Technology, A.P. Shah Institute of Technology!

Your official certificate ({{position}}) has been issued.
Certificate ID: {{cert_id}}

You can verify and download your certificate (PNG & PDF) anytime using the link below:
{{verify_url}}

Warm regards,
Department of Information Technology
A.P. Shah Institute of Technology, Thane`;

export function getPublicSiteUrl() {
    const envUrl = process.env.NEXT_PUBLIC_SITE_URL;
    if (envUrl && envUrl.trim()) {
        return envUrl.trim().replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
        return window.location.origin.replace(/\/+$/, '');
    }
    return 'http://localhost:3000';
}

export function buildVerifyUrl(certCode, baseUrl) {
    const base = (baseUrl || getPublicSiteUrl()).replace(/\/+$/, '');
    return `${base}/verify/${encodeURIComponent(certCode)}`;
}
