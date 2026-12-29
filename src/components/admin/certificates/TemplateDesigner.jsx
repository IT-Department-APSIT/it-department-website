'use client';

import { useState, useRef, useEffect } from 'react';
import {
    Upload,
    Copy,
    Layers,
    Plus,
    Save,
    FolderOpen,
    Type,
    QrCode,
    Hash,
    Award,
    Calendar,
    AlignLeft,
    AlignCenter,
    AlignRight,
    MoveHorizontal,
    MoveVertical,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
    CERTIFICATE_FONTS,
    cloneDefaultLayout,
} from '@/lib/certificates/constants';
import { compressTemplateImage, ensureFontsLoaded } from '@/lib/certificates/renderer';

const ELEMENT_META = [
    { key: 'nameBox', label: 'Name', icon: Type, color: '#fbbf24', isText: true },
    { key: 'qrBox', label: 'QR Code', icon: QrCode, color: '#38bdf8', isText: false },
    { key: 'idBox', label: 'Cert ID', icon: Hash, color: '#34d399', isText: true },
    { key: 'positionBox', label: 'Position', icon: Award, color: '#f472b6', isText: true },
    { key: 'dateBox', label: 'Date', icon: Calendar, color: '#a78bfa', isText: true },
];

export default function TemplateDesigner({
    positions,
    onAddPosition,
    templatesByPosition,
    onChangeTemplates,
    eventDate,
    onMessage,
}) {
    const [activePosition, setActivePosition] = useState(positions[0] || 'Participation');
    const [selectedBoxKey, setSelectedBoxKey] = useState('nameBox');
    const [sampleName, setSampleName] = useState('Aarav Rajesh Kulkarni');
    const [uploadingPos, setUploadingPos] = useState('');
    const [uploadingFont, setUploadingFont] = useState(false);
    const [newPositionName, setNewPositionName] = useState('');
    const [presets, setPresets] = useState([]);
    const [presetName, setPresetName] = useState('');
    const [savingPreset, setSavingPreset] = useState(false);
    const [sampleQrUrl, setSampleQrUrl] = useState('');
    const [snapEnabled, setSnapEnabled] = useState(true);
    const [activeGuides, setActiveGuides] = useState({ vertical: [], horizontal: [] });

    const stageRef = useRef(null);
    const dragStateRef = useRef(null);

    const activeTemplate = templatesByPosition[activePosition] || null;
    const activeLayout = activeTemplate?.layout_config || cloneDefaultLayout();

    useEffect(() => {
        if (!positions.includes(activePosition) && positions.length > 0) {
            setActivePosition(positions[0]);
        }
    }, [positions, activePosition]);

    useEffect(() => {
        QRCode.toDataURL('https://apsit.edu.in/verify/APSIT-IT-2026-7K9M3P', {
            width: 240,
            margin: 1,
        }).then(setSampleQrUrl).catch(() => {});
        fetchPresets();
    }, []);

    useEffect(() => {
        const fonts = [
            activeLayout.nameBox?.fontFamily,
            activeLayout.idBox?.fontFamily,
            activeLayout.positionBox?.fontFamily,
            activeLayout.dateBox?.fontFamily,
            activeTemplate?.custom_font_name,
        ];
        ensureFontsLoaded({
            fontFamilies: fonts,
            customFontUrl: activeTemplate?.custom_font_url,
            customFontName: activeTemplate?.custom_font_name,
        });
    }, [activeTemplate, activeLayout]);

    const fetchPresets = async () => {
        try {
            const res = await fetch('/api/admin/certificates/presets');
            if (res.ok) {
                const data = await res.json();
                setPresets(data.presets || []);
            }
        } catch {
            // non-critical
        }
    };

    const updateActiveTemplate = (updater) => {
        const current = templatesByPosition[activePosition] || {
            position_name: activePosition,
            image_url: '',
            image_width: 1920,
            image_height: 1080,
            custom_font_url: null,
            custom_font_name: null,
            layout_config: cloneDefaultLayout(),
        };
        const next = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
        onChangeTemplates({
            ...templatesByPosition,
            [activePosition]: next,
        });
    };

    const updateBox = (boxKey, patch) => {
        updateActiveTemplate((curr) => {
            const layout = curr.layout_config || cloneDefaultLayout();
            return {
                ...curr,
                layout_config: {
                    ...layout,
                    [boxKey]: {
                        ...(layout[boxKey] || {}),
                        ...patch,
                    },
                },
            };
        });
    };

    const handleDesignUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = '';

        setUploadingPos(activePosition);
        try {
            const compressed = await compressTemplateImage(file, 2400, 0.9);
            const uploadFile = new File([compressed.blob], `template.${compressed.extension}`, {
                type: compressed.mimeType,
            });

            const fd = new FormData();
            fd.append('file', uploadFile);
            fd.append('folder', 'designs');

            const res = await fetch('/api/admin/certificates/upload', {
                method: 'POST',
                body: fd,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Upload failed');

            updateActiveTemplate((curr) => ({
                ...curr,
                position_name: activePosition,
                image_url: data.url,
                image_width: compressed.width,
                image_height: compressed.height,
                layout_config: curr.layout_config || cloneDefaultLayout(),
            }));

            onMessage?.({
                type: 'success',
                text: `Uploaded & optimized design for "${activePosition}" (${compressed.width}×${compressed.height}px)`,
            });
        } catch (err) {
            onMessage?.({ type: 'error', text: err.message });
        } finally {
            setUploadingPos('');
        }
    };

    const handleFontUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = '';

        setUploadingFont(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('folder', 'fonts');

            const res = await fetch('/api/admin/certificates/upload', {
                method: 'POST',
                body: fd,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Font upload failed');

            const fontName = `Custom_${file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9]/g, '_')}`;
            await ensureFontsLoaded({
                customFontUrl: data.url,
                customFontName: fontName,
            });

            updateActiveTemplate((curr) => ({
                ...curr,
                custom_font_url: data.url,
                custom_font_name: fontName,
                layout_config: {
                    ...(curr.layout_config || cloneDefaultLayout()),
                    nameBox: {
                        ...(curr.layout_config?.nameBox || cloneDefaultLayout().nameBox),
                        fontFamily: fontName,
                    },
                },
            }));

            onMessage?.({ type: 'success', text: `Loaded custom font "${file.name}"` });
        } catch (err) {
            onMessage?.({ type: 'error', text: err.message });
        } finally {
            setUploadingFont(false);
        }
    };

    // Button 1: Same Canva artwork + box placements/styles for every position
    const handleUseDesignAndLayoutForAll = () => {
        if (!activeTemplate?.image_url) return;
        const nextMap = { ...templatesByPosition };
        const copiedLayout = JSON.parse(JSON.stringify(activeLayout));

        positions.forEach((pos) => {
            nextMap[pos] = {
                position_name: pos,
                image_url: activeTemplate.image_url,
                image_width: activeTemplate.image_width,
                image_height: activeTemplate.image_height,
                custom_font_url: activeTemplate.custom_font_url || null,
                custom_font_name: activeTemplate.custom_font_name || null,
                layout_config: JSON.parse(JSON.stringify(copiedLayout)),
            };
        });

        onChangeTemplates(nextMap);
        const posTip = copiedLayout.positionBox?.enabled
            ? ''
            : ' (Tip: Enable the "Position" box if this shared Canva image does not already print Winner/Participation.)';
        onMessage?.({
            type: 'success',
            text: `Applied this Canva design and box layout to all ${positions.length} positions.${posTip}`,
        });
    };

    // Button 2: Keep each position's own Canva artwork, copy only box placements & styles
    const handleCopyBoxesOnlyToAll = () => {
        if (!activeTemplate) return;
        const nextMap = { ...templatesByPosition };
        const copiedLayout = JSON.parse(JSON.stringify(activeLayout));

        positions.forEach((pos) => {
            if (pos === activePosition) return;
            const existing = nextMap[pos];
            nextMap[pos] = {
                position_name: pos,
                image_url: existing?.image_url || '',
                image_width: existing?.image_width || activeTemplate.image_width,
                image_height: existing?.image_height || activeTemplate.image_height,
                custom_font_url: existing?.custom_font_url || activeTemplate.custom_font_url || null,
                custom_font_name: existing?.custom_font_name || activeTemplate.custom_font_name || null,
                layout_config: JSON.parse(JSON.stringify(copiedLayout)),
            };
        });

        onChangeTemplates(nextMap);
        onMessage?.({
            type: 'success',
            text: `Copied Name, QR, ID & text box positions/styles from "${activePosition}" to all other positions (existing Canva designs kept untouched).`,
        });
    };

    const handleSavePreset = async () => {
        const trimmed = presetName.trim();
        if (!trimmed) {
            onMessage?.({ type: 'error', text: 'Enter a name for the preset' });
            return;
        }
        const filled = Object.values(templatesByPosition).filter((t) => t?.image_url);
        if (filled.length === 0) {
            onMessage?.({ type: 'error', text: 'Upload at least one design before saving a preset' });
            return;
        }

        setSavingPreset(true);
        try {
            const res = await fetch('/api/admin/certificates/presets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: trimmed,
                    positions: filled,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to save preset');
            setPresetName('');
            await fetchPresets();
            onMessage?.({ type: 'success', text: `Saved reusable preset "${trimmed}"` });
        } catch (err) {
            onMessage?.({ type: 'error', text: err.message });
        } finally {
            setSavingPreset(false);
        }
    };

    const handleApplyPreset = (presetId) => {
        const found = presets.find((p) => p.id === presetId);
        if (!found || !Array.isArray(found.positions)) return;

        const nextMap = { ...templatesByPosition };
        found.positions.forEach((p) => {
            if (!positions.includes(p.position_name)) {
                onAddPosition?.(p.position_name);
            }
            nextMap[p.position_name] = {
                position_name: p.position_name,
                image_url: p.image_url,
                image_width: p.image_width,
                image_height: p.image_height,
                custom_font_url: p.custom_font_url || null,
                custom_font_name: p.custom_font_name || null,
                layout_config: p.layout_config || cloneDefaultLayout(),
            };
        });

        onChangeTemplates(nextMap);
        if (found.positions[0]?.position_name) {
            setActivePosition(found.positions[0].position_name);
        }
        onMessage?.({ type: 'success', text: `Loaded preset "${found.name}"` });
    };

    // Pointer Drag & Resize handlers on Stage with Canva-style snapping & guides
    const startDrag = (e, boxKey, mode) => {
        e.preventDefault();
        e.stopPropagation();
        setSelectedBoxKey(boxKey);

        const stage = stageRef.current;
        if (!stage) return;
        const rect = stage.getBoundingClientRect();
        const box = activeLayout[boxKey];
        if (!box) return;

        // Snapshot other enabled boxes' edges/centers for alignment guides
        const vTargets = [{ pos: 50, kind: 'canvas' }];
        const hTargets = [{ pos: 50, kind: 'canvas' }];
        ELEMENT_META.forEach(({ key }) => {
            if (key === boxKey) return;
            const other = activeLayout[key];
            if (!other?.enabled) return;
            const ox = Number(other.x);
            const oy = Number(other.y);
            const ow = Number(other.w);
            const oh = Number(other.h);
            vTargets.push(
                { pos: ox, kind: 'element' },
                { pos: ox + ow / 2, kind: 'element' },
                { pos: ox + ow, kind: 'element' }
            );
            hTargets.push(
                { pos: oy, kind: 'element' },
                { pos: oy + oh / 2, kind: 'element' },
                { pos: oy + oh, kind: 'element' }
            );
        });

        dragStateRef.current = {
            boxKey,
            mode,
            startX: e.clientX,
            startY: e.clientY,
            rectWidth: rect.width,
            rectHeight: rect.height,
            origX: Number(box.x),
            origY: Number(box.y),
            origW: Number(box.w),
            origH: Number(box.h),
            vTargets,
            hTargets,
            snapEnabled,
        };

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
    };

    const onPointerMove = (e) => {
        const st = dragStateRef.current;
        if (!st) return;

        const dxPct = ((e.clientX - st.startX) / st.rectWidth) * 100;
        const dyPct = ((e.clientY - st.startY) / st.rectHeight) * 100;
        const snapThreshold = st.snapEnabled && !e.shiftKey ? 0.7 : 0;
        const showThreshold = 0.75;

        const dedupeGuides = (arr) => {
            const seen = new Map();
            arr.forEach((g) => {
                const key = `${g.pos.toFixed(2)}_${g.kind}`;
                if (!seen.has(key)) seen.set(key, g);
            });
            return Array.from(seen.values());
        };

        if (st.mode === 'move') {
            let nextX = Math.max(0, Math.min(100 - st.origW, st.origX + dxPct));
            let nextY = Math.max(0, Math.min(100 - st.origH, st.origY + dyPct));

            // Snap X (left, center, right)
            let bestDx = Infinity;
            let snappedX = nextX;
            if (snapThreshold > 0) {
                const anchorsX = [nextX, nextX + st.origW / 2, nextX + st.origW];
                for (const anchor of anchorsX) {
                    for (const t of st.vTargets) {
                        const diff = t.pos - anchor;
                        if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDx)) {
                            bestDx = diff;
                            snappedX = Math.max(0, Math.min(100 - st.origW, nextX + diff));
                        }
                    }
                }
            }
            nextX = snappedX;

            // Snap Y (top, middle, bottom)
            let bestDy = Infinity;
            let snappedY = nextY;
            if (snapThreshold > 0) {
                const anchorsY = [nextY, nextY + st.origH / 2, nextY + st.origH];
                for (const anchor of anchorsY) {
                    for (const t of st.hTargets) {
                        const diff = t.pos - anchor;
                        if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDy)) {
                            bestDy = diff;
                            snappedY = Math.max(0, Math.min(100 - st.origH, nextY + diff));
                        }
                    }
                }
            }
            nextY = snappedY;

            // Collect matching guides to display
            const finalAnchorsX = [nextX, nextX + st.origW / 2, nextX + st.origW];
            const finalAnchorsY = [nextY, nextY + st.origH / 2, nextY + st.origH];
            const matchedV = st.vTargets.filter((t) =>
                finalAnchorsX.some((a) => Math.abs(a - t.pos) <= showThreshold)
            );
            const matchedH = st.hTargets.filter((t) =>
                finalAnchorsY.some((a) => Math.abs(a - t.pos) <= showThreshold)
            );
            setActiveGuides({
                vertical: dedupeGuides(matchedV),
                horizontal: dedupeGuides(matchedH),
            });

            updateBox(st.boxKey, {
                x: Number(nextX.toFixed(2)),
                y: Number(nextY.toFixed(2)),
            });
        } else {
            let nextW = Math.max(4, Math.min(100 - st.origX, st.origW + dxPct));
            let nextH = Math.max(3, Math.min(100 - st.origY, st.origH + dyPct));

            if (snapThreshold > 0) {
                const rightEdge = st.origX + nextW;
                let bestDw = Infinity;
                for (const t of st.vTargets) {
                    const diff = t.pos - rightEdge;
                    if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDw)) {
                        bestDw = diff;
                    }
                }
                if (bestDw !== Infinity) {
                    nextW = Math.max(4, Math.min(100 - st.origX, nextW + bestDw));
                }

                const bottomEdge = st.origY + nextH;
                let bestDh = Infinity;
                for (const t of st.hTargets) {
                    const diff = t.pos - bottomEdge;
                    if (Math.abs(diff) <= snapThreshold && Math.abs(diff) < Math.abs(bestDh)) {
                        bestDh = diff;
                    }
                }
                if (bestDh !== Infinity) {
                    nextH = Math.max(3, Math.min(100 - st.origY, nextH + bestDh));
                }
            }

            const matchedV = st.vTargets.filter((t) => Math.abs(st.origX + nextW - t.pos) <= showThreshold);
            const matchedH = st.hTargets.filter((t) => Math.abs(st.origY + nextH - t.pos) <= showThreshold);
            setActiveGuides({
                vertical: dedupeGuides(matchedV),
                horizontal: dedupeGuides(matchedH),
            });

            updateBox(st.boxKey, {
                w: Number(nextW.toFixed(2)),
                h: Number(nextH.toFixed(2)),
            });
        }
    };

    const onPointerUp = () => {
        dragStateRef.current = null;
        setActiveGuides({ vertical: [], horizontal: [] });
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
    };

    const selectedBox = activeLayout[selectedBoxKey] || {};
    const selectedMeta = ELEMENT_META.find((m) => m.key === selectedBoxKey);

    const handleAddCustomPos = () => {
        const cleaned = newPositionName.trim();
        if (!cleaned) return;
        onAddPosition?.(cleaned);
        setActivePosition(cleaned);
        setNewPositionName('');
    };

    const stagePreviewScale = stageRef.current && activeTemplate?.image_width
        ? stageRef.current.clientWidth / activeTemplate.image_width
        : 0.45;

    const getSampleBoxContent = (boxKey) => {
        if (boxKey === 'nameBox') return sampleName || 'Student Name';
        if (boxKey === 'idBox') return `${activeLayout.idBox?.prefix ?? 'ID: '}APSIT-IT-2026-7K9M3P`;
        if (boxKey === 'positionBox') return activePosition;
        if (boxKey === 'dateBox') {
            return eventDate
                ? new Date(eventDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
                : '29 December 2026';
        }
        return '';
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Top Bar: Presets & Position Tabs */}
            <div style={panelStyle}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                        <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem', fontWeight: 600 }}>
                            Position Designs:
                        </span>
                        {positions.map((pos) => {
                            const hasImg = Boolean(templatesByPosition[pos]?.image_url);
                            const isActive = pos === activePosition;
                            return (
                                <button
                                    key={pos}
                                    type="button"
                                    onClick={() => setActivePosition(pos)}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.4rem',
                                        padding: '0.45rem 0.85rem',
                                        borderRadius: '9px',
                                        border: isActive ? '1px solid #fbbf24' : '1px solid rgba(255,255,255,0.15)',
                                        background: isActive ? 'rgba(251,191,36,0.18)' : 'rgba(255,255,255,0.05)',
                                        color: isActive ? '#fbbf24' : '#fff',
                                        fontSize: '0.85rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                    }}
                                >
                                    <span style={{
                                        width: 8,
                                        height: 8,
                                        borderRadius: '50%',
                                        background: hasImg ? '#34d399' : '#f87171',
                                    }} />
                                    {pos}
                                </button>
                            );
                        })}

                        <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                            <input
                                type="text"
                                value={newPositionName}
                                onChange={(e) => setNewPositionName(e.target.value)}
                                placeholder="+ Custom position"
                                style={{
                                    ...inputDarkStyle,
                                    width: '140px',
                                    padding: '0.4rem 0.65rem',
                                    fontSize: '0.82rem',
                                }}
                            />
                            <button
                                type="button"
                                onClick={handleAddCustomPos}
                                style={smallIconBtnStyle}
                                title="Add custom position"
                            >
                                <Plus size={15} />
                            </button>
                        </div>
                    </div>

                    {/* Preset Loader */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                        {presets.length > 0 && (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                                <FolderOpen size={15} color="#fbbf24" />
                                <select
                                    defaultValue=""
                                    onChange={(e) => {
                                        if (e.target.value) handleApplyPreset(e.target.value);
                                        e.target.value = '';
                                    }}
                                    style={{ ...inputDarkStyle, padding: '0.4rem 0.65rem', fontSize: '0.82rem' }}
                                >
                                    <option value="">Load Saved Preset...</option>
                                    {presets.map((p) => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                        <input
                            type="text"
                            value={presetName}
                            onChange={(e) => setPresetName(e.target.value)}
                            placeholder="Preset name..."
                            style={{ ...inputDarkStyle, width: '135px', padding: '0.4rem 0.65rem', fontSize: '0.82rem' }}
                        />
                        <button
                            type="button"
                            onClick={handleSavePreset}
                            disabled={savingPreset}
                            style={secondaryDarkBtnStyle}
                        >
                            <Save size={14} />
                            {savingPreset ? 'Saving...' : 'Save Preset'}
                        </button>
                    </div>
                </div>

                {/* Upload Actions for Active Position */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                    <label style={goldBtnStyle}>
                        <Upload size={16} />
                        {uploadingPos === activePosition
                            ? 'Optimizing & Uploading...'
                            : activeTemplate?.image_url
                            ? `Replace Canva Design (${activePosition})`
                            : `Upload Canva Design (${activePosition})`}
                        <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleDesignUpload}
                            style={{ display: 'none' }}
                            disabled={Boolean(uploadingPos)}
                        />
                    </label>

                    <label style={secondaryDarkBtnStyle}>
                        <Type size={15} />
                        {uploadingFont ? 'Uploading Font...' : 'Upload Custom Font (.ttf/.woff2)'}
                        <input
                            type="file"
                            accept=".ttf,.otf,.woff,.woff2"
                            onChange={handleFontUpload}
                            style={{ display: 'none' }}
                            disabled={uploadingFont}
                        />
                    </label>

                    {activeTemplate?.image_url && positions.length > 1 && (
                        <>
                            <button
                                type="button"
                                onClick={handleUseDesignAndLayoutForAll}
                                style={secondaryDarkBtnStyle}
                                title="Same Canva artwork is used across all positions; copies this image and all box placements to every position"
                            >
                                <Layers size={15} color="#fbbf24" />
                                Use This Design &amp; Layout for All Positions
                            </button>
                            <button
                                type="button"
                                onClick={handleCopyBoxesOnlyToAll}
                                style={secondaryDarkBtnStyle}
                                title="Different Canva artworks per position; keeps each position's own artwork and copies only Name/QR/ID box placements and styles"
                            >
                                <Copy size={15} color="#38bdf8" />
                                Copy Box Positions &amp; Styles Only
                            </button>
                        </>
                    )}

                    {activeTemplate?.image_url && (
                        <span style={{ color: 'rgba(255,255,255,0.55)', fontSize: '0.8rem', marginLeft: 'auto' }}>
                            Native size: {activeTemplate.image_width} × {activeTemplate.image_height}px
                        </span>
                    )}
                </div>
            </div>

            {/* Interactive Canvas + Inspector */}
            {activeTemplate?.image_url ? (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) 320px',
                    gap: '1.25rem',
                    alignItems: 'start',
                }}>
                    {/* Left: Visual Stage */}
                    <div style={panelStyle}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
                                <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.85rem' }}>
                                    Drag boxes to move; drag corner handle to resize.
                                </span>
                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', color: 'rgba(255,255,255,0.72)', cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={snapEnabled}
                                        onChange={(e) => setSnapEnabled(e.target.checked)}
                                    />
                                    Snap to Center &amp; Guides
                                </label>
                            </div>
                            <input
                                type="text"
                                value={sampleName}
                                onChange={(e) => setSampleName(e.target.value)}
                                placeholder="Sample preview name..."
                                style={{ ...inputDarkStyle, width: '220px', padding: '0.35rem 0.65rem', fontSize: '0.82rem' }}
                            />
                        </div>

                        <div
                            ref={stageRef}
                            style={{
                                position: 'relative',
                                width: '100%',
                                aspectRatio: `${activeTemplate.image_width} / ${activeTemplate.image_height}`,
                                userSelect: 'none',
                                overflow: 'hidden',
                                borderRadius: '10px',
                                border: '1px solid rgba(255,255,255,0.15)',
                                background: '#0f172a',
                            }}
                        >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={activeTemplate.image_url}
                                alt={`${activePosition} certificate template`}
                                crossOrigin="anonymous"
                                draggable={false}
                                style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain' }}
                            />

                            {/* Canva / PowerPoint Alignment Guide Lines */}
                            {activeGuides.vertical.map((g, idx) => (
                                <div
                                    key={`v_${idx}_${g.pos}`}
                                    style={{
                                        position: 'absolute',
                                        top: 0,
                                        bottom: 0,
                                        left: `${g.pos}%`,
                                        width: 0,
                                        borderLeft: g.kind === 'canvas' ? '1.5px dashed #f43f5e' : '1.5px dotted #38bdf8',
                                        pointerEvents: 'none',
                                        zIndex: 30,
                                    }}
                                >
                                    {g.kind === 'canvas' && (
                                        <span style={{
                                            position: 'absolute',
                                            top: '6px',
                                            left: '4px',
                                            background: '#f43f5e',
                                            color: '#fff',
                                            fontSize: '10px',
                                            fontWeight: 700,
                                            padding: '1px 5px',
                                            borderRadius: '4px',
                                        }}>
                                            Center
                                        </span>
                                    )}
                                </div>
                            ))}
                            {activeGuides.horizontal.map((g, idx) => (
                                <div
                                    key={`h_${idx}_${g.pos}`}
                                    style={{
                                        position: 'absolute',
                                        left: 0,
                                        right: 0,
                                        top: `${g.pos}%`,
                                        height: 0,
                                        borderTop: g.kind === 'canvas' ? '1.5px dashed #f43f5e' : '1.5px dotted #38bdf8',
                                        pointerEvents: 'none',
                                        zIndex: 30,
                                    }}
                                >
                                    {g.kind === 'canvas' && (
                                        <span style={{
                                            position: 'absolute',
                                            left: '6px',
                                            top: '4px',
                                            background: '#f43f5e',
                                            color: '#fff',
                                            fontSize: '10px',
                                            fontWeight: 700,
                                            padding: '1px 5px',
                                            borderRadius: '4px',
                                        }}>
                                            Middle
                                        </span>
                                    )}
                                </div>
                            ))}

                            {ELEMENT_META.map(({ key, label, color, isText }) => {
                                const box = activeLayout[key];
                                if (!box?.enabled) return null;
                                const isSelected = selectedBoxKey === key;

                                return (
                                    <div
                                        key={key}
                                        onPointerDown={(e) => startDrag(e, key, 'move')}
                                        style={{
                                            position: 'absolute',
                                            left: `${box.x}%`,
                                            top: `${box.y}%`,
                                            width: `${box.w}%`,
                                            height: `${box.h}%`,
                                            border: `2px ${isSelected ? 'solid' : 'dashed'} ${color}`,
                                            background: isSelected ? 'rgba(15, 23, 42, 0.14)' : 'rgba(15, 23, 42, 0.06)',
                                            cursor: 'move',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent:
                                                !isText || box.align === 'center'
                                                    ? 'center'
                                                    : box.align === 'right'
                                                    ? 'flex-end'
                                                    : 'flex-start',
                                            boxSizing: 'border-box',
                                            padding: '0 4px',
                                        }}
                                    >
                                        <span style={{
                                            position: 'absolute',
                                            top: '-18px',
                                            left: 0,
                                            fontSize: '10px',
                                            fontWeight: 700,
                                            background: color,
                                            color: '#0f172a',
                                            padding: '1px 5px',
                                            borderRadius: '4px',
                                            pointerEvents: 'none',
                                            whiteSpace: 'nowrap',
                                        }}>
                                            {label}
                                        </span>

                                        {isText ? (
                                            <span style={{
                                                fontFamily: `"${box.fontFamily || 'Poppins'}", sans-serif`,
                                                fontWeight: box.fontWeight || '700',
                                                fontStyle: box.italic ? 'italic' : 'normal',
                                                color: box.color || '#1e293b',
                                                fontSize: `${Math.max(10, Math.round((box.fontSize || 48) * stagePreviewScale))}px`,
                                                lineHeight: 1.1,
                                                whiteSpace: 'nowrap',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                                pointerEvents: 'none',
                                            }}>
                                                {getSampleBoxContent(key)}
                                            </span>
                                        ) : (
                                            sampleQrUrl && (
                                                <div style={{
                                                    height: '92%',
                                                    aspectRatio: '1 / 1',
                                                    background: box.bgColor !== 'transparent' ? box.bgColor : 'transparent',
                                                    padding: '3px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    pointerEvents: 'none',
                                                }}>
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img src={sampleQrUrl} alt="QR preview" style={{ width: '100%', height: '100%' }} />
                                                </div>
                                            )
                                        )}

                                        {/* Resize Handle */}
                                        <div
                                            onPointerDown={(e) => startDrag(e, key, 'resize')}
                                            style={{
                                                position: 'absolute',
                                                right: '-5px',
                                                bottom: '-5px',
                                                width: '12px',
                                                height: '12px',
                                                borderRadius: '3px',
                                                background: color,
                                                cursor: 'nwse-resize',
                                                border: '1px solid #0f172a',
                                            }}
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Right: Element Inspector */}
                    <div style={panelStyle}>
                        <h3 style={{ color: '#fff', fontSize: '0.98rem', fontWeight: 600, margin: '0 0 0.75rem' }}>
                            Elements & Styling
                        </h3>

                        {/* Element toggles */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '1rem' }}>
                            {ELEMENT_META.map(({ key, label, icon: Icon, color }) => {
                                const box = activeLayout[key] || {};
                                const isSel = selectedBoxKey === key;
                                return (
                                    <div
                                        key={key}
                                        onClick={() => setSelectedBoxKey(key)}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            padding: '0.5rem 0.65rem',
                                            borderRadius: '8px',
                                            background: isSel ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.04)',
                                            border: isSel ? `1px solid ${color}` : '1px solid rgba(255,255,255,0.08)',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#fff', fontSize: '0.85rem', fontWeight: 500 }}>
                                            <Icon size={15} color={color} />
                                            {label}
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(box.enabled)}
                                            onChange={(e) => {
                                                e.stopPropagation();
                                                updateBox(key, { enabled: e.target.checked });
                                            }}
                                        />
                                    </div>
                                );
                            })}
                        </div>

                        {/* Selected Box Properties */}
                        {selectedMeta && (
                            <div style={{
                                paddingTop: '0.85rem',
                                borderTop: '1px solid rgba(255,255,255,0.1)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.7rem',
                            }}>
                                <div style={{ color: selectedMeta.color, fontSize: '0.82rem', fontWeight: 700, textTransform: 'uppercase' }}>
                                    {selectedMeta.label} Settings
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            updateBox(selectedBoxKey, {
                                                x: Number(((100 - Number(selectedBox.w || 20)) / 2).toFixed(2)),
                                            })
                                        }
                                        style={{ ...secondaryDarkBtnStyle, padding: '0.38rem 0.5rem', fontSize: '0.76rem', justifyContent: 'center' }}
                                        title="Center box horizontally on certificate"
                                    >
                                        <MoveHorizontal size={13} />
                                        Center H
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            updateBox(selectedBoxKey, {
                                                y: Number(((100 - Number(selectedBox.h || 10)) / 2).toFixed(2)),
                                            })
                                        }
                                        style={{ ...secondaryDarkBtnStyle, padding: '0.38rem 0.5rem', fontSize: '0.76rem', justifyContent: 'center' }}
                                        title="Center box vertically on certificate"
                                    >
                                        <MoveVertical size={13} />
                                        Center V
                                    </button>
                                </div>

                                {selectedMeta.isText ? (
                                    <>
                                        <div>
                                            <label style={smallLabelStyle}>Font Family</label>
                                            <select
                                                value={selectedBox.fontFamily || 'Playfair Display'}
                                                onChange={(e) => updateBox(selectedBoxKey, { fontFamily: e.target.value })}
                                                style={{ ...inputDarkStyle, width: '100%' }}
                                            >
                                                {activeTemplate.custom_font_name && (
                                                    <option value={activeTemplate.custom_font_name}>
                                                        Uploaded: {activeTemplate.custom_font_name}
                                                    </option>
                                                )}
                                                {CERTIFICATE_FONTS.map((f) => (
                                                    <option key={f.value} value={f.value}>{f.label}</option>
                                                ))}
                                            </select>
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                                            <div>
                                                <label style={smallLabelStyle}>Size (px)</label>
                                                <input
                                                    type="number"
                                                    min={10}
                                                    max={200}
                                                    value={selectedBox.fontSize || 48}
                                                    onChange={(e) => updateBox(selectedBoxKey, { fontSize: Number(e.target.value) })}
                                                    style={{ ...inputDarkStyle, width: '100%' }}
                                                />
                                            </div>
                                            <div>
                                                <label style={smallLabelStyle}>Color</label>
                                                <input
                                                    type="color"
                                                    value={selectedBox.color || '#1e293b'}
                                                    onChange={(e) => updateBox(selectedBoxKey, { color: e.target.value })}
                                                    style={{ width: '100%', height: '36px', borderRadius: '8px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                                                />
                                            </div>
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                                            <div>
                                                <label style={smallLabelStyle}>Weight</label>
                                                <select
                                                    value={selectedBox.fontWeight || '700'}
                                                    onChange={(e) => updateBox(selectedBoxKey, { fontWeight: e.target.value })}
                                                    style={{ ...inputDarkStyle, width: '100%' }}
                                                >
                                                    <option value="400">Regular</option>
                                                    <option value="600">SemiBold</option>
                                                    <option value="700">Bold</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label style={smallLabelStyle}>Align</label>
                                                <div style={{ display: 'flex', gap: '0.25rem' }}>
                                                    {[
                                                        { v: 'left', Icon: AlignLeft },
                                                        { v: 'center', Icon: AlignCenter },
                                                        { v: 'right', Icon: AlignRight },
                                                    ].map(({ v, Icon }) => (
                                                        <button
                                                            key={v}
                                                            type="button"
                                                            onClick={() => updateBox(selectedBoxKey, { align: v })}
                                                            style={{
                                                                flex: 1,
                                                                height: '36px',
                                                                borderRadius: '7px',
                                                                border: '1px solid rgba(255,255,255,0.15)',
                                                                background: selectedBox.align === v ? '#fbbf24' : 'rgba(255,255,255,0.06)',
                                                                color: selectedBox.align === v ? '#0f172a' : '#fff',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                cursor: 'pointer',
                                                            }}
                                                        >
                                                            <Icon size={15} />
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>

                                        {selectedBoxKey === 'nameBox' && (
                                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'rgba(255,255,255,0.8)', fontSize: '0.82rem' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={selectedBox.autoShrink !== false}
                                                    onChange={(e) => updateBox('nameBox', { autoShrink: e.target.checked })}
                                                />
                                                Auto-shrink long names to fit box
                                            </label>
                                        )}

                                        {selectedBoxKey === 'idBox' && (
                                            <div>
                                                <label style={smallLabelStyle}>ID Prefix Label</label>
                                                <input
                                                    type="text"
                                                    value={selectedBox.prefix ?? 'ID: '}
                                                    onChange={(e) => updateBox('idBox', { prefix: e.target.value })}
                                                    style={{ ...inputDarkStyle, width: '100%' }}
                                                />
                                            </div>
                                        )}
                                    </>
                                ) : (
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                                        <div>
                                            <label style={smallLabelStyle}>QR Foreground</label>
                                            <input
                                                type="color"
                                                value={selectedBox.fgColor || '#000000'}
                                                onChange={(e) => updateBox('qrBox', { fgColor: e.target.value })}
                                                style={{ width: '100%', height: '36px', border: 'none', background: 'transparent' }}
                                            />
                                        </div>
                                        <div>
                                            <label style={smallLabelStyle}>QR Box Fill</label>
                                            <input
                                                type="color"
                                                value={selectedBox.bgColor && selectedBox.bgColor !== 'transparent' ? selectedBox.bgColor : '#ffffff'}
                                                onChange={(e) => updateBox('qrBox', { bgColor: e.target.value })}
                                                style={{ width: '100%', height: '36px', border: 'none', background: 'transparent' }}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div style={{
                    ...panelStyle,
                    textAlign: 'center',
                    padding: '3rem 1.5rem',
                    borderStyle: 'dashed',
                }}>
                    <Upload size={38} color="#fbbf24" style={{ marginBottom: '0.75rem' }} />
                    <h3 style={{ color: '#fff', fontSize: '1.1rem', margin: '0 0 0.4rem' }}>
                        No Canva design uploaded for &ldquo;{activePosition}&rdquo; yet
                    </h3>
                    <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.9rem', margin: '0 0 1rem' }}>
                        Upload your exported Canva PNG or JPG above, or apply another position&apos;s design if they share the same artwork.
                    </p>
                </div>
            )}
        </div>
    );
}

const panelStyle = {
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '14px',
    padding: '1.1rem',
};

const inputDarkStyle = {
    background: 'rgba(15, 23, 42, 0.75)',
    border: '1px solid rgba(255, 255, 255, 0.15)',
    borderRadius: '8px',
    color: '#fff',
    padding: '0.45rem 0.65rem',
    fontSize: '0.85rem',
    outline: 'none',
    boxSizing: 'border-box',
};

const smallLabelStyle = {
    display: 'block',
    color: 'rgba(255,255,255,0.65)',
    fontSize: '0.75rem',
    marginBottom: '0.25rem',
};

const goldBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.55rem 1rem',
    borderRadius: '9px',
    background: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
    color: '#0f172a',
    fontWeight: 700,
    fontSize: '0.86rem',
    cursor: 'pointer',
    border: 'none',
};

const secondaryDarkBtnStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    padding: '0.5rem 0.85rem',
    borderRadius: '9px',
    background: 'rgba(255,255,255,0.08)',
    border: '1px solid rgba(255,255,255,0.16)',
    color: '#fff',
    fontSize: '0.84rem',
    fontWeight: 600,
    cursor: 'pointer',
};

const smallIconBtnStyle = {
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    border: '1px solid rgba(255,255,255,0.18)',
    background: 'rgba(251,191,36,0.2)',
    color: '#fbbf24',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
};
