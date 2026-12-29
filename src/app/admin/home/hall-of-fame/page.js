"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Plus, Trash2, Edit2, ArrowLeft, X, Upload, Image as ImageIcon } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import {
    ADMIN_TOKENS,
    adminCardStyle,
    adminInputStyle,
    adminPrimaryBtnStyle,
    adminSecondaryBtnStyle,
    adminDangerBtnStyle,
    adminStatusBannerStyle,
} from '@/components/admin/adminTheme';

export default function AdminHallOfFamePage() {
    const [entries, setEntries] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    // Form state
    const [formData, setFormData] = useState({
        id: null,
        name: '',
        description: '',
        image_url: '',
        imageFile: null,
        imagePreview: ''
    });

    useEffect(() => {
        fetchEntries();
    }, []);

    const fetchEntries = async () => {
        try {
            const { data, error } = await supabase
                .from('hall_of_fame')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;
            setEntries(data || []);
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to fetch entries: ' + error.message });
        } finally {
            setLoading(false);
        }
    };

    const handleImageSelect = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setMessage({ type: 'error', text: 'Please select an image file' });
            return;
        }

        // Create preview
        const reader = new FileReader();
        reader.onloadend = () => {
            setFormData(prev => ({
                ...prev,
                imageFile: file,
                imagePreview: reader.result
            }));
        };
        reader.readAsDataURL(file);
    };

    const uploadImage = async (file) => {
        const fileExt = file.name.split('.').pop();
        const fileName = `hof_${Date.now()}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
            .from('hall-of-fame')
            .upload(fileName, file);

        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage
            .from('hall-of-fame')
            .getPublicUrl(fileName);

        return urlData.publicUrl;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!formData.name.trim()) {
            setMessage({ type: 'error', text: 'Name is required' });
            return;
        }

        setUploading(true);
        setMessage({ type: '', text: '' });

        try {
            let imageUrl = formData.image_url;

            // Upload new image if selected
            if (formData.imageFile) {
                imageUrl = await uploadImage(formData.imageFile);
            }

            const dataToSave = {
                name: formData.name.trim(),
                description: formData.description.trim(),
                image_url: imageUrl,
                updated_at: new Date().toISOString()
            };

            if (formData.id) {
                // Update existing
                const { error } = await supabase
                    .from('hall_of_fame')
                    .update(dataToSave)
                    .eq('id', formData.id);

                if (error) throw error;
                setMessage({ type: 'success', text: 'Entry updated successfully!' });
            } else {
                // Create new
                const { error } = await supabase
                    .from('hall_of_fame')
                    .insert(dataToSave);

                if (error) throw error;
                setMessage({ type: 'success', text: 'Entry added successfully!' });
            }

            // Reset form and refresh
            resetForm();
            fetchEntries();
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to save: ' + error.message });
        } finally {
            setUploading(false);
        }
    };

    const handleEdit = (entry) => {
        setFormData({
            id: entry.id,
            name: entry.name,
            description: entry.description || '',
            image_url: entry.image_url || '',
            imageFile: null,
            imagePreview: entry.image_url || ''
        });
        setShowForm(true);
    };

    const handleDelete = async (entry) => {
        if (!confirm(`Are you sure you want to delete "${entry.name}"?`)) return;

        try {
            // Delete from database
            const { error } = await supabase
                .from('hall_of_fame')
                .delete()
                .eq('id', entry.id);

            if (error) throw error;

            // Try to delete image from storage
            if (entry.image_url) {
                const urlParts = entry.image_url.split('/');
                const fileName = urlParts[urlParts.length - 1];
                await supabase.storage.from('hall-of-fame').remove([fileName]);
            }

            setMessage({ type: 'success', text: 'Entry deleted successfully!' });
            fetchEntries();
        } catch (error) {
            setMessage({ type: 'error', text: 'Delete failed: ' + error.message });
        }
    };

    const resetForm = () => {
        setFormData({
            id: null,
            name: '',
            description: '',
            image_url: '',
            imageFile: null,
            imagePreview: ''
        });
        setShowForm(false);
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
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                        <div>
                            <h1 style={{ fontSize: '1.75rem', fontWeight: 700, margin: 0 }}>
                                Hall of Fame
                            </h1>
                            <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.35rem', fontSize: '0.92rem' }}>
                                Manage notable achievements and people
                            </p>
                        </div>
                        {!showForm && (
                            <button onClick={() => setShowForm(true)} style={adminPrimaryBtnStyle}>
                                <Plus size={16} /> Add Entry
                            </button>
                        )}
                    </div>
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

                {showForm && (
                    <div style={{ ...adminCardStyle, padding: '1.5rem', marginBottom: '1.75rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600 }}>
                                {formData.id ? 'Edit Entry' : 'Add New Entry'}
                            </h2>
                            <button
                                onClick={resetForm}
                                style={{ background: 'transparent', border: 'none', color: ADMIN_TOKENS.textMuted, cursor: 'pointer', padding: '0.35rem' }}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: '1.5rem' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                                    <div>
                                        <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                            Name *
                                        </label>
                                        <input
                                            type="text"
                                            value={formData.name}
                                            onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                            placeholder="Enter name"
                                            required
                                            style={adminInputStyle}
                                        />
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                            Description
                                        </label>
                                        <textarea
                                            value={formData.description}
                                            onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                            placeholder="Enter description"
                                            rows={6}
                                            style={{ ...adminInputStyle, resize: 'vertical' }}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                        Image
                                    </label>
                                    <div
                                        style={{
                                            width: '100%',
                                            height: '280px',
                                            border: `1px dashed ${ADMIN_TOKENS.borderStrong}`,
                                            borderRadius: ADMIN_TOKENS.radiusControl,
                                            display: 'flex',
                                            flexDirection: 'column',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            background: ADMIN_TOKENS.surfaceInput,
                                            overflow: 'hidden',
                                        }}
                                        onClick={() => document.getElementById('image-upload').click()}
                                    >
                                        {formData.imagePreview ? (
                                            <img
                                                src={formData.imagePreview}
                                                alt="Preview"
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            />
                                        ) : (
                                            <>
                                                <Upload size={34} color={ADMIN_TOKENS.textDim} />
                                                <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.75rem', fontSize: '0.86rem', textAlign: 'center' }}>
                                                    Click to upload image
                                                </p>
                                            </>
                                        )}
                                        <input
                                            id="image-upload"
                                            type="file"
                                            accept="image/*"
                                            onChange={handleImageSelect}
                                            style={{ display: 'none' }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem' }}>
                                <button
                                    type="submit"
                                    disabled={uploading}
                                    style={{
                                        ...adminPrimaryBtnStyle,
                                        padding: '0.65rem 1.5rem',
                                        cursor: uploading ? 'not-allowed' : 'pointer',
                                        opacity: uploading ? 0.65 : 1,
                                    }}
                                >
                                    {uploading ? 'Saving...' : (formData.id ? 'Update' : 'Add')}
                                </button>
                                <button type="button" onClick={resetForm} style={adminSecondaryBtnStyle}>
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {loading ? (
                    <div style={{ color: ADMIN_TOKENS.textMuted, textAlign: 'center', padding: '3.5rem' }}>
                        Loading entries...
                    </div>
                ) : entries.length === 0 ? (
                    <div style={{ ...adminCardStyle, textAlign: 'center', padding: '3.5rem', borderStyle: 'dashed' }}>
                        <ImageIcon size={36} color={ADMIN_TOKENS.textDim} />
                        <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.75rem', marginBottom: 0 }}>
                            No entries yet. Add your first Hall of Fame entry.
                        </p>
                    </div>
                ) : (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                        gap: '1.25rem',
                    }}>
                        {entries.map((entry) => (
                            <div
                                key={entry.id}
                                style={{
                                    ...adminCardStyle,
                                    padding: 0,
                                    overflow: 'hidden',
                                    display: 'flex',
                                    flexDirection: 'column',
                                }}
                            >
                                {entry.image_url && (
                                    <div style={{ width: '100%', height: '190px', background: ADMIN_TOKENS.surfaceInput }}>
                                        <img
                                            src={entry.image_url}
                                            alt={entry.name}
                                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                        />
                                    </div>
                                )}
                                <div style={{ padding: '1.25rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                                    <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.1rem', fontWeight: 600 }}>
                                        {entry.name}
                                    </h3>
                                    {entry.description && (
                                        <p style={{
                                            color: ADMIN_TOKENS.textMuted,
                                            margin: '0 0 1rem',
                                            fontSize: '0.88rem',
                                            lineHeight: 1.5,
                                        }}>
                                            {entry.description}
                                        </p>
                                    )}
                                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                                        <button onClick={() => handleEdit(entry)} style={{ ...adminSecondaryBtnStyle, flex: 1 }}>
                                            <Edit2 size={14} /> Edit
                                        </button>
                                        <button onClick={() => handleDelete(entry)} style={{ ...adminDangerBtnStyle, flex: 1 }}>
                                            <Trash2 size={14} /> Delete
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
