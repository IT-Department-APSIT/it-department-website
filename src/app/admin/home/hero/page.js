"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Upload, Trash2, GripVertical, Save, ArrowLeft, Image as ImageIcon } from 'lucide-react';
import { Reorder } from 'framer-motion';
import { supabase } from '@/lib/supabaseClient';
import {
    ADMIN_TOKENS,
    adminCardStyle,
    adminPrimaryBtnStyle,
    adminSecondaryBtnStyle,
    adminDangerBtnStyle,
    adminStatusBannerStyle,
} from '@/components/admin/adminTheme';

export default function AdminHeroPage() {
    const [images, setImages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    // Fetch hero images on mount
    useEffect(() => {
        fetchImages();
    }, []);

    const fetchImages = async () => {
        try {
            const { data, error } = await supabase
                .from('hero_images')
                .select('*')
                .order('display_order', { ascending: true });

            if (error) throw error;
            setImages(data || []);
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to fetch images: ' + error.message });
        } finally {
            setLoading(false);
        }
    };

    const handleUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Validate file type
        if (!file.type.startsWith('image/')) {
            setMessage({ type: 'error', text: 'Please select an image file' });
            return;
        }

        setUploading(true);
        setMessage({ type: '', text: '' });

        try {
            // Generate unique filename
            const fileExt = file.name.split('.').pop();
            const fileName = `hero_${Date.now()}.${fileExt}`;

            // Upload to Supabase Storage
            const { error: uploadError } = await supabase.storage
                .from('hero-images')
                .upload(fileName, file);

            if (uploadError) throw uploadError;

            // Get public URL
            const { data: urlData } = supabase.storage
                .from('hero-images')
                .getPublicUrl(fileName);

            // Get max display order
            const maxOrder = images.length > 0
                ? Math.max(...images.map(img => img.display_order))
                : -1;

            // Insert into database
            const { data: newImage, error: dbError } = await supabase
                .from('hero_images')
                .insert({
                    image_url: urlData.publicUrl,
                    display_order: maxOrder + 1,
                    alt_text: file.name.split('.')[0]
                })
                .select()
                .single();

            if (dbError) throw dbError;

            setImages([...images, newImage]);
            setMessage({ type: 'success', text: 'Image uploaded successfully!' });
        } catch (error) {
            setMessage({ type: 'error', text: 'Upload failed: ' + error.message });
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (imageToDelete) => {
        if (!confirm('Are you sure you want to delete this image?')) return;

        try {
            // Extract filename from URL
            const urlParts = imageToDelete.image_url.split('/');
            const fileName = urlParts[urlParts.length - 1];

            // Delete from storage
            const { error: storageError } = await supabase.storage
                .from('hero-images')
                .remove([fileName]);

            if (storageError) console.warn('Storage delete warning:', storageError);

            // Delete from database
            const { error: dbError } = await supabase
                .from('hero_images')
                .delete()
                .eq('id', imageToDelete.id);

            if (dbError) throw dbError;

            setImages(images.filter(img => img.id !== imageToDelete.id));
            setMessage({ type: 'success', text: 'Image deleted successfully!' });
        } catch (error) {
            setMessage({ type: 'error', text: 'Delete failed: ' + error.message });
        }
    };

    const handleSaveOrder = async () => {
        setSaving(true);
        setMessage({ type: '', text: '' });

        try {
            // Update display_order for each image
            const updates = images.map((img, index) =>
                supabase
                    .from('hero_images')
                    .update({ display_order: index })
                    .eq('id', img.id)
            );

            await Promise.all(updates);
            setMessage({ type: 'success', text: 'Order saved successfully!' });
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to save order: ' + error.message });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div style={{
            minHeight: '100vh',
            background: ADMIN_TOKENS.bg,
            color: ADMIN_TOKENS.text,
            padding: '2rem',
        }}>
            <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
                <div style={{ marginBottom: '1.75rem' }}>
                    <Link
                        href="/admin/home"
                        style={{
                            color: ADMIN_TOKENS.accent,
                            textDecoration: 'none',
                            fontSize: '0.9rem',
                            fontWeight: 500,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            marginBottom: '0.85rem',
                        }}
                    >
                        <ArrowLeft size={16} /> Back to Home Management
                    </Link>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 700, margin: 0 }}>
                        Hero Images
                    </h1>
                    <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.35rem', fontSize: '0.92rem' }}>
                        Manage homepage hero carousel images. Drag to reorder.
                    </p>
                </div>

                {message.text && (
                    <div style={{
                        ...adminStatusBannerStyle(message.type === 'error' ? 'error' : 'success'),
                        marginBottom: '1.25rem',
                    }}>
                        <span>
                            <strong style={{ color: message.type === 'error' ? ADMIN_TOKENS.danger : ADMIN_TOKENS.success }}>
                                {message.type === 'error' ? 'Error:' : 'Done:'}
                            </strong>{' '}
                            {message.text}
                        </span>
                    </div>
                )}

                <div style={{
                    display: 'flex',
                    gap: '0.75rem',
                    marginBottom: '1.75rem',
                    flexWrap: 'wrap',
                }}>
                    <label style={{
                        ...adminPrimaryBtnStyle,
                        cursor: uploading ? 'not-allowed' : 'pointer',
                        opacity: uploading ? 0.65 : 1,
                    }}>
                        <Upload size={16} />
                        {uploading ? 'Uploading...' : 'Upload Image'}
                        <input
                            type="file"
                            accept="image/*"
                            onChange={handleUpload}
                            disabled={uploading}
                            style={{ display: 'none' }}
                        />
                    </label>

                    {images.length > 1 && (
                        <button
                            onClick={handleSaveOrder}
                            disabled={saving}
                            style={{
                                ...adminSecondaryBtnStyle,
                                color: ADMIN_TOKENS.success,
                                cursor: saving ? 'not-allowed' : 'pointer',
                                opacity: saving ? 0.65 : 1,
                            }}
                        >
                            <Save size={16} />
                            {saving ? 'Saving...' : 'Save Order'}
                        </button>
                    )}
                </div>

                {loading ? (
                    <div style={{ color: ADMIN_TOKENS.textMuted, textAlign: 'center', padding: '3.5rem' }}>
                        Loading images...
                    </div>
                ) : images.length === 0 ? (
                    <div style={{
                        ...adminCardStyle,
                        textAlign: 'center',
                        padding: '3.5rem',
                        borderStyle: 'dashed',
                    }}>
                        <ImageIcon size={36} color={ADMIN_TOKENS.textDim} />
                        <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.75rem', marginBottom: 0 }}>
                            No hero images yet. Upload your first image.
                        </p>
                    </div>
                ) : (
                    <Reorder.Group
                        axis="y"
                        values={images}
                        onReorder={setImages}
                        style={{
                            listStyle: 'none',
                            padding: 0,
                            margin: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.85rem',
                        }}
                    >
                        {images.map((image) => (
                            <Reorder.Item
                                key={image.id}
                                value={image}
                                style={{
                                    ...adminCardStyle,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '1rem',
                                    padding: '0.85rem 1rem',
                                    cursor: 'grab',
                                }}
                                whileDrag={{
                                    boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
                                    cursor: 'grabbing',
                                }}
                            >
                                <GripVertical size={20} color={ADMIN_TOKENS.textDim} style={{ flexShrink: 0 }} />
                                <div style={{
                                    width: '180px',
                                    height: '108px',
                                    borderRadius: ADMIN_TOKENS.radiusControl,
                                    overflow: 'hidden',
                                    flexShrink: 0,
                                    background: ADMIN_TOKENS.surfaceInput,
                                    border: `1px solid ${ADMIN_TOKENS.border}`,
                                }}>
                                    <img
                                        src={image.image_url}
                                        alt={image.alt_text || 'Hero image'}
                                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                    />
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <p style={{ margin: 0, fontSize: '0.9rem', wordBreak: 'break-all', fontWeight: 500 }}>
                                        {image.alt_text || 'No description'}
                                    </p>
                                    <p style={{ color: ADMIN_TOKENS.textDim, margin: '0.25rem 0 0', fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums' }}>
                                        Order: {image.display_order}
                                    </p>
                                </div>
                                <button
                                    onClick={() => handleDelete(image)}
                                    style={{ ...adminDangerBtnStyle, padding: '0.5rem 0.65rem', flexShrink: 0 }}
                                    title="Delete image"
                                >
                                    <Trash2 size={16} />
                                </button>
                            </Reorder.Item>
                        ))}
                    </Reorder.Group>
                )}
            </div>
        </div>
    );
}
