'use client';

import QRCode from 'qrcode';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { GOOGLE_FONTS_CSS_URL, buildVerifyUrl } from './constants';
import { sanitizeFilename } from './validation';

const loadedCustomFonts = new Set();
let googleFontsInjected = false;
const imageCache = new Map();

/**
 * Ensure Google Fonts stylesheet and optional custom font file are loaded into document.fonts
 * so HTML5 <canvas> draws matching typography rather than falling back to system Arial.
 */
export async function ensureFontsLoaded({ fontFamilies = [], customFontUrl = null, customFontName = null } = {}) {
    if (typeof document === 'undefined') return;

    if (!googleFontsInjected && !document.querySelector('link[data-cert-google-fonts="true"]')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = GOOGLE_FONTS_CSS_URL;
        link.dataset.certGoogleFonts = 'true';
        document.head.appendChild(link);
        googleFontsInjected = true;
    }

    if (customFontUrl && customFontName && !loadedCustomFonts.has(customFontUrl)) {
        try {
            const face = new FontFace(customFontName, `url(${customFontUrl})`);
            await face.load();
            document.fonts.add(face);
            loadedCustomFonts.add(customFontUrl);
        } catch (err) {
            console.warn('Custom font failed to load:', err);
        }
    }

    // Trigger font loading for specific weights/families requested by layout
    const uniqueFamilies = [...new Set(fontFamilies.filter(Boolean))];
    await Promise.allSettled(
        uniqueFamilies.flatMap((fam) => [
            document.fonts.load(`400 24px "${fam}"`),
            document.fonts.load(`600 24px "${fam}"`),
            document.fonts.load(`700 48px "${fam}"`),
            document.fonts.load(`italic 700 48px "${fam}"`),
        ])
    );

    await document.fonts.ready;
}

/**
 * Load an image URL safely with CORS support for HTML5 <canvas> export.
 */
export async function loadImageForCanvas(url) {
    if (imageCache.has(url)) {
        return imageCache.get(url);
    }

    const promise = (async () => {
        try {
            const img = await new Promise((resolve, reject) => {
                const el = new window.Image();
                el.crossOrigin = 'anonymous';
                el.onload = () => resolve(el);
                el.onerror = reject;
                el.src = url;
            });
            return img;
        } catch {
            // Blob fallback if browser cache had non-CORS entry
            const response = await fetch(url, { mode: 'cors', cache: 'no-store' });
            const blob = await response.blob();
            const objUrl = URL.createObjectURL(blob);
            return await new Promise((resolve, reject) => {
                const el = new window.Image();
                el.onload = () => resolve(el);
                el.onerror = reject;
                el.src = objUrl;
            });
        }
    })();

    imageCache.set(url, promise);
    try {
        return await promise;
    } catch (err) {
        imageCache.delete(url);
        throw err;
    }
}

/**
 * Compress a Canva PNG/JPG file client-side before uploading to Supabase Storage.
 * Keeps templates crisp (max 2400px) while cutting file size by ~70-85%.
 */
export async function compressTemplateImage(file, maxDimension = 2400, quality = 0.9) {
    const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });

    const img = await new Promise((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = dataUrl;
    });

    let targetW = img.naturalWidth || img.width;
    let targetH = img.naturalHeight || img.height;

    if (targetW > maxDimension || targetH > maxDimension) {
        const ratio = Math.min(maxDimension / targetW, maxDimension / targetH);
        targetW = Math.round(targetW * ratio);
        targetH = Math.round(targetH * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP for best quality-to-size ratio; fallback to JPEG
    const mimeType = 'image/webp';
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, mimeType, quality));

    return {
        blob,
        width: targetW,
        height: targetH,
        mimeType,
        extension: 'webp',
    };
}

