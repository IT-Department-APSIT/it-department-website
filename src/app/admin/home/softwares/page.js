"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Plus, Trash2, Edit2, ArrowLeft, X, Code, ExternalLink } from 'lucide-react';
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

export default function AdminDepartmentSoftwaresPage() {
    const [softwares, setSoftwares] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    // Form state
    const [formData, setFormData] = useState({
        id: null,
        project_name: '',
        tagline: '',
        description: '',
        tech_stack: '',
        live_link: '',
        team_member_1: '',
        team_member_2: '',
        team_member_3: '',
        team_member_4: ''
    });

    useEffect(() => {
        fetchSoftwares();
    }, []);

    const fetchSoftwares = async () => {
        try {
            const { data, error } = await supabase
                .from('department_softwares')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;
            setSoftwares(data || []);
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to fetch softwares: ' + error.message });
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!formData.project_name.trim()) {
            setMessage({ type: 'error', text: 'Project name is required' });
            return;
        }

        setSaving(true);
        setMessage({ type: '', text: '' });

        try {
            // Convert comma-separated tech stack to array
            const techStackArray = formData.tech_stack
                .split(',')
                .map(item => item.trim())
                .filter(item => item.length > 0);

            const dataToSave = {
                project_name: formData.project_name.trim(),
                tagline: formData.tagline.trim(),
                description: formData.description.trim(),
                tech_stack: techStackArray,
                live_link: formData.live_link.trim() || null,
                team_member_1: formData.team_member_1.trim() || null,
                team_member_2: formData.team_member_2.trim() || null,
                team_member_3: formData.team_member_3.trim() || null,
                team_member_4: formData.team_member_4.trim() || null,
                updated_at: new Date().toISOString()
            };

            if (formData.id) {
                // Update existing
                const { error } = await supabase
                    .from('department_softwares')
                    .update(dataToSave)
                    .eq('id', formData.id);

                if (error) throw error;
                setMessage({ type: 'success', text: 'Software updated successfully!' });
            } else {
                // Create new
                const { error } = await supabase
                    .from('department_softwares')
                    .insert(dataToSave);

                if (error) throw error;
                setMessage({ type: 'success', text: 'Software added successfully!' });
            }

            // Reset form and refresh
            resetForm();
            fetchSoftwares();
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to save: ' + error.message });
        } finally {
            setSaving(false);
        }
    };

    const handleEdit = (software) => {
        setFormData({
            id: software.id,
            project_name: software.project_name,
            tagline: software.tagline || '',
            description: software.description || '',
            tech_stack: software.tech_stack ? software.tech_stack.join(', ') : '',
            live_link: software.live_link || '',
            team_member_1: software.team_member_1 || '',
            team_member_2: software.team_member_2 || '',
            team_member_3: software.team_member_3 || '',
            team_member_4: software.team_member_4 || ''
        });
        setShowForm(true);
    };

    const handleDelete = async (software) => {
        if (!confirm(`Are you sure you want to delete "${software.project_name}"?`)) return;

        try {
            const { error } = await supabase
                .from('department_softwares')
                .delete()
                .eq('id', software.id);

            if (error) throw error;

            setMessage({ type: 'success', text: 'Software deleted successfully!' });
            fetchSoftwares();
        } catch (error) {
            setMessage({ type: 'error', text: 'Delete failed: ' + error.message });
        }
    };

    const resetForm = () => {
        setFormData({
            id: null,
            project_name: '',
            tagline: '',
            description: '',
            tech_stack: '',
            live_link: '',
            team_member_1: '',
            team_member_2: '',
            team_member_3: '',
            team_member_4: ''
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
                                Department Created Softwares
                            </h1>
                            <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.35rem', fontSize: '0.92rem' }}>
                                Showcase projects developed by the department
                            </p>
                        </div>
                        {!showForm && (
                            <button onClick={() => setShowForm(true)} style={adminPrimaryBtnStyle}>
                                <Plus size={16} /> Add Software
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
                                {formData.id ? 'Edit Software' : 'Add New Software'}
                            </h2>
                            <button
                                onClick={resetForm}
                                style={{ background: 'transparent', border: 'none', color: ADMIN_TOKENS.textMuted, cursor: 'pointer', padding: '0.35rem' }}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                        Project Name *
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.project_name}
                                        onChange={(e) => setFormData(prev => ({ ...prev, project_name: e.target.value }))}
                                        placeholder="Enter project name"
                                        required
                                        style={adminInputStyle}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                        Tagline
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.tagline}
                                        onChange={(e) => setFormData(prev => ({ ...prev, tagline: e.target.value }))}
                                        placeholder="Enter tagline"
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
                                        rows={4}
                                        style={{ ...adminInputStyle, resize: 'vertical' }}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                        Tech Stack (comma-separated)
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.tech_stack}
                                        onChange={(e) => setFormData(prev => ({ ...prev, tech_stack: e.target.value }))}
                                        placeholder="React, Node.js, MongoDB, etc."
                                        style={adminInputStyle}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                        Live Project Link
                                    </label>
                                    <input
                                        type="url"
                                        value={formData.live_link}
                                        onChange={(e) => setFormData(prev => ({ ...prev, live_link: e.target.value }))}
                                        placeholder="https://your-project-url.com"
                                        style={adminInputStyle}
                                    />
                                    <p style={{ color: ADMIN_TOKENS.textDim, fontSize: '0.78rem', marginTop: '0.3rem', marginBottom: 0 }}>
                                        Optional. Add the URL of the deployed project to show a &quot;Live&quot; link.
                                    </p>
                                </div>

                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 500, fontSize: '0.88rem', color: ADMIN_TOKENS.textMuted }}>
                                        Team Members (up to 4)
                                    </label>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                                        <input
                                            type="text"
                                            value={formData.team_member_1}
                                            onChange={(e) => setFormData(prev => ({ ...prev, team_member_1: e.target.value }))}
                                            placeholder="Team Member 1"
                                            style={adminInputStyle}
                                        />
                                        <input
                                            type="text"
                                            value={formData.team_member_2}
                                            onChange={(e) => setFormData(prev => ({ ...prev, team_member_2: e.target.value }))}
                                            placeholder="Team Member 2"
                                            style={adminInputStyle}
                                        />
                                        <input
                                            type="text"
                                            value={formData.team_member_3}
                                            onChange={(e) => setFormData(prev => ({ ...prev, team_member_3: e.target.value }))}
                                            placeholder="Team Member 3"
                                            style={adminInputStyle}
                                        />
                                        <input
                                            type="text"
                                            value={formData.team_member_4}
                                            onChange={(e) => setFormData(prev => ({ ...prev, team_member_4: e.target.value }))}
                                            placeholder="Team Member 4"
                                            style={adminInputStyle}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem' }}>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    style={{
                                        ...adminPrimaryBtnStyle,
                                        padding: '0.65rem 1.5rem',
                                        cursor: saving ? 'not-allowed' : 'pointer',
                                        opacity: saving ? 0.65 : 1,
                                    }}
                                >
                                    {saving ? 'Saving...' : (formData.id ? 'Update' : 'Add')}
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
                        Loading softwares...
                    </div>
                ) : softwares.length === 0 ? (
                    <div style={{ ...adminCardStyle, textAlign: 'center', padding: '3.5rem', borderStyle: 'dashed' }}>
                        <Code size={36} color={ADMIN_TOKENS.textDim} />
                        <p style={{ color: ADMIN_TOKENS.textMuted, marginTop: '0.75rem', marginBottom: 0 }}>
                            No softwares yet. Add your first project.
                        </p>
                    </div>
                ) : (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))',
                        gap: '1.25rem',
                    }}>
                        {softwares.map((software) => (
                            <div
                                key={software.id}
                                style={{ ...adminCardStyle, display: 'flex', flexDirection: 'column' }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.4rem' }}>
                                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>
                                        {software.project_name}
                                    </h3>
                                    {software.live_link && (
                                        <a
                                            href={software.live_link}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => e.stopPropagation()}
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '0.3rem',
                                                padding: '0.2rem 0.55rem',
                                                background: ADMIN_TOKENS.surfaceAlt,
                                                border: `1px solid ${ADMIN_TOKENS.borderStrong}`,
                                                borderRadius: ADMIN_TOKENS.radiusControl,
                                                color: ADMIN_TOKENS.success,
                                                fontSize: '0.76rem',
                                                fontWeight: 600,
                                                textDecoration: 'none',
                                            }}
                                        >
                                            <ExternalLink size={11} /> Live
                                        </a>
                                    )}
                                </div>
                                {software.tagline && (
                                    <p style={{ color: ADMIN_TOKENS.accent, margin: '0 0 0.65rem', fontSize: '0.88rem', fontWeight: 500 }}>
                                        {software.tagline}
                                    </p>
                                )}
                                {software.description && (
                                    <p style={{ color: ADMIN_TOKENS.textMuted, margin: '0 0 0.85rem', fontSize: '0.88rem', lineHeight: 1.5 }}>
                                        {software.description}
                                    </p>
                                )}
                                {software.tech_stack && software.tech_stack.length > 0 && (
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.85rem' }}>
                                        {software.tech_stack.map((tech, idx) => (
                                            <span
                                                key={idx}
                                                style={{
                                                    padding: '0.2rem 0.55rem',
                                                    background: ADMIN_TOKENS.surfaceAlt,
                                                    border: `1px solid ${ADMIN_TOKENS.border}`,
                                                    borderRadius: ADMIN_TOKENS.radiusControl,
                                                    color: ADMIN_TOKENS.textMuted,
                                                    fontSize: '0.76rem',
                                                    fontWeight: 500,
                                                }}
                                            >
                                                {tech}
                                            </span>
                                        ))}
                                    </div>
                                )}
                                {(software.team_member_1 || software.team_member_2 || software.team_member_3 || software.team_member_4) && (
                                    <div style={{ marginBottom: '1rem', fontSize: '0.84rem', color: ADMIN_TOKENS.textMuted }}>
                                        <span style={{ color: ADMIN_TOKENS.textDim, fontWeight: 500 }}>Team: </span>
                                        {[software.team_member_1, software.team_member_2, software.team_member_3, software.team_member_4]
                                            .filter(Boolean)
                                            .join(', ')}
                                    </div>
                                )}
                                <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                                    <button onClick={() => handleEdit(software)} style={{ ...adminSecondaryBtnStyle, flex: 1 }}>
                                        <Edit2 size={14} /> Edit
                                    </button>
                                    <button onClick={() => handleDelete(software)} style={{ ...adminDangerBtnStyle, flex: 1 }}>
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
