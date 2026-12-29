/**
 * Gmail REST API mailer using OAuth2 (https://www.googleapis.com/auth/gmail.send).
 * Never requires or stores the account's login password or full-mailbox scope.
 */

let cachedToken = {
    accessToken: null,
    expiresAt: 0,
};

function getEnvTrimmed(key) {
    return String(process.env[key] || '').trim();
}

export function isGmailConfigured() {
    return Boolean(
        getEnvTrimmed('GMAIL_CLIENT_ID') &&
        getEnvTrimmed('GMAIL_CLIENT_SECRET') &&
        getEnvTrimmed('GMAIL_REFRESH_TOKEN') &&
        getEnvTrimmed('GMAIL_SENDER_EMAIL')
    );
}

export function getGmailConfigSummary() {
    const senderEmail = getEnvTrimmed('GMAIL_SENDER_EMAIL') || null;
    return {
        configured: isGmailConfigured(),
        senderEmail,
        senderName: getEnvTrimmed('GMAIL_SENDER_NAME') || 'IT Department, APSIT',
        replyTo: getEnvTrimmed('GMAIL_REPLY_TO') || senderEmail,
    };
}

async function getAccessToken() {
    const now = Date.now();
    if (cachedToken.accessToken && cachedToken.expiresAt - 60_000 > now) {
        return cachedToken.accessToken;
    }

    const clientId = getEnvTrimmed('GMAIL_CLIENT_ID');
    const clientSecret = getEnvTrimmed('GMAIL_CLIENT_SECRET');
    const refreshToken = getEnvTrimmed('GMAIL_REFRESH_TOKEN');

    if (!clientId || !clientSecret || !refreshToken) {
        throw new Error(
            'Gmail OAuth2 credentials are not configured. Set GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, and GMAIL_SENDER_EMAIL in environment variables.'
        );
    }

    const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        cache: 'no-store',
        body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: refreshToken,
            grant_type: 'refresh_token',
        }),
    });

    const rawText = await res.text();
    let data = {};
    try {
        data = JSON.parse(rawText);
    } catch {
        data = { error_description: rawText };
    }
    if (!res.ok || !data.access_token) {
        const reason = data.error_description || data.error || `Token request failed (${res.status})`;
        throw new Error(`Gmail OAuth Error: ${reason}`);
    }

    cachedToken = {
        accessToken: data.access_token,
        expiresAt: now + (Number(data.expires_in) || 3600) * 1000,
    };

    return cachedToken.accessToken;
}

function encodeSubjectUTF8(subject) {
    return `=?UTF-8?B?${Buffer.from(subject, 'utf-8').toString('base64')}?=`;
}

function toBase64Url(bufferOrString) {
    const buf = Buffer.isBuffer(bufferOrString)
        ? bufferOrString
        : Buffer.from(bufferOrString, 'utf-8');
    return buf
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

function chunkBase64(base64Str, lineLength = 76) {
    const lines = [];
    for (let i = 0; i < base64Str.length; i += lineLength) {
        lines.push(base64Str.slice(i, i + lineLength));
    }
    return lines.join('\r\n');
}

function buildMimeMessage({
    fromName,
    fromEmail,
    replyTo,
    to,
    subject,
    html,
    text,
    attachments = [],
}) {
    const cleanTo = String(to).replace(/[\r\n]/g, '').trim();
    const safeName = String(fromName || 'IT Department, APSIT').replace(/["\r\n]/g, '');
    const fromHeader = `"${safeName}" <${fromEmail}>`;

    const headers = [
        `From: ${fromHeader}`,
        `To: ${cleanTo}`,
        `Subject: ${encodeSubjectUTF8(subject)}`,
        ...(replyTo ? [`Reply-To: ${replyTo}`] : []),
        'MIME-Version: 1.0',
    ];

    const altBoundary = `alt_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const mixedBoundary = `mix_${Date.now()}_${Math.random().toString(36).slice(2)}`;

    const alternativePart = [
        `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
        '',
        `--${altBoundary}`,
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: base64',
        '',
        chunkBase64(Buffer.from(text || '', 'utf-8').toString('base64')),
        '',
        `--${altBoundary}`,
        'Content-Type: text/html; charset="UTF-8"',
        'Content-Transfer-Encoding: base64',
        '',
        chunkBase64(Buffer.from(html || '', 'utf-8').toString('base64')),
        '',
        `--${altBoundary}--`,
    ].join('\r\n');

    if (!attachments || attachments.length === 0) {
        return [...headers, alternativePart].join('\r\n');
    }

    const parts = [
        ...headers,
        `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
        '',
        `--${mixedBoundary}`,
        alternativePart,
    ];

    for (const att of attachments) {
        const safeFilename = String(att.filename || 'certificate.pdf').replace(/["\r\n]/g, '');
        const cleanBase64 = String(att.contentBase64 || '').replace(/\s+/g, '');
        parts.push(
            `--${mixedBoundary}`,
            `Content-Type: ${att.mimeType || 'application/octet-stream'}; name="${safeFilename}"`,
            'Content-Transfer-Encoding: base64',
            `Content-Disposition: attachment; filename="${safeFilename}"`,
            '',
            chunkBase64(cleanBase64)
        );
    }

    parts.push(`--${mixedBoundary}--`);
    return parts.join('\r\n');
}

/**
 * Send one email via Gmail REST API.
 */
export async function sendGmailMessage({ to, subject, html, text, attachments = [] }) {
    const senderEmail = getEnvTrimmed('GMAIL_SENDER_EMAIL');
    const senderName = getEnvTrimmed('GMAIL_SENDER_NAME') || 'IT Department, APSIT';
    const replyTo = getEnvTrimmed('GMAIL_REPLY_TO') || senderEmail;

    if (!senderEmail) {
        throw new Error('GMAIL_SENDER_EMAIL is not configured');
    }

    const accessToken = await getAccessToken();
    const rawMime = buildMimeMessage({
        fromName: senderName,
        fromEmail: senderEmail,
        replyTo,
        to,
        subject,
        html,
        text,
        attachments,
    });

    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            raw: toBase64Url(rawMime),
        }),
    });

    const rawRespText = await response.text();
    let result = {};
    try {
        result = JSON.parse(rawRespText);
    } catch {
        result = { error: { message: rawRespText } };
    }
    if (!response.ok) {
        const msg = result?.error?.message || `Gmail API returned ${response.status}`;
        throw new Error(msg);
    }

    return result;
}