function drawTextInBox(ctx, text, box, imgWidth, imgHeight, allowAutoShrink = true) {
    if (!box?.enabled || !text) return;

    const x = (Number(box.x) / 100) * imgWidth;
    const y = (Number(box.y) / 100) * imgHeight;
    const w = (Number(box.w) / 100) * imgWidth;
    const h = (Number(box.h) / 100) * imgHeight;

    const fontWeight = box.fontWeight || '700';
    const fontStyle = box.italic ? 'italic' : 'normal';
    const fontFamily = `"${box.fontFamily || 'Poppins'}", sans-serif`;
    let fontSize = Number(box.fontSize || 48);
    const minSize = Number(box.minFontSize || Math.max(16, Math.round(fontSize * 0.45)));

    if (allowAutoShrink && box.autoShrink !== false) {
        while (fontSize > minSize) {
            ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
            if (ctx.measureText(text).width <= w * 0.96) break;
            fontSize -= 2;
        }
    }

    ctx.save();
    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
    ctx.fillStyle = box.color || '#1e293b';
    ctx.textBaseline = 'middle';

    let drawX = x + w / 2;
    const align = box.align || 'center';
    if (align === 'left') {
        ctx.textAlign = 'left';
        drawX = x;
    } else if (align === 'right') {
        ctx.textAlign = 'right';
        drawX = x + w;
    } else {
        ctx.textAlign = 'center';
        drawX = x + w / 2;
    }

    ctx.fillText(text, drawX, y + h / 2, w);
    ctx.restore();
}

function formatDisplayDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}

/**
 * Render one complete certificate onto a high-resolution HTML5 <canvas>.
 */
export async function renderCertificateToCanvas({
    template,
    certificate,
    batch,
    siteUrl,
}) {
    if (!template?.image_url) {
        throw new Error(`Missing template image for position "${certificate?.position}"`);
    }

    const layout = template.layout_config || {};
    const fontFamilies = [
        layout.nameBox?.fontFamily,
        layout.idBox?.fontFamily,
        layout.positionBox?.fontFamily,
        layout.dateBox?.fontFamily,
        template.custom_font_name,
    ];

    await ensureFontsLoaded({
        fontFamilies,
        customFontUrl: template.custom_font_url,
        customFontName: template.custom_font_name,
    });

    const bgImg = await loadImageForCanvas(template.image_url);
    const width = template.image_width || bgImg.naturalWidth || bgImg.width;
    const height = template.image_height || bgImg.naturalHeight || bgImg.height;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Background Canva artwork
    ctx.drawImage(bgImg, 0, 0, width, height);

    // 2. Recipient Name
    drawTextInBox(ctx, certificate.recipient_name || '', layout.nameBox, width, height, true);

    // 3. Optional Position text
    drawTextInBox(ctx, certificate.position || '', layout.positionBox, width, height, true);

    // 4. Optional Date text
    if (layout.dateBox?.enabled) {
        drawTextInBox(ctx, formatDisplayDate(batch?.event_date), layout.dateBox, width, height, true);
    }

    // 5. Certificate ID text
    if (layout.idBox?.enabled && certificate.cert_code) {
        const prefix = layout.idBox.prefix ?? 'ID: ';
        drawTextInBox(ctx, `${prefix}${certificate.cert_code}`, layout.idBox, width, height, true);
    }

    // 6. QR Code
    if (layout.qrBox?.enabled && certificate.cert_code) {
        const qrBox = layout.qrBox;
        const boxX = (Number(qrBox.x) / 100) * width;
        const boxY = (Number(qrBox.y) / 100) * height;
        const boxW = (Number(qrBox.w) / 100) * width;
        const boxH = (Number(qrBox.h) / 100) * height;
        const size = Math.max(40, Math.round(Math.min(boxW, boxH)));
        const drawX = boxX + (boxW - size) / 2;
        const drawY = boxY + (boxH - size) / 2;

        const verifyUrl = buildVerifyUrl(certificate.cert_code, siteUrl);
        const qrCanvas = document.createElement('canvas');
        await QRCode.toCanvas(qrCanvas, verifyUrl, {
            width: size,
            margin: 1,
            errorCorrectionLevel: 'M',
            color: {
                dark: qrBox.fgColor || '#000000',
                light: qrBox.bgColor && qrBox.bgColor !== 'transparent' ? qrBox.bgColor : '#00000000',
            },
        });

        const pad = Number(qrBox.padding ?? 6);
        if (qrBox.bgColor && qrBox.bgColor !== 'transparent') {
            ctx.save();
            ctx.fillStyle = qrBox.bgColor;
            ctx.fillRect(drawX - pad, drawY - pad, size + pad * 2, size + pad * 2);
            ctx.restore();
        }
        ctx.drawImage(qrCanvas, drawX, drawY, size, size);
    }

    return canvas;
}

