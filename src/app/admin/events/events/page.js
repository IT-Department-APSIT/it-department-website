"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Plus, Trash2, Edit2, ArrowLeft, X, Upload, Calendar, MapPin, Image as ImageIcon, Award } from 'lucide-react';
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

export default function AdminEventsManagePage() {
    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    // Form state
    const [formData, setFormData] = useState({
        id: null,
        event_name: '',
        description: '',
        event_type: '',
        event_date: '',
        venue: '',
        registration_url: '',
        poster_url: '',
        posterFile: null,
        posterPreview: '',
        media_urls: [],
        mediaFiles: [],
        mediaPreviews: []
    });

    useEffect(() => {
        fetchEvents();
    }, []);

    const fetchEvents = async () => {
        try {
            const { data, error } = await supabase
                .from('events')
                .select('*')
                .order('event_date', { ascending: false });

            if (error) throw error;
            setEvents(data || []);
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to fetch events: ' + error.message });
        } finally {
            setLoading(false);
        }
    };

    const handlePosterSelect = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setMessage({ type: 'error', text: 'Please select an image file for poster' });
            return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
            setFormData(prev => ({
                ...prev,
                posterFile: file,
                posterPreview: reader.result
            }));
        };
        reader.readAsDataURL(file);
    };

    const handleMediaSelect = (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;

        const validFiles = files.filter(file =>
            file.type.startsWith('image/') || file.type.startsWith('video/')
        );

        if (validFiles.length !== files.length) {
            setMessage({ type: 'error', text: 'Only image and video files are allowed' });
        }

        const previews = [];
        let loadedCount = 0;

        validFiles.forEach(file => {
            const reader = new FileReader();
            reader.onloadend = () => {
                previews.push({ file, preview: reader.result, type: file.type });
                loadedCount++;

                if (loadedCount === validFiles.length) {
                    setFormData(prev => ({
                        ...prev,
                        mediaFiles: [...prev.mediaFiles, ...validFiles],
                        mediaPreviews: [...prev.mediaPreviews, ...previews]
                    }));
                }
            };
            reader.readAsDataURL(file);
        });
    };

    const removeMedia = (index) => {
        setFormData(prev => ({
            ...prev,
            mediaFiles: prev.mediaFiles.filter((_, i) => i !== index),
            mediaPreviews: prev.mediaPreviews.filter((_, i) => i !== index)
        }));
    };

    const removeExistingMedia = (index) => {
        setFormData(prev => ({
            ...prev,
            media_urls: prev.media_urls.filter((_, i) => i !== index)
        }));
    };

    const uploadFile = async (file, bucket) => {
        const fileExt = file.name.split('.').pop();
        const fileName = `${bucket}_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
            .from(bucket)
            .upload(fileName, file);

        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage
            .from(bucket)
            .getPublicUrl(fileName);

        return urlData.publicUrl;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!formData.event_name.trim()) {
            setMessage({ type: 'error', text: 'Event name is required' });
            return;
        }

        setUploading(true);
        setMessage({ type: '', text: '' });

        try {
            let posterUrl = formData.poster_url;
            let mediaUrls = formData.media_urls;

            // Upload poster if new file selected
            if (formData.posterFile) {
                posterUrl = await uploadFile(formData.posterFile, 'event-posters');
            }

            // Upload media files if any
            if (formData.mediaFiles.length > 0) {
                const uploadedMediaUrls = await Promise.all(
                    formData.mediaFiles.map(file => uploadFile(file, 'event-media'))
                );
                mediaUrls = [...mediaUrls, ...uploadedMediaUrls];
            }

            const dataToSave = {
                event_name: formData.event_name.trim(),
                description: formData.description.trim(),
                event_type: formData.event_type.trim(),
                event_date: formData.event_date || null,
                venue: formData.venue.trim(),
                registration_url: formData.registration_url.trim(),
                poster_url: posterUrl,
                media_urls: mediaUrls,
                updated_at: new Date().toISOString()
            };

            if (formData.id) {
                // Update existing
                const { error } = await supabase
                    .from('events')
                    .update(dataToSave)
                    .eq('id', formData.id);

                if (error) throw error;
                setMessage({ type: 'success', text: 'Event updated successfully!' });
            } else {
                // Create new
                const { error } = await supabase
                    .from('events')
                    .insert(dataToSave);

                if (error) throw error;
                setMessage({ type: 'success', text: 'Event created successfully!' });
            }

            resetForm();
            fetchEvents();
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to save: ' + error.message });
        } finally {
            setUploading(false);
        }
    };

    const handleEdit = (event) => {
        setFormData({
            id: event.id,
            event_name: event.event_name,
            description: event.description || '',
            event_type: event.event_type || '',
            event_date: event.event_date || '',
            venue: event.venue || '',
            registration_url: event.registration_url || '',
            poster_url: event.poster_url || '',
            posterFile: null,
            posterPreview: event.poster_url || '',
            media_urls: event.media_urls || [],
            mediaFiles: [],
            mediaPreviews: []
        });
        setShowForm(true);
    };

    const handleDelete = async (event) => {
        if (!confirm(`Are you sure you want to delete "${event.event_name}"?`)) return;

        try {
            const { error } = await supabase
                .from('events')
                .delete()
                .eq('id', event.id);

            if (error) throw error;

            setMessage({ type: 'success', text: 'Event deleted successfully!' });
            fetchEvents();
        } catch (error) {
            setMessage({ type: 'error', text: 'Delete failed: ' + error.message });
        }
    };

    const resetForm = () => {
        setFormData({
            id: null,
            event_name: '',
            description: '',
            event_type: '',
            event_date: '',
            venue: '',
            registration_url: '',
            poster_url: '',
            posterFile: null,
            posterPreview: '',
            media_urls: [],
            mediaFiles: [],
            mediaPreviews: []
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
            <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
                <div style={{ marginBottom: '1.75rem' }}>
                    <Link
                        href="/admin/events"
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
                        <ArrowLeft size={16} /> Back to Events Management
                    </Link>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                        <div>
                            <h1 style={{ fontSize: '1.75rem', fontWeight: 700, margin: 0 }}>
                                Create / Manage Events
                            </h1>
                            <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.35rem', fontSize: '0.92rem' }}>
                                Add and manage department events
                            </p>
                        </div>
                        {!showForm && (
                            <button onClick={() => setShowForm(true)} style={adminPrimaryBtnStyle}>
                                <Plus size={16} /> Create Event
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
                                {formData.id ? 'Edit Event' : 'Create New Event'}
                            </h2>
                            <button
                                onClick={resetForm}
                                style={{ background: 'transparent', border: 'none', color: ADMIN_TOKENS.textMuted, cursor: 'pointer', padding: '0.35rem' }}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                                    <div>
                                        <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                            Event Name *
                                        </label>
                                        <input
                                            type="text"
                                            value={formData.event_name}
                                            onChange={(e) => setFormData(prev => ({ ...prev, event_name: e.target.value }))}
                                            placeholder="Enter event name"
                                            required
                                            style={adminInputStyle}
                                        />
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                            Event Type
                                        </label>
                                        <input
                                            type="text"
                                            value={formData.event_type}
                                            onChange={(e) => setFormData(prev => ({ ...prev, event_type: e.target.value }))}
                                            placeholder="e.g., Workshop, Seminar, Competition"
                                            style={adminInputStyle}
                                        />
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                            Date
                                        </label>
                                        <input
                                            type="date"
                                            value={formData.event_date}
                                            onChange={(e) => setFormData(prev => ({ ...prev, event_date: e.target.value }))}
                                            style={{ ...adminInputStyle, colorScheme: 'light' }}
                                        />
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                            Venue
                                        </label>
                                        <input
                                            type="text"
                                            value={formData.venue}
                                            onChange={(e) => setFormData(prev => ({ ...prev, venue: e.target.value }))}
                                            placeholder="Enter venue"
                                            style={adminInputStyle}
                                        />
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                            Registration URL (Optional)
                                        </label>
                                        <input
                                            type="url"
                                            value={formData.registration_url}
                                            onChange={(e) => setFormData(prev => ({ ...prev, registration_url: e.target.value }))}
                                            placeholder="https://example.com/register"
                                            style={adminInputStyle}
                                        />
                                    </div>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                                    <div>
                                        <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                            Description
                                        </label>
                                        <textarea
                                            value={formData.description}
                                            onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                            placeholder="Enter event description"
                                            rows={8}
                                            style={{ ...adminInputStyle, resize: 'vertical' }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                    Event Poster
                                </label>
                                <div
                                    style={{
                                        width: '100%',
                                        height: '260px',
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
                                    onClick={() => document.getElementById('poster-upload').click()}
                                >
                                    {formData.posterPreview ? (
                                        <img
                                            src={formData.posterPreview}
                                            alt="Poster preview"
                                            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                        />
                                    ) : (
                                        <>
                                            <Upload size={34} color={ADMIN_TOKENS.textDim} />
                                            <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.75rem', fontSize: '0.88rem' }}>
                                                Click to upload event poster
                                            </p>
                                        </>
                                    )}
                                    <input
                                        id="poster-upload"
                                        type="file"
                                        accept="image/*"
                                        onChange={handlePosterSelect}
                                        style={{ display: 'none' }}
                                    />
                                </div>
                            </div>

                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                    Event Media (Images/Videos)
                                </label>

                                {formData.media_urls && formData.media_urls.length > 0 && (
                                    <div style={{ marginBottom: '1.25rem' }}>
                                        <p style={{ color: ADMIN_TOKENS.textMuted, margin: '0 0 0.65rem', fontSize: '0.86rem', fontWeight: 500 }}>
                                            Uploaded Media ({formData.media_urls.length} file{formData.media_urls.length !== 1 ? 's' : ''})
                                        </p>
                                        <div style={{
                                            display: 'grid',
                                            gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                                            gap: '0.85rem',
                                            padding: '0.85rem',
                                            background: ADMIN_TOKENS.surfaceInput,
                                            borderRadius: ADMIN_TOKENS.radiusControl,
                                            border: `1px solid ${ADMIN_TOKENS.border}`,
                                        }}>
                                            {formData.media_urls.map((url, idx) => {
                                                const isVideo = url.match(/\.(mp4|webm|ogg|mov)$/i);
                                                return (
                                                    <div key={`existing-${idx}`} style={{
                                                        position: 'relative',
                                                        borderRadius: ADMIN_TOKENS.radiusControl,
                                                        overflow: 'hidden',
                                                        border: `1px solid ${ADMIN_TOKENS.border}`,
                                                    }}>
                                                        {isVideo ? (
                                                            <video src={url} style={{ width: '100%', height: '140px', objectFit: 'cover', display: 'block' }} />
                                                        ) : (
                                                            <img src={url} alt={`Existing media ${idx + 1}`} style={{ width: '100%', height: '140px', objectFit: 'cover', display: 'block' }} />
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                removeExistingMedia(idx);
                                                            }}
                                                            title="Remove this media"
                                                            style={{
                                                                position: 'absolute',
                                                                top: '0.4rem',
                                                                right: '0.4rem',
                                                                background: ADMIN_TOKENS.dangerSolid,
                                                                border: 'none',
                                                                borderRadius: '50%',
                                                                width: '26px',
                                                                height: '26px',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                cursor: 'pointer',
                                                                color: '#fff',
                                                            }}
                                                        >
                                                            <Trash2 size={13} />
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                <div
                                    style={{
                                        width: '100%',
                                        minHeight: '140px',
                                        border: `1px dashed ${ADMIN_TOKENS.borderStrong}`,
                                        borderRadius: ADMIN_TOKENS.radiusControl,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        cursor: 'pointer',
                                        background: ADMIN_TOKENS.surfaceInput,
                                        padding: '1rem',
                                    }}
                                    onClick={() => document.getElementById('media-upload').click()}
                                >
                                    <Upload size={32} color={ADMIN_TOKENS.textDim} />
                                    <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.5rem', marginBottom: 0, textAlign: 'center', fontSize: '0.88rem' }}>
                                        Click to upload {formData.media_urls && formData.media_urls.length > 0 ? 'more' : ''} media files (multiple allowed)
                                    </p>
                                    <input
                                        id="media-upload"
                                        type="file"
                                        accept="image/*,video/*"
                                        multiple
                                        onChange={handleMediaSelect}
                                        style={{ display: 'none' }}
                                    />
                                </div>

                                {formData.mediaPreviews.length > 0 && (
                                    <div style={{ marginTop: '1rem' }}>
                                        <p style={{ color: ADMIN_TOKENS.textMuted, margin: '0 0 0.65rem', fontSize: '0.86rem', fontWeight: 500 }}>
                                            New Media to Upload ({formData.mediaPreviews.length} file{formData.mediaPreviews.length !== 1 ? 's' : ''})
                                        </p>
                                        <div style={{
                                            display: 'grid',
                                            gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                                            gap: '0.85rem',
                                        }}>
                                            {formData.mediaPreviews.map((item, idx) => (
                                                <div key={idx} style={{
                                                    position: 'relative',
                                                    borderRadius: ADMIN_TOKENS.radiusControl,
                                                    overflow: 'hidden',
                                                    border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                                                }}>
                                                    {item.type.startsWith('image/') ? (
                                                        <img src={item.preview} alt={`Media ${idx + 1}`} style={{ width: '100%', height: '140px', objectFit: 'cover', display: 'block' }} />
                                                    ) : (
                                                        <video src={item.preview} style={{ width: '100%', height: '140px', objectFit: 'cover', display: 'block' }} />
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            removeMedia(idx);
                                                        }}
                                                        style={{
                                                            position: 'absolute',
                                                            top: '0.4rem',
                                                            right: '0.4rem',
                                                            background: ADMIN_TOKENS.dangerSolid,
                                                            border: 'none',
                                                            borderRadius: '50%',
                                                            width: '26px',
                                                            height: '26px',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            cursor: 'pointer',
                                                            color: '#fff',
                                                        }}
                                                    >
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div style={{ display: 'flex', gap: '0.75rem' }}>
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
                                    {uploading ? 'Saving...' : (formData.id ? 'Update Event' : 'Create Event')}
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
                        Loading events...
                    </div>
                ) : events.length === 0 ? (
                    <div style={{ ...adminCardStyle, textAlign: 'center', padding: '3.5rem', borderStyle: 'dashed' }}>
                        <Calendar size={36} color={ADMIN_TOKENS.textDim} />
                        <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.75rem', marginBottom: 0 }}>
                            No events yet. Create your first event.
                        </p>
                    </div>
                ) : (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
                        gap: '1.25rem',
                    }}>
                        {events.map((event) => (
                            <div
                                key={event.id}
                                style={{
                                    ...adminCardStyle,
                                    padding: 0,
                                    overflow: 'hidden',
                                    display: 'flex',
                                    flexDirection: 'column',
                                }}
                            >
                                {event.poster_url && (
                                    <div style={{ width: '100%', height: '190px', background: ADMIN_TOKENS.surfaceInput }}>
                                        <img
                                            src={event.poster_url}
                                            alt={event.event_name}
                                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                        />
                                    </div>
                                )}
                                <div style={{ padding: '1.25rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.45rem' }}>
                                        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>
                                            {event.event_name}
                                        </h3>
                                        {event.event_type && (
                                            <span style={{
                                                padding: '0.18rem 0.55rem',
                                                background: ADMIN_TOKENS.surfaceAlt,
                                                border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                                                borderRadius: ADMIN_TOKENS.radiusControl,
                                                color: ADMIN_TOKENS.accent,
                                                fontSize: '0.75rem',
                                                fontWeight: 500,
                                                whiteSpace: 'nowrap',
                                            }}>
                                                {event.event_type}
                                            </span>
                                        )}
                                    </div>
                                    {event.description && (
                                        <p style={{ color: ADMIN_TOKENS.textMuted, margin: '0 0 0.85rem', fontSize: '0.88rem', lineHeight: 1.5 }}>
                                            {event.description}
                                        </p>
                                    )}
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '1rem', fontSize: '0.84rem', color: ADMIN_TOKENS.textMuted }}>
                                        {event.event_date && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                                <Calendar size={14} />
                                                {new Date(event.event_date).toLocaleDateString('en-US', {
                                                    year: 'numeric',
                                                    month: 'long',
                                                    day: 'numeric',
                                                })}
                                            </div>
                                        )}
                                        {event.venue && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                                <MapPin size={14} />
                                                {event.venue}
                                            </div>
                                        )}
                                        {event.media_urls && event.media_urls.length > 0 && (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                                <ImageIcon size={14} />
                                                {event.media_urls.length} media file(s)
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                                        <button onClick={() => handleEdit(event)} style={{ ...adminSecondaryBtnStyle, flex: 1 }}>
                                            <Edit2 size={14} /> Edit
                                        </button>
                                        <button onClick={() => handleDelete(event)} style={{ ...adminDangerBtnStyle, flex: 1 }}>
                                            <Trash2 size={14} /> Delete
                                        </button>
                                        <Link
                                            href={`/admin/certificates/new?eventId=${event.id}`}
                                            style={{ ...adminSecondaryBtnStyle, flex: 1, color: ADMIN_TOKENS.accent }}
                                            title="Generate certificates for this event"
                                        >
                                            <Award size={14} /> Certs
                                        </Link>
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
