"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Plus, Trash2, Edit2, ArrowLeft, X, Upload, MessageSquare, User } from 'lucide-react';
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

export default function AdminTestimonialsPage() {
    const [testimonials, setTestimonials] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    // Form state
    const [formData, setFormData] = useState({
        id: null,
        name: '',
        message: '',
        profile_picture_url: '',
        imageFile: null,
        imagePreview: ''
    });

    useEffect(() => {
        fetchTestimonials();
    }, []);

    const fetchTestimonials = async () => {
        try {
            const { data, error } = await supabase
                .from('testimonials')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;
            setTestimonials(data || []);
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to fetch testimonials: ' + error.message });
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
        const fileName = `testimonial_${Date.now()}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
            .from('testimonials')
            .upload(fileName, file);

        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage
            .from('testimonials')
            .getPublicUrl(fileName);

        return urlData.publicUrl;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!formData.name.trim() || !formData.message.trim()) {
            setMessage({ type: 'error', text: 'Name and message are required' });
            return;
        }

        setUploading(true);
        setMessage({ type: '', text: '' });

        try {
            let profilePictureUrl = formData.profile_picture_url;

            // Upload new image if selected
            if (formData.imageFile) {
                profilePictureUrl = await uploadImage(formData.imageFile);
            }

            const dataToSave = {
                name: formData.name.trim(),
                message: formData.message.trim(),
                profile_picture_url: profilePictureUrl,
                updated_at: new Date().toISOString()
            };

            if (formData.id) {
                // Update existing
                const { error } = await supabase
                    .from('testimonials')
                    .update(dataToSave)
                    .eq('id', formData.id);

                if (error) throw error;
                setMessage({ type: 'success', text: 'Testimonial updated successfully!' });
            } else {
                // Create new
                const { error } = await supabase
                    .from('testimonials')
                    .insert(dataToSave);

                if (error) throw error;
                setMessage({ type: 'success', text: 'Testimonial added successfully!' });
            }

            // Reset form and refresh
            resetForm();
            fetchTestimonials();
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to save: ' + error.message });
        } finally {
            setUploading(false);
        }
    };

    const handleEdit = (testimonial) => {
        setFormData({
            id: testimonial.id,
            name: testimonial.name,
            message: testimonial.message,
            profile_picture_url: testimonial.profile_picture_url || '',
            imageFile: null,
            imagePreview: testimonial.profile_picture_url || ''
        });
        setShowForm(true);
    };

    const handleDelete = async (testimonial) => {
        if (!confirm(`Are you sure you want to delete testimonial from "${testimonial.name}"?`)) return;

        try {
            // Delete from database
            const { error } = await supabase
                .from('testimonials')
                .delete()
                .eq('id', testimonial.id);

            if (error) throw error;

            // Try to delete image from storage
            if (testimonial.profile_picture_url) {
                const urlParts = testimonial.profile_picture_url.split('/');
                const fileName = urlParts[urlParts.length - 1];
                await supabase.storage.from('testimonials').remove([fileName]);
            }

            setMessage({ type: 'success', text: 'Testimonial deleted successfully!' });
            fetchTestimonials();
        } catch (error) {
            setMessage({ type: 'error', text: 'Delete failed: ' + error.message });
        }
    };

    const resetForm = () => {
        setFormData({
            id: null,
            name: '',
            message: '',
            profile_picture_url: '',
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
                                Testimonials
                            </h1>
                            <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.35rem', fontSize: '0.92rem' }}>
                                Manage student and alumni testimonials
                            </p>
                        </div>
                        {!showForm && (
                            <button onClick={() => setShowForm(true)} style={adminPrimaryBtnStyle}>
                                <Plus size={16} /> Add Testimonial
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
                                {formData.id ? 'Edit Testimonial' : 'Add New Testimonial'}
                            </h2>
                            <button
                                onClick={resetForm}
                                style={{ background: 'transparent', border: 'none', color: ADMIN_TOKENS.textMuted, cursor: 'pointer', padding: '0.35rem' }}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 240px', gap: '1.5rem' }}>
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
                                            Message *
                                        </label>
                                        <textarea
                                            value={formData.message}
                                            onChange={(e) => setFormData(prev => ({ ...prev, message: e.target.value }))}
                                            placeholder="Enter testimonial message"
                                            rows={6}
                                            required
                                            style={{ ...adminInputStyle, resize: 'vertical' }}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                        Profile Picture
                                    </label>
                                    <div
                                        style={{
                                            width: '100%',
                                            height: '240px',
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
                                        onClick={() => document.getElementById('profile-upload').click()}
                                    >
                                        {formData.imagePreview ? (
                                            <img
                                                src={formData.imagePreview}
                                                alt="Preview"
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            />
                                        ) : (
                                            <>
                                                <User size={34} color={ADMIN_TOKENS.textDim} />
                                                <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.75rem', fontSize: '0.84rem', textAlign: 'center', padding: '0 0.75rem' }}>
                                                    Click to upload profile picture
                                                </p>
                                            </>
                                        )}
                                        <input
                                            id="profile-upload"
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
                        Loading testimonials...
                    </div>
                ) : testimonials.length === 0 ? (
                    <div style={{ ...adminCardStyle, textAlign: 'center', padding: '3.5rem', borderStyle: 'dashed' }}>
                        <MessageSquare size={36} color={ADMIN_TOKENS.textDim} />
                        <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.75rem', marginBottom: 0 }}>
                            No testimonials yet. Add your first testimonial.
                        </p>
                    </div>
                ) : (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))',
                        gap: '1.25rem',
                    }}>
                        {testimonials.map((testimonial) => (
                            <div
                                key={testimonial.id}
                                style={{
                                    ...adminCardStyle,
                                    display: 'flex',
                                    flexDirection: 'column',
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '0.85rem' }}>
                                    {testimonial.profile_picture_url ? (
                                        <img
                                            src={testimonial.profile_picture_url}
                                            alt={testimonial.name}
                                            style={{
                                                width: '52px',
                                                height: '52px',
                                                borderRadius: '50%',
                                                objectFit: 'cover',
                                                border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                                            }}
                                        />
                                    ) : (
                                        <div style={{
                                            width: '52px',
                                            height: '52px',
                                            borderRadius: '50%',
                                            background: ADMIN_TOKENS.surfaceAlt,
                                            border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                        }}>
                                            <User size={22} color={ADMIN_TOKENS.textMuted} />
                                        </div>
                                    )}
                                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>
                                        {testimonial.name}
                                    </h3>
                                </div>
                                <p style={{
                                    color: ADMIN_TOKENS.textMuted,
                                    margin: '0 0 1.15rem',
                                    fontSize: '0.9rem',
                                    lineHeight: 1.55,
                                    flex: 1,
                                }}>
                                    &ldquo;{testimonial.message}&rdquo;
                                </p>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <button onClick={() => handleEdit(testimonial)} style={{ ...adminSecondaryBtnStyle, flex: 1 }}>
                                        <Edit2 size={14} /> Edit
                                    </button>
                                    <button onClick={() => handleDelete(testimonial)} style={{ ...adminDangerBtnStyle, flex: 1 }}>
                                        <Trash2 size={14} /> Delete
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