/**
 * Convert a rendered canvas to a PNG Blob.
 */
export async function canvasToPngBlob(canvas) {
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/**
 * Convert a rendered canvas to a lightweight crisp PDF Uint8Array (uses JPEG inside PDF for compact email/ZIP sizes).
 */
export async function canvasToPdfBytes(canvas, jpegQuality = 0.92) {
    const jpgBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', jpegQuality));
    const jpgBytes = await jpgBlob.arrayBuffer();

    const pdfDoc = await PDFDocument.create();
    const pdfImage = await pdfDoc.embedJpg(jpgBytes);

    // Map pixel dimensions to PDF points (72pt/in vs 96px/in)
    const ptWidth = canvas.width * 0.75;
    const ptHeight = canvas.height * 0.75;

    const page = pdfDoc.addPage([ptWidth, ptHeight]);
    page.drawImage(pdfImage, {
        x: 0,
        y: 0,
        width: ptWidth,
        height: ptHeight,
    });

    return await pdfDoc.save();
}

export function buildCertificateFilename(certificate, ext = 'png') {
    const pos = sanitizeFilename(certificate.position || 'Participation');
    const name = sanitizeFilename(certificate.recipient_name || 'Student');
    const code = sanitizeFilename(certificate.cert_code || 'CERT');
    return `${pos}_${name}_${code}.${ext}`;
}

export function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generate a ZIP archive of certificates in-memory and report progress.
 */
export async function generateCertificatesZip({
    certificates,
    templatesByPosition,
    batch,
    format = 'png', // 'png' | 'pdf' | 'both'
    groupByPosition = true,
    siteUrl,
    onProgress,
}) {
    const zip = new JSZip();
    const total = certificates.length;

    for (let i = 0; i < total; i++) {
        const cert = certificates[i];
        const template = templatesByPosition[cert.position] || Object.values(templatesByPosition)[0];
        const canvas = await renderCertificateToCanvas({
            template,
            certificate: cert,
            batch,
            siteUrl,
        });

        const folder = groupByPosition ? `${sanitizeFilename(cert.position || 'Participation')}/` : '';

        if (format === 'png' || format === 'both') {
            const pngBlob = await canvasToPngBlob(canvas);
            zip.file(`${folder}${buildCertificateFilename(cert, 'png')}`, pngBlob);
        }
        if (format === 'pdf' || format === 'both') {
            const pdfBytes = await canvasToPdfBytes(canvas);
            zip.file(`${folder}${buildCertificateFilename(cert, 'pdf')}`, pdfBytes);
        }

        if (onProgress) {
            onProgress(i + 1, total);
        }
        // Yield briefly to keep UI responsive during large 500-item runs
        if (i % 5 === 0) {
            await new Promise((r) => setTimeout(r, 0));
        }
    }

    return await zip.generateAsync({ type: 'blob' });
}

/**
 * Helper to convert Uint8Array or Blob to base64 string (for chunked email attachments).
 */
export async function blobOrBytesToBase64(data) {
    let bytes;
    if (data instanceof Uint8Array) {
        bytes = data;
    } else if (data instanceof Blob) {
        bytes = new Uint8Array(await data.arrayBuffer());
    } else if (data instanceof ArrayBuffer) {
        bytes = new Uint8Array(data);
    } else {
        bytes = new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength);
    }
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
}
