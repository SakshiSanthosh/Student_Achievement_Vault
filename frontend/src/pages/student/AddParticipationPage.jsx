import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { participationService } from '../../services/participationService';
import { userService } from '../../services/userService';
import { FileUpload } from '../../components/common/FileUpload';
import { CertificateViewer } from '../../components/certificates/CertificateViewer';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  FileCheck2,
  ArrowLeft,
  Calendar,
  Building2,
  MapPin,
  Users,
  User,
  Search,
  Plus,
  X,
  CheckCircle2,
  AlertCircle,
  Info,
  Loader2,
  Eye,
} from 'lucide-react';

const CATEGORIES = ['Technical', 'Sports', 'Cultural', 'Academic', 'Other'];
const LEVELS = ['College', 'State', 'National', 'International'];

export const AddParticipationPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { id: routeEditId } = useParams();
  const [searchParams] = useSearchParams();
  const editId = routeEditId || searchParams.get('editId');
  const { success, error: toastError } = useToast();

  const [isEditMode, setIsEditMode] = useState(false);
  const [loadingRecord, setLoadingRecord] = useState(Boolean(editId));
  const [loadError, setLoadError] = useState('');

  const [formData, setFormData] = useState({
    event_name: '',
    category: 'Technical',
    level: 'College',
    event_date: new Date().toISOString().split('T')[0],
    organizer_name: '',
    place: '',
    description: '',
    participation_type: 'Individual',
    team_name: '',
    members: [],
    certificate_file_id: '',
  });

  const [certFileState, setCertFileState] = useState(null); // { url, name, size, type, file }
  const [registeredStudents, setRegisteredStudents] = useState([]);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [isMemberDropdownOpen, setIsMemberDropdownOpen] = useState(false);
  const memberSearchRef = useRef(null);

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState('');
  const [showCertPreview, setShowCertPreview] = useState(false);

  // Load active students for optional team member tagging
  useEffect(() => {
    userService
      .getUsers({ role: 'Student', is_active: true })
      .then((list) => {
        if (Array.isArray(list)) {
          setRegisteredStudents(list.filter((u) => u.role === 'STUDENT' && u.is_active !== false));
        }
      })
      .catch(() => setRegisteredStudents([]));
  }, []);

  // Ensure current student appears in team list when Team mode is toggled on
  useEffect(() => {
    if (formData.participation_type === 'Team' && user && formData.members.length === 0 && !isEditMode) {
      setFormData((prev) => ({
        ...prev,
        members: [
          {
            user_id: user.user_id,
            name: user.name,
            usn: user.usn_or_emp_id,
            email: user.email,
            department: user.department || '',
            photo_url: user.photo_url || '',
            is_lead: true,
          },
        ],
      }));
    }
  }, [formData.participation_type, user, isEditMode, formData.members.length]);

  // Close team member search dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (memberSearchRef.current && !memberSearchRef.current.contains(e.target)) {
        setIsMemberDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Load existing participation record in edit mode
  useEffect(() => {
    if (!editId) return;
    setLoadingRecord(true);
    setLoadError('');
    participationService
      .getParticipationById(editId)
      .then((existing) => {
        setIsEditMode(true);
        setFormData({
          event_name: existing.event_name || '',
          category: existing.category || 'Technical',
          level: existing.level || 'College',
          event_date: existing.event_date || new Date().toISOString().split('T')[0],
          organizer_name: existing.organizer_name || '',
          place: existing.place || '',
          description: existing.description || '',
          participation_type: existing.participation_type || existing.type || 'Individual',
          team_name: existing.team_name || '',
          members: Array.isArray(existing.members) ? existing.members : [],
          certificate_file_id: existing.certificate_file_id || '',
        });
        if (existing.certificate_url || existing.certificate_file_id) {
          setCertFileState({
            url: existing.certificate_url || '',
            name: `${existing.event_name || 'Participation'}_Certificate`,
            size: 'Uploaded',
            type: String(existing.certificate_file_id || '').toLowerCase().endsWith('.pdf')
              ? 'application/pdf'
              : 'image/png',
          });
        }
      })
      .catch((err) => {
        setLoadError(err.message || 'Unable to load participation record for editing.');
      })
      .finally(() => setLoadingRecord(false));
  }, [editId]);

  const filteredMemberCandidates = useMemo(() => {
    const q = memberSearchQuery.trim().toLowerCase();
    const existingIds = new Set(formData.members.map((m) => Number(m.user_id)));
    return registeredStudents
      .filter((s) => !existingIds.has(Number(s.user_id)) && Number(s.user_id) !== Number(user?.user_id))
      .filter((s) =>
        !q ||
        (s.name || '').toLowerCase().includes(q) ||
        (s.usn_or_emp_id || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [registeredStudents, formData.members, memberSearchQuery, user?.user_id]);

  const handleAddMember = (student) => {
    setFormData((prev) => ({
      ...prev,
      members: [
        ...prev.members,
        {
          user_id: student.user_id,
          name: student.name,
          usn: student.usn_or_emp_id,
          email: student.email,
          department: student.department || '',
          photo_url: student.photo_url || '',
          is_lead: false,
        },
      ],
    }));
    setMemberSearchQuery('');
    setIsMemberDropdownOpen(false);
  };

  const handleRemoveMember = (memberUserId) => {
    if (Number(memberUserId) === Number(user?.user_id)) return;
    setFormData((prev) => ({
      ...prev,
      members: prev.members.filter((m) => Number(m.user_id) !== Number(memberUserId)),
    }));
  };

  const validateForm = () => {
    const nextErrors = {};
    if (!formData.event_name.trim()) {
      nextErrors.event_name = 'Event or competition name is required.';
    }
    if (!formData.organizer_name.trim()) {
      nextErrors.organizer_name = 'Institution or organizer name is required.';
    }
    if (!formData.category) {
      nextErrors.category = 'Please select an achievement category.';
    }
    if (!formData.event_date) {
      nextErrors.event_date = 'Please select the event date.';
    }
    if (!certFileState?.file && !formData.certificate_file_id) {
      nextErrors.certificate = 'Please upload your participation certificate (PDF, JPG, or PNG).';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!validateForm()) {
      toastError('Please complete all required participation fields and attach your certificate.');
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(certFileState?.file instanceof File ? 35 : 65);
    setUploadStage(
      certFileState?.file instanceof File
        ? 'Uploading participation certificate securely...'
        : 'Saving participation record...'
    );

    try {
      let certFileId = formData.certificate_file_id;
      if (certFileState?.file instanceof File) {
        const uploaded = await participationService.uploadCertificateFile(certFileState.file);
        certFileId = uploaded?.fileId || uploaded?.file_id;
        setUploadProgress(80);
        setUploadStage('Saving participation record directly...');
      }

      const payload = {
        event_name: formData.event_name.trim(),
        category: formData.category,
        level: formData.level,
        event_date: formData.event_date,
        organizer_name: formData.organizer_name.trim(),
        place: formData.place.trim(),
        description: formData.description.trim(),
        participation_type: formData.participation_type,
        team_name: formData.participation_type === 'Team' ? formData.team_name.trim() : '',
        members: formData.participation_type === 'Team' ? formData.members : [],
        certificate_file_id: certFileId,
      };

      if (isEditMode && editId) {
        await participationService.updateParticipation(editId, payload);
        setUploadProgress(100);
        success('Participation record updated directly.');
      } else {
        await participationService.createParticipation(payload);
        setUploadProgress(100);
        success('Participation recorded directly! No verification required.');
      }

      navigate('/student/my-achievements?tab=participations');
    } catch (err) {
      toastError(err.message || 'Unable to save participation record.');
    } finally {
      setIsSubmitting(false);
      setUploadProgress(0);
      setUploadStage('');
    }
  };

  if (loadingRecord) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-xs text-slate-500">
        <Loader2 className="w-7 h-7 animate-spin text-maroon-700" />
        <span>Loading participation details...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-2xl mx-auto p-6 bg-rose-50 border border-rose-200 rounded-3xl text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
        <p className="text-sm font-semibold text-rose-900">{loadError}</p>
        <button
          type="button"
          onClick={() => navigate('/student/my-achievements?tab=participations')}
          className="px-4 py-2 bg-white border border-rose-300 rounded-xl text-xs font-bold text-rose-800 hover:bg-rose-100 transition"
        >
          Back to My Achievements
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-sky-50 text-sky-700 border border-sky-200 shrink-0">
            <FileCheck2 className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display">
              {isEditMode ? 'Edit Participation Record' : 'Add Participation Certificate'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Document workshops, hackathons, seminars, or events you participated in without needing Coordinator approval.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('/student/my-achievements?tab=participations')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition self-start sm:self-auto"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>View Participations</span>
        </button>
      </div>

      {/* Direct Record Notice */}
      <div className="p-4 rounded-2xl bg-sky-50/90 border border-sky-200 flex items-start gap-3 text-xs text-sky-900">
        <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">Self-Recorded • No Coordinator, HOD, or Admin Verification Required</p>
          <p className="text-sky-800/90 mt-0.5 leading-relaxed">
            Participation certificates are saved directly to your personal repository and do not enter the verification queue. For prize or award milestones requiring official verification, use{' '}
            <button
              type="button"
              onClick={() => navigate('/student/add-achievement')}
              className="underline font-bold text-maroon-700 hover:text-maroon-900"
            >
              Add Achievement
            </button>.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-card">
        {/* Participation Type */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-2">
            Participation Type
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isEditMode}
              onClick={() => setFormData((prev) => ({ ...prev, participation_type: 'Individual' }))}
              className={`p-3.5 rounded-2xl border text-left transition flex items-center gap-3 ${
                formData.participation_type === 'Individual'
                  ? 'border-maroon-600 bg-maroon-50/60 text-maroon-900 ring-1 ring-maroon-600'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              } ${isEditMode ? 'opacity-70 cursor-not-allowed' : ''}`}
            >
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <User className="w-4 h-4 text-maroon-700" />
              </div>
              <div>
                <div className="text-xs font-bold">Individual Participation</div>
                <div className="text-[11px] text-slate-500">Solo event, workshop, or competition entry</div>
              </div>
            </button>

            <button
              type="button"
              disabled={isEditMode}
              onClick={() => setFormData((prev) => ({ ...prev, participation_type: 'Team' }))}
              className={`p-3.5 rounded-2xl border text-left transition flex items-center gap-3 ${
                formData.participation_type === 'Team'
                  ? 'border-maroon-600 bg-maroon-50/60 text-maroon-900 ring-1 ring-maroon-600'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              } ${isEditMode ? 'opacity-70 cursor-not-allowed' : ''}`}
            >
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <Users className="w-4 h-4 text-indigo-700" />
              </div>
              <div>
                <div className="text-xs font-bold">Team Participation</div>
                <div className="text-[11px] text-slate-500">Tag fellow SMVITM students who participated</div>
              </div>
            </button>
          </div>
        </div>

        {/* Event Name & Organizer */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="event_name" className="block text-xs font-bold text-slate-700 mb-1.5">
              Event / Competition Name <span className="text-rose-600">*</span>
            </label>
            <input
              id="event_name"
              type="text"
              value={formData.event_name}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, event_name: e.target.value }));
                setErrors((prev) => ({ ...prev, event_name: '' }));
              }}
              placeholder="e.g., Smart India Hackathon 2026 / AI Workshop"
              className={`w-full px-3.5 py-2.5 text-xs bg-slate-50 border rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition ${
                errors.event_name ? 'border-rose-400' : 'border-slate-200'
              }`}
            />
            {errors.event_name && <p className="mt-1 text-[11px] text-rose-600 font-medium">{errors.event_name}</p>}
          </div>

          <div>
            <label htmlFor="organizer_name" className="block text-xs font-bold text-slate-700 mb-1.5">
              Institution / Organizer Name <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="organizer_name"
                type="text"
                value={formData.organizer_name}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, organizer_name: e.target.value }));
                  setErrors((prev) => ({ ...prev, organizer_name: '' }));
                }}
                placeholder="e.g., NITK Surathkal / SMVITM IEEE Chapter"
                className={`w-full pl-9 pr-3.5 py-2.5 text-xs bg-slate-50 border rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition ${
                  errors.organizer_name ? 'border-rose-400' : 'border-slate-200'
                }`}
              />
            </div>
            {errors.organizer_name && <p className="mt-1 text-[11px] text-rose-600 font-medium">{errors.organizer_name}</p>}
          </div>
        </div>

        {/* Category, Level, Event Date, Venue */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="category" className="block text-xs font-bold text-slate-700 mb-1.5">
              Category <span className="text-rose-600">*</span>
            </label>
            <select
              id="category"
              value={formData.category}
              onChange={(e) => setFormData((prev) => ({ ...prev, category: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="level" className="block text-xs font-bold text-slate-700 mb-1.5">
              Event Level
            </label>
            <select
              id="level"
              value={formData.level}
              onChange={(e) => setFormData((prev) => ({ ...prev, level: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            >
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="event_date" className="block text-xs font-bold text-slate-700 mb-1.5">
              Event Date <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="event_date"
                type="date"
                value={formData.event_date}
                max={new Date().toISOString().split('T')[0]}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, event_date: e.target.value }));
                  setErrors((prev) => ({ ...prev, event_date: '' }));
                }}
                className={`w-full pl-9 pr-3 py-2.5 text-xs bg-slate-50 border rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden ${
                  errors.event_date ? 'border-rose-400' : 'border-slate-200'
                }`}
              />
            </div>
            {errors.event_date && <p className="mt-1 text-[11px] text-rose-600 font-medium">{errors.event_date}</p>}
          </div>

          <div>
            <label htmlFor="place" className="block text-xs font-bold text-slate-700 mb-1.5">
              Venue / Location
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="place"
                type="text"
                value={formData.place}
                onChange={(e) => setFormData((prev) => ({ ...prev, place: e.target.value }))}
                placeholder="e.g., Bantakal / Online"
                className="w-full pl-9 pr-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
              />
            </div>
          </div>
        </div>

        {/* Team Members Section (if Team) */}
        {formData.participation_type === 'Team' && (
          <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="team_name" className="block text-xs font-bold text-indigo-950 mb-1.5">
                  Team Name
                </label>
                <input
                  id="team_name"
                  type="text"
                  value={formData.team_name}
                  onChange={(e) => setFormData((prev) => ({ ...prev, team_name: e.target.value }))}
                  placeholder="e.g., Team Innovators"
                  className="w-full px-3.5 py-2 text-xs bg-white border border-indigo-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              {!isEditMode && (
                <div className="relative" ref={memberSearchRef}>
                  <label className="block text-xs font-bold text-indigo-950 mb-1.5">
                    Add Teammates (SMVITM Students)
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={memberSearchQuery}
                      onFocus={() => setIsMemberDropdownOpen(true)}
                      onChange={(e) => {
                        setMemberSearchQuery(e.target.value);
                        setIsMemberDropdownOpen(true);
                      }}
                      placeholder="Search teammate by name or USN..."
                      className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-indigo-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  {isMemberDropdownOpen && filteredMemberCandidates.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-2xl shadow-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
                      {filteredMemberCandidates.map((student) => (
                        <button
                          key={student.user_id}
                          type="button"
                          onClick={() => handleAddMember(student)}
                          className="w-full px-3 py-2 text-left hover:bg-indigo-50 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <UserAvatar
                              src={student.photo_url}
                              name={student.name}
                              className="w-7 h-7 rounded-full shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{student.name}</div>
                              <div className="text-[10px] text-slate-500 font-mono">{student.usn_or_emp_id}</div>
                            </div>
                          </div>
                          <Plus className="w-4 h-4 text-indigo-600 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Selected team member chips */}
            {formData.members.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {formData.members.map((m) => {
                  const isSelf = Number(m.user_id) === Number(user?.user_id);
                  return (
                    <div
                      key={m.user_id || m.usn}
                      className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-indigo-200 rounded-xl text-xs"
                    >
                      <span className="font-bold text-slate-800">{m.name}</span>
                      <span className="text-[10px] text-slate-500 font-mono">{m.usn}</span>
                      {isSelf ? (
                        <span className="text-[10px] font-bold text-maroon-700 bg-maroon-50 px-1.5 py-0.5 rounded">
                          Submitter
                        </span>
                      ) : !isEditMode ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.user_id)}
                          className="text-slate-400 hover:text-rose-600 transition"
                          title="Remove teammate"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Event Details */}
        <div>
          <label htmlFor="description" className="block text-xs font-bold text-slate-700 mb-1.5">
            Event Details &amp; Key Takeaways
          </label>
          <textarea
            id="description"
            rows={3}
            value={formData.description}
            onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Briefly describe your role, project topic, or session highlights..."
            className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
          />
        </div>

        {/* Certificate Upload */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-bold text-slate-700">
              Participation Certificate (PDF, JPG, PNG • Max 5 MB) <span className="text-rose-600">*</span>
            </label>
            {certFileState?.url && (
              <button
                type="button"
                onClick={() => setShowCertPreview((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-bold text-maroon-700 hover:text-maroon-900"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{showCertPreview ? 'Hide Preview' : 'Preview Certificate'}</span>
              </button>
            )}
          </div>

          <FileUpload
            value={certFileState}
            onChange={(nextFile) => {
              setCertFileState(nextFile);
              if (!nextFile) {
                setFormData((prev) => ({ ...prev, certificate_file_id: '' }));
                setShowCertPreview(false);
              }
              setErrors((prev) => ({ ...prev, certificate: '' }));
            }}
            label="Upload Participation Certificate"
          />
          {errors.certificate && <p className="text-[11px] text-rose-600 font-medium">{errors.certificate}</p>}

          {showCertPreview && certFileState?.url && (
            <div className="pt-2">
              <CertificateViewer
                certificateUrl={certFileState.url}
                certificateName={certFileState.name || 'Participation_Certificate'}
                studentName={user?.name}
                title={formData.event_name || 'Participation Certificate'}
                allowDownload={true}
              />
            </div>
          )}
        </div>

        {/* Upload / Submit progress */}
        {isSubmitting && (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-maroon-700" />
                {uploadStage || 'Saving participation certificate...'}
              </span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-maroon-700 transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Submit Actions */}
        <div className="pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => navigate('/student/dashboard')}
            className="px-5 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-maroon-700 hover:bg-maroon-800 rounded-xl shadow-sm transition disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{isEditMode ? 'Update Participation' : 'Save Participation Directly'}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
