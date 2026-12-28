import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { achievementService } from '../../services/achievementService';
import { userService } from '../../services/userService';
import { readCertificate } from '../../services/certificateReader';
import { checkStudentNameMatch } from '../../utils/certificateParser';
import { CertificateViewer } from '../../components/certificates/CertificateViewer';
import { UserAvatar } from '../../components/common/UserAvatar';
import confetti from 'canvas-confetti';
import {
  Upload,
  FileText,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Camera,
  Check,
  ArrowRight,
  ArrowLeft,
  X,
  RotateCcw,
  Plus,
  Users,
  User,
  ShieldAlert,
  Search,
  ExternalLink,
  Trash2,
  Image as ImageIcon,
  Layers,
  Award,
} from 'lucide-react';

export const AddAchievementPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { id: routeEditId } = useParams();
  const [searchParams] = useSearchParams();
  const editId = routeEditId || searchParams.get('editId');
  const { success, error: toastError } = useToast();

  // Wizard Step: 1: Participation type | 2: Upload certificates | 3: Review details | 4: Submit | 5: Success
  const [currentStep, setCurrentStep] = useState(1);
  const [isEditMode, setIsEditMode] = useState(false);
  const [originalItem, setOriginalItem] = useState(null);
  const [isNonLeadForbidden, setIsNonLeadForbidden] = useState(false);

  // Form Data
  const [formData, setFormData] = useState({
    type: 'Individual', // 'Individual' | 'Team'
    team_name: '',
    members: [],
    additional_picture_urls: [],
    event_photo_url: '',
    title: '',
    category: 'Technical',
    level: 'College',
    position: '',
    achievement_date: new Date().toISOString().split('T')[0],
    description: '',
    certificate_url: '',
    certificate_urls: [],
    certificate_name: '',
  });

  // Files & Certificates state (supports 1 for Individual, multiple up to 10 for Team)
  const [uploadedCerts, setUploadedCerts] = useState([]); // [{ file, name, size, url, type }]
  const [activeCertIndex, setActiveCertIndex] = useState(0);
  const [fileError, setFileError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Additional Pictures state (up to 5 pictures)
  const [additionalPictures, setAdditionalPictures] = useState([]); // [{ url, name, size }]
  const [picError, setPicError] = useState('');
  const additionalPicInputRef = useRef(null);

  // Progress state during extraction
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionProgress, setExtractionProgress] = useState(0);
  const [extractionMessage, setExtractionMessage] = useState('');
  const [extractionError, setExtractionError] = useState('');
  const [announcement, setAnnouncement] = useState('');

  // Confidence & auto-filled indicators per field
  const [autoFilledFields, setAutoFilledFields] = useState({});
  const [fieldConfidence, setFieldConfidence] = useState({});
  const [nameWarning, setNameWarning] = useState('');
  const [extractedStudentName, setExtractedStudentName] = useState('');

  // Team members search state
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [isMemberDropdownOpen, setIsMemberDropdownOpen] = useState(false);
  const memberSearchRef = useRef(null);

  // Duplicate warning modal
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);
  const [differentSubmissionConfirmed, setDifferentSubmissionConfirmed] = useState(false);

  const [formErrors, setFormErrors] = useState({});
  const [confirmedGenuine, setConfirmedGenuine] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef(null);
  const addMoreCertInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  // Registered students list for team member lookup
  const [registeredStudents, setRegisteredStudents] = useState([]);
  const [existingAchievements, setExistingAchievements] = useState([]);

  useEffect(() => {
    userService.getUsers({ role: 'Student', is_active: true })
      .then((list) => {
        if (Array.isArray(list)) {
          setRegisteredStudents(list.filter((u) => u.role === 'STUDENT' && u.is_active !== false));
        }
      })
      .catch(() => setRegisteredStudents([]));

    achievementService.getAchievements()
      .then((list) => {
        if (Array.isArray(list)) setExistingAchievements(list);
      })
      .catch(() => setExistingAchievements([]));
  }, []);

  // Initialize Team Lead automatically when user is loaded
  useEffect(() => {
    if (user && formData.members.length === 0) {
      setFormData((prev) => ({
        ...prev,
        members: [
          {
            user_id: user.user_id,
            name: user.name,
            usn: user.usn_or_emp_id,
            department: user.department,
            photo_url: user.photo_url,
            is_lead: true,
          },
        ],
      }));
    }
  }, [user]);

  // Load existing achievement if in edit / re-submit mode
  useEffect(() => {
    if (!editId) return;
    let active = true;
    achievementService.getAchievementById(editId)
      .then((existing) => {
        if (!active || !existing) return;
        setIsEditMode(true);
        setOriginalItem(existing);

        // Check if Team record and current user is NOT lead
        if (existing.type === 'Team') {
          const leadId = existing.uploaded_by || existing.student_id;
          if (user && leadId !== user.user_id) {
            setIsNonLeadForbidden(true);
            return;
          }
        }

        const certList = Array.isArray(existing.certificate_urls) && existing.certificate_urls.length > 0
          ? existing.certificate_urls.map((u, i) => ({
              url: typeof u === 'string' ? u : u.url,
              name: (typeof u === 'object' && u.name) || `${existing.title}_Cert_${i + 1}.png`,
              size: (typeof u === 'object' && u.size) || null,
            }))
          : existing.certificate_url
          ? [{ url: existing.certificate_url, name: existing.certificate_name || 'certificate.pdf' }]
          : [];

        const addPics = Array.isArray(existing.additional_picture_urls) && existing.additional_picture_urls.length > 0
          ? existing.additional_picture_urls.map((u, i) => ({
              url: typeof u === 'string' ? u : u.url,
              name: `Picture_${i + 1}.jpg`,
            }))
          : existing.event_photo_url
          ? [{ url: existing.event_photo_url, name: 'Event_Photo.jpg' }]
          : [];

        setFormData({
          type: existing.type || 'Individual',
          team_name: existing.team_name || '',
          members: Array.isArray(existing.members) && existing.members.length > 0
            ? existing.members
            : [
                {
                  user_id: existing.student_id,
                  name: existing.student_name,
                  usn: existing.student_usn,
                  department: existing.student_dept,
                  photo_url: existing.student_photo,
                  is_lead: true,
                },
              ],
          additional_picture_urls: addPics.map((p) => p.url),
          event_photo_url: addPics[0]?.url || existing.event_photo_url || '',
          title: existing.title || '',
          category: existing.category || 'Technical',
          level: existing.level || 'College',
          position: existing.position || '',
          achievement_date: existing.achievement_date || new Date().toISOString().split('T')[0],
          description: existing.description || '',
          certificate_url: certList[0]?.url || existing.certificate_url || '',
          certificate_urls: certList.map((c) => c.url),
          certificate_name: certList[0]?.name || existing.certificate_name || 'certificate.pdf',
        });

        setUploadedCerts(certList);
        setAdditionalPictures(addPics);
        setCurrentStep(1);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [editId, user]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (memberSearchRef.current && !memberSearchRef.current.contains(e.target)) {
        setIsMemberDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Format bytes
  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  // Helper to read file to base64
  const readFileAsDataUrl = (file) => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  // Validate file type & size (PDF, JPG, PNG, max 5 MB)
  const validateCertFile = (file) => {
    const validExtensions = ['.pdf', '.jpg', '.jpeg', '.png'];
    const lowerName = (file.name || '').toLowerCase();
    const hasValidExt = validExtensions.some((ext) => lowerName.endsWith(ext));
    const validMimes = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf', 'image/svg+xml'];

    if (!hasValidExt && !validMimes.includes(file.type)) {
      return 'Invalid file type. Please upload a PDF, JPG, or PNG document.';
    }
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      return `"${file.name}" exceeds the 5 MB limit. Please choose a smaller file.`;
    }
    return null;
  };

  // Handle Certificate file(s) addition
  const handleFilesChosen = async (fileList) => {
    setFileError('');
    setExtractionError('');
    setNameWarning('');

    if (!fileList || fileList.length === 0) return;
    const newFiles = Array.from(fileList);

    // If Individual, allow exactly one file
    if (formData.type === 'Individual') {
      const singleFile = newFiles[0];
      const err = validateCertFile(singleFile);
      if (err) {
        setFileError(err);
        return;
      }
      const dataUrl = await readFileAsDataUrl(singleFile);
      const certObj = {
        file: singleFile,
        name: singleFile.name,
        size: singleFile.size,
        type: singleFile.type,
        url: dataUrl,
      };
      setUploadedCerts([certObj]);
      setActiveCertIndex(0);
      setFormData((prev) => ({
        ...prev,
        certificate_url: dataUrl,
        certificate_urls: [dataUrl],
        certificate_name: singleFile.name,
      }));
      // Automatically run reading and move to Step 3
      await runCombinedExtraction([certObj]);
      return;
    }

    // If Team, allow multiple up to 10
    const availableSlots = 10 - uploadedCerts.length;
    if (availableSlots <= 0) {
      setFileError('Maximum 10 certificate files reached for this team.');
      return;
    }

    const filesToProcess = newFiles.slice(0, availableSlots);
    for (const f of filesToProcess) {
      const err = validateCertFile(f);
      if (err) {
        setFileError(err);
        return;
      }
    }

    const addedList = [];
    for (const f of filesToProcess) {
      const dataUrl = await readFileAsDataUrl(f);
      addedList.push({
        file: f,
        name: f.name,
        size: f.size,
        type: f.type,
        url: dataUrl,
      });
    }

    const merged = [...uploadedCerts, ...addedList];
    setUploadedCerts(merged);
    setFormData((prev) => ({
      ...prev,
      certificate_url: merged[0]?.url || '',
      certificate_urls: merged.map((c) => c.url),
      certificate_name: merged[0]?.name || 'certificate.pdf',
    }));
  };

  // Remove a certificate file
  const handleRemoveCertificate = (indexToRemove) => {
    const updated = uploadedCerts.filter((_, idx) => idx !== indexToRemove);
    setUploadedCerts(updated);
    if (activeCertIndex >= updated.length) {
      setActiveCertIndex(Math.max(0, updated.length - 1));
    }
    setFormData((prev) => ({
      ...prev,
      certificate_url: updated[0]?.url || '',
      certificate_urls: updated.map((c) => c.url),
      certificate_name: updated[0]?.name || '',
    }));
  };

  // Combined OCR extraction across certificates
  const runCombinedExtraction = async (certsToScan = uploadedCerts) => {
    if (!certsToScan || certsToScan.length === 0) {
      setFileError('Please upload at least one certificate before continuing.');
      return;
    }

    // Team requires min 2 members before continuing
    if (formData.type === 'Team') {
      if (formData.members.length < 2) {
        setFormErrors((prev) => ({
          ...prev,
          members: 'Please add at least 2 team members (including Team Lead).',
        }));
        toastError('A team achievement requires at least 2 members. Please add team members.');
        return;
      }
    }

    setIsExtracting(true);
    setExtractionProgress(20);
    setExtractionMessage('Reading certificate evidence...');
    setAnnouncement('Reading certificate evidence...');

    const confidenceScore = { High: 3, Medium: 2, Low: 1 };
    let bestResult = {
      title: '',
      titleConf: 0,
      category: 'Technical',
      categoryConf: 0,
      level: 'College',
      levelConf: 0,
      position: '',
      positionConf: 0,
      date: new Date().toISOString().split('T')[0],
      dateConf: 0,
      description: '',
    };

    const extractedNames = [];

    try {
      for (let i = 0; i < certsToScan.length; i++) {
        const cert = certsToScan[i];
        setExtractionProgress(Math.round(((i + 1) / certsToScan.length) * 80));
        setExtractionMessage(`Reading certificate ${i + 1} of ${certsToScan.length}...`);

        try {
          const res = await readCertificate(
            { file: cert.file, url: cert.url, name: cert.name, type: cert.type }
          );

          if (res?.fields) {
            const f = res.fields;
            const c = res.confidence || {};

            if (f.title && (confidenceScore[c.title] || 1) >= bestResult.titleConf) {
              bestResult.title = f.title;
              bestResult.titleConf = confidenceScore[c.title] || 1;
            }
            if (f.category && (confidenceScore[c.category] || 1) >= bestResult.categoryConf) {
              bestResult.category = f.category;
              bestResult.categoryConf = confidenceScore[c.category] || 1;
            }
            if (f.level && (confidenceScore[c.level] || 1) >= bestResult.levelConf) {
              bestResult.level = f.level;
              bestResult.levelConf = confidenceScore[c.level] || 1;
            }
            if (f.position && (confidenceScore[c.position] || 1) >= bestResult.positionConf) {
              bestResult.position = f.position;
              bestResult.positionConf = confidenceScore[c.position] || 1;
            }
            if (f.date && (confidenceScore[c.date] || 1) >= bestResult.dateConf) {
              bestResult.date = f.date;
              bestResult.dateConf = confidenceScore[c.date] || 1;
            }
            if (f.description && !bestResult.description) {
              bestResult.description = f.description;
            }
            if (f.studentName) {
              extractedNames.push(f.studentName);
            }
          }
        } catch (innerErr) {
          console.warn(`Extraction failed on certificate ${i + 1}:`, innerErr);
        }
      }

const OCR_CATEGORY_MAP = {
  Technical: 'Technical',
  Sports: 'Sports',
  Cultural: 'Cultural',
  Academic: 'Academic',
  Certification: 'Academic',
  Internship: 'Other',
  Other: 'Other',
};
const OCR_LEVEL_MAP = {
  College: 'College',
  Zonal: 'State',
  State: 'State',
  National: 'National',
  International: 'International',
};

      setFormData((prev) => ({
        ...prev,
        title: bestResult.title || prev.title,
        category: OCR_CATEGORY_MAP[bestResult.category] || prev.category,
        level: OCR_LEVEL_MAP[bestResult.level] || prev.level,
        position: bestResult.position || prev.position,
        achievement_date: bestResult.date || prev.achievement_date,
        description: bestResult.description || prev.description,
      }));

      const filled = {};
      if (bestResult.title) filled.title = true;
      if (bestResult.category) filled.category = true;
      if (bestResult.level) filled.level = true;
      if (bestResult.position) filled.position = true;
      if (bestResult.date) filled.date = true;
      setAutoFilledFields(filled);

      // Name verification check
      evaluateCombinedNameMatch(extractedNames, formData.type, formData.members);

      setAnnouncement('Certificates processed. Proceeding to review details.');
      setTimeout(() => {
        setIsExtracting(false);
        setCurrentStep(3);
      }, 500);
    } catch (err) {
      console.warn('Extraction encountered error:', err);
      setIsExtracting(false);
      setExtractionError('Could not auto-read certificate text completely. Please fill in details manually.');
      setCurrentStep(3);
    }
  };

  // Evaluate extracted names against team members
  const evaluateCombinedNameMatch = (namesList, type, members) => {
    if (!namesList || namesList.length === 0) {
      setNameWarning('');
      return;
    }
    setExtractedStudentName(namesList.join(', '));

    if (type === 'Team') {
      const anyMatch = members.some((m) => {
        return namesList.some((extractedName) => {
          const match = checkStudentNameMatch(extractedName, m.name);
          return match.isMatch;
        });
      });

      if (!anyMatch) {
        setNameWarning(
          `The name(s) found on the certificate(s) [${namesList.join(', ')}] did not match any of your listed team members. Please ensure certificates match the team.`
        );
      } else {
        setNameWarning('');
      }
    } else {
      if (user?.name) {
        const anyMatch = namesList.some((n) => checkStudentNameMatch(n, user.name).isMatch);
        if (!anyMatch) {
          setNameWarning(`The name on the certificate (${namesList[0]}) does not match your registered profile name (${user.name}).`);
        } else {
          setNameWarning('');
        }
      }
    }
  };

  // Additional Pictures handling (up to 5)
  const handleAdditionalPicturesChosen = async (fileList) => {
    setPicError('');
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    const availableSlots = 5 - additionalPictures.length;
    if (availableSlots <= 0) {
      setPicError('Maximum 5 additional pictures allowed.');
      return;
    }

    const toProcess = files.slice(0, availableSlots);
    for (const f of toProcess) {
      if (!f.type.startsWith('image/')) {
        setPicError('Only JPG or PNG images are allowed for additional pictures.');
        return;
      }
      if (f.size > 5 * 1024 * 1024) {
        setPicError(`"${f.name}" exceeds the 5 MB limit.`);
        return;
      }
    }

    const added = [];
    for (const f of toProcess) {
      const dataUrl = await readFileAsDataUrl(f);
      added.push({ file: f, url: dataUrl, name: f.name, size: f.size });
    }

    const merged = [...additionalPictures, ...added];
    setAdditionalPictures(merged);
    setFormData((prev) => ({
      ...prev,
      additional_picture_urls: merged.map((p) => p.url),
      event_photo_url: merged[0]?.url || '',
    }));
  };

  const handleRemoveAdditionalPic = (idxToRemove) => {
    const updated = additionalPictures.filter((_, idx) => idx !== idxToRemove);
    setAdditionalPictures(updated);
    setFormData((prev) => ({
      ...prev,
      additional_picture_urls: updated.map((p) => p.url),
      event_photo_url: updated[0]?.url || '',
    }));
  };

  // Team Member management
  const handleAddMember = (student) => {
    if (formData.members.length >= 10) {
      toastError('Maximum 10 team members allowed.');
      return;
    }
    if (formData.members.some((m) => m.user_id === student.user_id)) {
      toastError(`${student.name} is already added to the team.`);
      return;
    }

    const newMember = {
      user_id: student.user_id,
      name: student.name,
      usn: student.usn_or_emp_id,
      department: student.department,
      photo_url: student.photo_url,
      is_lead: false,
    };

    const nextMembers = [...formData.members, newMember];
    setFormData((prev) => ({
      ...prev,
      members: nextMembers,
    }));
    setMemberSearchQuery('');
    setIsMemberDropdownOpen(false);
    setFormErrors((prev) => ({ ...prev, members: undefined }));
  };

  const handleRemoveMember = (userId) => {
    if (user && userId === user.user_id) {
      toastError('Team Lead cannot be removed.');
      return;
    }
    setFormData((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.user_id !== userId),
    }));
  };

  // Duplicate Record Protection
  const duplicateRecord = useMemo(() => {
    if (!formData.title.trim() || !formData.achievement_date) return null;
    const all = existingAchievements;
    const cleanTitle = formData.title.trim().toLowerCase();
    const eventDate = formData.achievement_date;
    const currentMemberIds = (formData.members || []).map((m) => m.user_id);
    if (user && !currentMemberIds.includes(user.user_id)) {
      currentMemberIds.push(user.user_id);
    }

    return (
      all.find((item) => {
        if (editId && String(item.achievement_id) === String(editId)) return false;
        const sameTitle = (item.title || '').trim().toLowerCase() === cleanTitle;
        const sameDate = item.achievement_date === eventDate;
        if (!sameTitle || !sameDate) return false;

        const otherMemberIds = (item.members || []).map((m) => m.user_id);
        if (item.student_id && !otherMemberIds.includes(item.student_id)) {
          otherMemberIds.push(item.student_id);
        }
        return currentMemberIds.some((id) => otherMemberIds.includes(id));
      }) || null
    );
  }, [formData.title, formData.achievement_date, formData.members, editId, user, existingAchievements]);

  // Validation before proceeding to Step 4 (Submit)
  const validateForm = () => {
    const errs = {};
    if (!formData.title.trim()) {
      errs.title = 'Achievement Title is required.';
    }
    if (!formData.position.trim()) {
      errs.position = 'Position/Award is required (e.g. First Place, Winner, Runner Up).';
    } else {
      const posText = formData.position.trim().toLowerCase();
      const hasPrizeKeyword = /\b(1st|2nd|3rd|first|second|third|winner|runner|rank|prize|place|gold|silver|bronze|medal|award|champion|finalist|merit|distinction|honorable)\b/i.test(posText);
      const isNonPrizeTerm = /\b(participation|participated|internship|intern|workshop|course|attended|attendance|completion)\b/i.test(posText);
      if (isNonPrizeTerm && !hasPrizeKeyword) {
        errs.position = 'Only prize or award achievements may be submitted (not participation, internships, workshops, or courses).';
      }
    }
    if (!formData.achievement_date) {
      errs.achievement_date = 'Date of event/issuance is required.';
    } else {
      const today = new Date().toISOString().split('T')[0];
      if (formData.achievement_date > today) {
        errs.achievement_date = 'Achievement date cannot be in the future.';
      }
    }
    if (uploadedCerts.length === 0) {
      errs.certificates = 'At least one certificate evidence file is required.';
    }

    if (formData.type === 'Team') {
      if (!formData.members || formData.members.length < 2) {
        errs.members = 'A team achievement requires at least 2 members (including Team Lead).';
      } else if (formData.members.length > 10) {
        errs.members = 'A team achievement can have at most 10 members.';
      }
    }

    if (duplicateRecord && !differentSubmissionConfirmed) {
      errs.duplicate = 'Please confirm that this is a different submission before continuing.';
    }

    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleProceedToSubmit = () => {
    if (!validateForm()) {
      toastError('Please complete all required fields and correct any errors.');
      return;
    }
    setCurrentStep(4);
  };

  // Final submission in Step 4
  const handleSubmitAchievement = async (e) => {
    e?.preventDefault();
    if (!confirmedGenuine) {
      toastError('Please confirm the declaration checkbox before submitting.');
      return;
    }

    if (!validateForm()) {
      setCurrentStep(3);
      toastError('Please correct form errors before submitting.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        type: formData.type,
        team_name: formData.type === 'Team' ? formData.team_name : '',
        members: formData.type === 'Team' ? formData.members : formData.members.slice(0, 1),
        additional_picture_urls: additionalPictures.map((p) => p.url),
        event_photo_url: additionalPictures[0]?.url || null,
        _certificateFiles: uploadedCerts.map((c) => c.file).filter(Boolean),
        _eventPhotoFiles: additionalPictures.map((p) => p.file).filter(Boolean),
        certificate_file_id: originalItem?.certificate_file_id || null,
        stage_photo_file_id: originalItem?.stage_photo_file_id || null,
        title: formData.title,
        category: formData.category,
        level: formData.level,
        position: formData.position,
        achievement_date: formData.achievement_date,
        description: formData.description,
        certificate_urls: uploadedCerts.map((c) => c.url),
        certificate_url: uploadedCerts[0]?.url || '',
        certificate_name: uploadedCerts[0]?.name || 'certificate.pdf',
      };

      if (isEditMode && editId) {
        if (originalItem?.status === 'Pending') {
          await achievementService.updatePendingAchievement(editId, payload);
          success('Pending achievement updated successfully!');
        } else {
          await achievementService.resubmitAchievement(editId, payload);
          success('Achievement re-submitted successfully! Status is now Pending verification.');
        }
      } else {
        await achievementService.addAchievement(payload, user);
        success('Achievement submitted successfully! Status is now Pending verification.');
      }

      confetti({
        particleCount: 90,
        spread: 65,
        origin: { y: 0.6 },
        colors: ['#8B1A3A', '#D4AF37', '#2E7D32'],
      });

      setCurrentStep(5);
    } catch (err) {
      toastError(err.message || 'Submission failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isNonLeadForbidden) {
    return (
      <div className="max-w-xl mx-auto p-8 bg-white border border-rose-200 rounded-3xl shadow-card text-center space-y-4 animate-fadeIn">
        <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-700 mx-auto flex items-center justify-center">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h3 className="text-xl font-bold text-slate-900">Only Team Lead Can Edit</h3>
        <p className="text-xs text-slate-600 leading-relaxed">
          This team achievement was uploaded by another team member (Team Lead). Only the Team Lead has permission to edit and re-submit this record.
        </p>
        <div className="pt-2">
          <Link
            to="/student/my-achievements"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-semibold rounded-xl transition"
          >
            Back to My Achievements
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-fadeIn">
      {/* Live Region for Screen Readers */}
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display">
              {isEditMode ? 'Edit & Re-submit Achievement' : 'Submit Student Achievement'}
            </h2>
            {isEditMode && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                Re-submission Mode
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Submit your curricular, co-curricular, or extracurricular accomplishments for official coordinator verification
          </p>
        </div>

        <Link
          to="/student/my-achievements"
          className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-maroon-700 font-semibold transition self-start sm:self-auto"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>My Achievements</span>
        </Link>
      </div>

      {/* 4-Step Indicator (Only shown during form steps 1 to 4) */}
      {currentStep < 5 && (
        <nav aria-label="Submission Progress" className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <ol className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { num: 1, label: 'Participation Type', desc: 'Individual or Team' },
              { num: 2, label: 'Upload Evidence', desc: formData.type === 'Team' ? 'Team certificates & members' : 'Certificate file' },
              { num: 3, label: 'Review Details', desc: 'Auto-filled & pictures' },
              { num: 4, label: 'Confirm & Submit', desc: 'Final review' },
            ].map((step) => {
              const isActive = currentStep === step.num;
              const isPast = currentStep > step.num;
              const isClickable = isPast || (step.num === 1 && currentStep > 1);

              return (
                <li
                  key={step.num}
                  onClick={() => isClickable && setCurrentStep(step.num)}
                  className={`flex items-center gap-3 p-2 rounded-xl transition ${
                    isClickable ? 'cursor-pointer hover:bg-slate-50' : 'cursor-default'
                  } ${isActive ? 'bg-maroon-50/60' : ''}`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 transition ${
                      isActive
                        ? 'bg-maroon-700 text-white shadow-xs'
                        : isPast
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {isPast ? <Check className="w-4 h-4" /> : step.num}
                  </div>
                  <div className="truncate text-left">
                    <p className={`text-xs font-bold truncate ${isActive ? 'text-maroon-700' : isPast ? 'text-slate-800' : 'text-slate-400'}`}>
                      {step.label}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate hidden sm:block">
                      {step.desc}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      {/* ======================================================== */}
      {/* STEP 1: PARTICIPATION TYPE (NEW FIRST STEP)              */}
      {/* ======================================================== */}
      {currentStep === 1 && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 shadow-card space-y-8 animate-fadeIn">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-maroon-100 text-maroon-800 uppercase tracking-wider">
              Step 1 of 4
            </span>
            <h3 className="text-2xl font-bold text-slate-900 font-display">
              How did you participate in this achievement?
            </h3>
            <p className="text-xs text-slate-500">
              Select whether this accomplishment belongs to you alone or was achieved together as a team
            </p>
          </div>

          {/* Two Large Selectable Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-2xl mx-auto">
            {/* Card 1: Individual */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setFormData((prev) => ({ ...prev, type: 'Individual' }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setFormData((prev) => ({ ...prev, type: 'Individual' }));
                }
              }}
              className={`p-6 sm:p-8 rounded-3xl border-2 transition-all cursor-pointer flex flex-col items-center text-center space-y-4 ${
                formData.type === 'Individual'
                  ? 'border-maroon-700 bg-maroon-50/40 shadow-card ring-2 ring-maroon-700/20'
                  : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/60'
              }`}
            >
              <div
                className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-colors ${
                  formData.type === 'Individual'
                    ? 'bg-maroon-700 text-white shadow-md'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                <User className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-lg font-bold text-slate-900 font-display">Individual</h4>
                <p className="text-xs text-slate-500 mt-1">I took part on my own</p>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                For solo competitions, hackathons, sports medals, cultural prizes, or individual awards.
              </p>
              {formData.type === 'Individual' && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-maroon-700">
                  <CheckCircle2 className="w-4 h-4" /> Selected
                </span>
              )}
            </div>

            {/* Card 2: Team */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setFormData((prev) => ({ ...prev, type: 'Team' }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setFormData((prev) => ({ ...prev, type: 'Team' }));
                }
              }}
              className={`p-6 sm:p-8 rounded-3xl border-2 transition-all cursor-pointer flex flex-col items-center text-center space-y-4 ${
                formData.type === 'Team'
                  ? 'border-maroon-700 bg-maroon-50/40 shadow-card ring-2 ring-maroon-700/20'
                  : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/60'
              }`}
            >
              <div
                className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-colors ${
                  formData.type === 'Team'
                    ? 'bg-maroon-700 text-white shadow-md'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Users className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-lg font-bold text-slate-900 font-display">Team</h4>
                <p className="text-xs text-slate-500 mt-1">We took part as a team</p>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                One shared record for the whole team. Upload certificates for all members and tag registered team partners.
              </p>
              {formData.type === 'Team' && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-maroon-700">
                  <CheckCircle2 className="w-4 h-4" /> Selected
                </span>
              )}
            </div>
          </div>

          {/* Continue Button */}
          <div className="flex justify-end pt-4 border-t border-slate-100 max-w-2xl mx-auto">
            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition"
            >
              <span>Continue to Upload Evidence</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* STEP 2: UPLOAD CERTIFICATE(S) & TEAM MEMBERS             */}
      {/* ======================================================== */}
      {currentStep === 2 && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-card space-y-6 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-maroon-100 text-maroon-800 uppercase">
                  Step 2 of 4
                </span>
                <span className="text-xs font-bold text-slate-600">
                  Participation: <strong className="text-maroon-700">{formData.type}</strong>
                </span>
              </div>
              <h3 className="text-xl font-bold text-slate-900 mt-1">
                {formData.type === 'Individual'
                  ? 'Upload Your Certificate Document'
                  : 'Upload Team Certificates & Add Members'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className="text-xs text-slate-500 hover:text-maroon-700 font-semibold underline self-start sm:self-auto"
            >
              Change to {formData.type === 'Individual' ? 'Team' : 'Individual'}
            </button>
          </div>

          {/* File Error Alert */}
          {fileError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-center gap-2 animate-shake">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{fileError}</span>
            </div>
          )}

          {/* Team Info Section (Team Only in Step 2) */}
          {formData.type === 'Team' && (
            <div className="p-5 bg-indigo-50/50 border border-indigo-100 rounded-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-700" />
                  <h4 className="text-xs font-bold text-indigo-950 uppercase tracking-wider">
                    Team Setup &amp; Member Roster
                  </h4>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                  {formData.members.length} member{formData.members.length === 1 ? '' : 's'} (min 2, max 10)
                </span>
              </div>

              {/* Team Name Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Team Name <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.team_name}
                  onChange={(e) => setFormData((prev) => ({ ...prev, team_name: e.target.value }))}
                  placeholder="e.g. AgroBots / CyberSentinels / CodeCraft"
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>

              {/* Add Team Members Search */}
              <div className="relative" ref={memberSearchRef}>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Add Team Members <span className="text-redAccent">*</span>
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberSearchQuery}
                    onChange={(e) => {
                      setMemberSearchQuery(e.target.value);
                      setIsMemberDropdownOpen(true);
                    }}
                    onFocus={() => setIsMemberDropdownOpen(true)}
                    placeholder="Type student name or USN to add registered members..."
                    className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                  />
                </div>

                {/* Dropdown Results */}
                {isMemberDropdownOpen && (
                  <div className="absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl z-30 divide-y divide-slate-100">
                    {registeredStudents
                      .filter((s) => {
                        const q = memberSearchQuery.toLowerCase().trim();
                        if (!q) return true;
                        return (
                          s.name.toLowerCase().includes(q) ||
                          (s.usn_or_emp_id && s.usn_or_emp_id.toLowerCase().includes(q))
                        );
                      })
                      .slice(0, 8)
                      .map((stu) => {
                        const isAdded = formData.members.some((m) => m.user_id === stu.user_id);
                        return (
                          <button
                            key={stu.user_id}
                            type="button"
                            onClick={() => !isAdded && handleAddMember(stu)}
                            disabled={isAdded}
                            className={`w-full p-2.5 flex items-center justify-between text-left text-xs transition ${
                              isAdded ? 'bg-slate-50 text-slate-400 cursor-not-allowed' : 'hover:bg-slate-50 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <UserAvatar
                                src={stu.photo_url}
                                name={stu.name}
                                className="w-7 h-7 rounded-full border border-slate-200"
                              />
                              <div>
                                <p className="font-bold text-slate-800">{stu.name}</p>
                                <p className="text-[10px] text-slate-500">
                                  {stu.usn_or_emp_id} • {stu.department}
                                </p>
                              </div>
                            </div>
                            {isAdded ? (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                Added
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-indigo-700 hover:underline">
                                + Add
                              </span>
                            )}
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Members Chips */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-600 block">
                  Current Team Members ({formData.members.length}/10):
                </span>
                <div className="flex flex-wrap gap-2">
                  {formData.members.map((m) => (
                    <div
                      key={m.user_id}
                      className={`inline-flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-xl text-xs border ${
                        m.is_lead
                          ? 'bg-maroon-50 border-maroon-200 text-maroon-900 font-bold'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <UserAvatar
                        src={m.photo_url}
                        name={m.name}
                        className="w-5 h-5 rounded-full"
                      />
                      <span>{m.name}</span>
                      <span className="text-[10px] text-slate-500 font-mono">({m.usn})</span>
                      {m.is_lead ? (
                        <span className="text-[9px] uppercase px-1.5 py-0.2 rounded-full bg-college-gold text-maroon-950 font-black">
                          Lead
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.user_id)}
                          className="text-slate-400 hover:text-rose-600 transition"
                          title="Remove member"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {formErrors.members && (
                  <p className="text-xs text-rose-600 font-medium">{formErrors.members}</p>
                )}
              </div>
            </div>
          )}

          {/* Certificate Upload Dropzone */}
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFilesChosen(e.dataTransfer.files);
              }}
              onClick={() => {
                if (formData.type === 'Team') {
                  addMoreCertInputRef.current?.click();
                } else {
                  fileInputRef.current?.click();
                }
              }}
              className={`p-8 border-2 border-dashed rounded-3xl text-center cursor-pointer transition flex flex-col items-center justify-center gap-3 ${
                isDragging
                  ? 'border-maroon-600 bg-maroon-50/50'
                  : 'border-slate-300 hover:border-maroon-400 bg-slate-50/50 hover:bg-slate-50'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl bg-white shadow-xs border border-slate-200 flex items-center justify-center text-maroon-700">
                <Upload className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-800">
                  {formData.type === 'Individual'
                    ? 'Click to upload or drag & drop certificate'
                    : 'Click to upload team certificate files (drag & drop multiple files)'}
                </p>
                <p className="text-xs text-slate-500">
                  PDF, JPG, or PNG (Max 5 MB each{formData.type === 'Team' ? ', up to 10 files' : ''})
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="px-4 py-1.5 bg-white border border-slate-300 hover:border-maroon-700 text-slate-700 hover:text-maroon-700 text-xs font-semibold rounded-xl shadow-2xs transition"
                >
                  Browse Files
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    cameraInputRef.current?.click();
                  }}
                  className="px-4 py-1.5 bg-white border border-slate-300 hover:border-maroon-700 text-slate-700 hover:text-maroon-700 text-xs font-semibold rounded-xl shadow-2xs transition inline-flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Take Photo</span>
                </button>
              </div>
            </div>

            {/* Hidden file inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,image/png,image/jpeg,image/jpg"
              multiple={formData.type === 'Team'}
              onChange={(e) => handleFilesChosen(e.target.files)}
              className="hidden"
            />
            <input
              ref={addMoreCertInputRef}
              type="file"
              accept=".pdf,image/png,image/jpeg,image/jpg"
              multiple
              onChange={(e) => handleFilesChosen(e.target.files)}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => handleFilesChosen(e.target.files)}
              className="hidden"
            />
          </div>

          {/* Uploaded Certificates List / Thumbnails */}
          {uploadedCerts.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-maroon-700" />
                  <span>
                    Uploaded Certificate Files ({uploadedCerts.length}
                    {formData.type === 'Team' ? ' / 10' : ''})
                  </span>
                </span>
                {formData.type === 'Team' && uploadedCerts.length < 10 && (
                  <button
                    type="button"
                    onClick={() => addMoreCertInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-xs font-bold text-maroon-700 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add more certificates
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {uploadedCerts.map((cert, idx) => {
                  const isPdfFile =
                    cert.type === 'application/pdf' ||
                    cert.name?.toLowerCase().endsWith('.pdf') ||
                    cert.url?.startsWith('data:application/pdf');

                  return (
                    <div
                      key={idx}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3 group"
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <div className="w-10 h-10 rounded-xl bg-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                          {isPdfFile ? (
                            <FileText className="w-5 h-5 text-rose-600" />
                          ) : (
                            <img
                              src={cert.url}
                              alt={cert.name}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <div className="truncate">
                          <p className="text-xs font-bold text-slate-800 truncate" title={cert.name}>
                            {cert.name}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {formatFileSize(cert.size) || 'Attached document'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveCertificate(idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                        title="Remove file"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* OCR Processing Overlay */}
          {isExtracting && (
            <div className="p-6 bg-maroon-50/70 border border-maroon-200 rounded-2xl space-y-3 animate-fadeIn">
              <div className="flex items-center justify-between text-xs font-bold text-maroon-900">
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-college-gold animate-spin" />
                  <span>{extractionMessage}</span>
                </span>
                <span>{extractionProgress}%</span>
              </div>
              <div className="w-full h-2 bg-maroon-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-maroon-700 transition-all duration-300"
                  style={{ width: `${extractionProgress}%` }}
                />
              </div>
              <p className="text-[11px] text-maroon-800/80">
                Scanning document evidence using client-side AI OCR. Combining fields from all certificates...
              </p>
            </div>
          )}

          {/* Step 2 Bottom Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <button
              type="button"
              disabled={uploadedCerts.length === 0 || isExtracting || (formData.type === 'Team' && formData.members.length < 2)}
              onClick={() => runCombinedExtraction()}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition disabled:opacity-40"
            >
              <span>{isExtracting ? 'Reading Certificates...' : 'Read & Continue to Details'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* STEP 3: REVIEW DETAILS (FIELDS, PICTURES, PREVIEW)      */}
      {/* ======================================================== */}
      {currentStep === 3 && (
        <div className="space-y-6 animate-fadeIn">
          {/* Read-Only Summary Strip at Top */}
          <div className="p-4 bg-slate-900 text-white rounded-2xl shadow-card flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="px-3 py-1 rounded-xl text-xs font-bold bg-college-gold text-maroon-950 uppercase">
                {formData.type === 'Team' ? `Team: ${formData.team_name || 'Team Achievement'}` : 'Individual Achievement'}
              </span>
              {formData.type === 'Team' && (
                <div className="flex items-center gap-1.5">
                  <div className="flex -space-x-2">
                    {formData.members.map((m) => (
                      <img
                        key={m.user_id}
                        src={m.photo_url}
                        alt={m.name}
                        title={`${m.name} (${m.usn})`}
                        className="w-6 h-6 rounded-full border-2 border-slate-900 object-cover"
                      />
                    ))}
                  </div>
                  <span className="text-xs text-slate-300 hidden sm:inline">
                    ({formData.members.length} members)
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              className="text-xs text-college-gold hover:underline flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Modify Evidence / Team</span>
            </button>
          </div>

          {/* Name Warning Banner if Any */}
          {nameWarning && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-3 animate-fadeIn">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold">Student Name Verification Note</p>
                <p className="leading-relaxed">{nameWarning}</p>
              </div>
            </div>
          )}

          {/* Duplicate Record Warning */}
          {duplicateRecord && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 space-y-3 animate-fadeIn">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1 flex-1">
                  <p className="font-bold">Duplicate Submission Notice</p>
                  <p className="leading-relaxed">
                    This event or title may already be submitted by{' '}
                    <strong>{duplicateRecord.student_name}</strong> for date {duplicateRecord.achievement_date}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDuplicateModalOpen(true)}
                  className="px-2.5 py-1 bg-amber-200/70 hover:bg-amber-200 text-amber-900 text-xs font-bold rounded-lg transition inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>View Record</span>
                </button>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1 border-t border-amber-200">
                <input
                  type="checkbox"
                  checked={differentSubmissionConfirmed}
                  onChange={(e) => setDifferentSubmissionConfirmed(e.target.checked)}
                  className="w-4 h-4 text-maroon-700 rounded-sm focus:ring-maroon-500"
                />
                <span className="text-xs font-bold text-amber-950">
                  This is a different submission (I confirm this is not a duplicate upload)
                </span>
              </label>
            </div>
          )}

          {/* Main Grid: Form on Left, Certificate Preview on Right */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 7 Columns: Form Fields & Additional Pictures */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-card space-y-5">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 font-display">
                  Review &amp; Edit Details
                </h3>
                <span className="text-[11px] text-slate-400">
                  Auto-filled from certificate
                </span>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Achievement Title <span className="text-redAccent">*</span></span>
                  {autoFilledFields.title && (
                    <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-bold">
                      Auto-detected
                    </span>
                  )}
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => {
                    setFormData((prev) => ({ ...prev, title: e.target.value }));
                    setFormErrors((prev) => ({ ...prev, title: undefined }));
                  }}
                  placeholder="e.g. Smart India Hackathon Senior Grand Finale Winner"
                  className={`w-full px-3.5 py-2 text-xs border rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden ${
                    formErrors.title ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'
                  }`}
                />
                {formErrors.title && <p className="text-xs text-rose-600 mt-1">{formErrors.title}</p>}
              </div>

              {/* Category & Level */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category <span className="text-redAccent">*</span>
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData((prev) => ({ ...prev, category: e.target.value }))}
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                  >
                    <option value="Technical">Technical</option>
                    <option value="Sports">Sports</option>
                    <option value="Cultural">Cultural</option>
                    <option value="Academic">Academic</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Level <span className="text-redAccent">*</span>
                  </label>
                  <select
                    value={formData.level}
                    onChange={(e) => setFormData((prev) => ({ ...prev, level: e.target.value }))}
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                  >
                    <option value="College">College</option>
                    <option value="State">State</option>
                    <option value="National">National</option>
                    <option value="International">International</option>
                  </select>
                </div>
              </div>

              {/* Position & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Position / Award <span className="text-redAccent">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.position}
                    onChange={(e) => {
                      setFormData((prev) => ({ ...prev, position: e.target.value }));
                      setFormErrors((prev) => ({ ...prev, position: undefined }));
                    }}
                    placeholder="e.g. First / Winner / Runner Up / Gold"
                    className={`w-full px-3.5 py-2 text-xs border rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden ${
                      formErrors.position ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'
                    }`}
                  />
                  {formErrors.position && <p className="text-xs text-rose-600 mt-1">{formErrors.position}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date of Event / Issuance <span className="text-redAccent">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.achievement_date}
                    max={new Date().toISOString().split('T')[0]}
                    onChange={(e) => {
                      setFormData((prev) => ({ ...prev, achievement_date: e.target.value }));
                      setFormErrors((prev) => ({ ...prev, achievement_date: undefined }));
                    }}
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                  />
                  {formErrors.achievement_date && (
                    <p className="text-xs text-rose-600 mt-1">{formErrors.achievement_date}</p>
                  )}
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description / Remarks <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Provide any additional event details, project highlights, or organizer context..."
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>

              {/* OPTIONAL: Additional Pictures Upload (Replaces single event photo) */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-maroon-700" />
                    <span>Additional Pictures (Optional)</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {additionalPictures.length} of 5 added
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  For example a photo of receiving the prize or certificate. These may be used on the achievement poster.
                </p>

                {picError && (
                  <p className="text-xs text-rose-600 font-medium">{picError}</p>
                )}

                {/* Additional Pictures Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {additionalPictures.map((pic, idx) => (
                    <div
                      key={idx}
                      className="relative rounded-2xl overflow-hidden border border-slate-200 aspect-[4/3] bg-slate-100 group shadow-2xs"
                    >
                      <img
                        src={pic.url}
                        alt={`Additional picture ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveAdditionalPic(idx)}
                        className="absolute top-2 right-2 p-1 bg-rose-600 text-white rounded-lg shadow-md opacity-90 hover:opacity-100 transition"
                        title="Remove picture"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {/* Add Picture Button if slots remain */}
                  {additionalPictures.length < 5 && (
                    <button
                      type="button"
                      onClick={() => additionalPicInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-300 hover:border-maroon-500 rounded-2xl aspect-[4/3] flex flex-col items-center justify-center gap-1 text-slate-500 hover:text-maroon-700 bg-slate-50/50 hover:bg-slate-50 transition"
                    >
                      <Plus className="w-5 h-5" />
                      <span className="text-[11px] font-bold">Add Picture</span>
                      <span className="text-[9px] text-slate-400">JPG/PNG ≤ 5MB</span>
                    </button>
                  )}
                </div>

                <input
                  ref={additionalPicInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/jpg"
                  multiple
                  onChange={(e) => handleAdditionalPicturesChosen(e.target.files)}
                  className="hidden"
                />
              </div>
            </div>

            {/* Right 5 Columns: Certificate Viewer & Thumbnails Gallery */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-card space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wider">
                    <FileText className="w-4 h-4 text-maroon-700" />
                    <span>Attached Evidence ({uploadedCerts.length})</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => setCurrentStep(2)}
                    className="text-xs text-maroon-700 font-bold hover:underline"
                  >
                    Edit Files
                  </button>
                </div>

                {/* Live Certificate Viewer with full multi-doc and ZIP download */}
                <CertificateViewer
                  certificateUrls={uploadedCerts.map((c) => c.url)}
                  certificateName={uploadedCerts[activeCertIndex]?.name}
                  studentName={user?.name}
                  title={formData.title}
                  allowDownload={true}
                />
              </div>
            </div>
          </div>

          {/* Step 3 Bottom Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200 bg-white p-4 rounded-2xl shadow-xs">
            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Uploads</span>
            </button>

            <button
              type="button"
              onClick={handleProceedToSubmit}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition"
            >
              <span>Continue to Final Review</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* STEP 4: CONFIRM & SUBMIT                                 */}
      {/* ======================================================== */}
      {currentStep === 4 && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-card space-y-6 max-w-3xl mx-auto animate-fadeIn">
          <div className="border-b border-slate-100 pb-4">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-maroon-100 text-maroon-800 uppercase">
              Step 4 of 4
            </span>
            <h3 className="text-xl font-bold text-slate-900 font-display mt-1">
              Confirm &amp; Submit Achievement
            </h3>
            <p className="text-xs text-slate-500">
              Please review the final summary and verify authenticity before submitting for coordinator review.
            </p>
          </div>

          {/* Read-Only Review Card */}
          <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl space-y-5">
            {/* Header info */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Participation
                </span>
                <span className="text-sm font-bold text-slate-900">
                  {formData.type === 'Team' ? `Team (${formData.team_name || 'Team Achievement'})` : 'Individual Achievement'}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Date of Event
                </span>
                <span className="text-xs font-bold text-slate-700">{formData.achievement_date}</span>
              </div>
            </div>

            {/* Members Section (if Team) */}
            {formData.type === 'Team' && (
              <div className="space-y-2 pb-4 border-b border-slate-200">
                <span className="text-[11px] font-bold text-slate-600 block">
                  Team Members ({formData.members.length}):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {formData.members.map((m) => (
                    <div
                      key={m.user_id}
                      className="p-2 bg-white border border-slate-200 rounded-xl flex items-center gap-2.5 text-xs"
                    >
                      <img
                        src={m.photo_url}
                        alt={m.name}
                        className="w-7 h-7 rounded-full object-cover border border-slate-200"
                      />
                      <div className="truncate">
                        <p className="font-bold text-slate-800 truncate">
                          {m.name} {m.is_lead && <span className="text-maroon-700 font-black">(Lead)</span>}
                        </p>
                        <p className="text-[10px] text-slate-400">{m.usn} • {m.department}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Achievement Details */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-4 border-b border-slate-200 text-xs">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Category</span>
                <span className="font-bold text-slate-800">{formData.category}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Level</span>
                <span className="font-bold text-slate-800">{formData.level}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Position</span>
                <span className="font-bold text-maroon-700">{formData.position}</span>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Title</span>
                <span className="font-bold text-slate-900 text-sm">{formData.title}</span>
              </div>
              {formData.description && (
                <div className="col-span-2 sm:col-span-3">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Description</span>
                  <p className="text-slate-600 mt-0.5">{formData.description}</p>
                </div>
              )}
            </div>

            {/* Certificates Thumbnails */}
            <div className="space-y-2 pb-4 border-b border-slate-200">
              <span className="text-[11px] font-bold text-slate-600 block">
                Certificate Documents Attached ({uploadedCerts.length}):
              </span>
              <div className="flex flex-wrap gap-2">
                {uploadedCerts.map((c, idx) => (
                  <div
                    key={idx}
                    className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs flex items-center gap-2"
                  >
                    <FileText className="w-3.5 h-3.5 text-maroon-700" />
                    <span className="font-medium text-slate-700 max-w-[200px] truncate">{c.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Additional Pictures Thumbnails (if any) */}
            {additionalPictures.length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-slate-600 block">
                  Additional Pictures ({additionalPictures.length}):
                </span>
                <div className="flex flex-wrap gap-2">
                  {additionalPictures.map((pic, idx) => (
                    <img
                      key={idx}
                      src={pic.url}
                      alt={`Pic ${idx + 1}`}
                      className="w-16 h-12 object-cover rounded-xl border border-slate-200"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Genuine Declaration Checkbox */}
          <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedGenuine}
                onChange={(e) => setConfirmedGenuine(e.target.checked)}
                className="w-4 h-4 mt-0.5 text-maroon-700 rounded-sm focus:ring-maroon-500"
              />
              <span className="text-xs text-amber-950 font-semibold leading-relaxed">
                I confirm these details are correct and the certificates are genuine. I understand that submitting false or forged documents is a punishable academic offense at SMVITM Bantakal.
              </span>
            </label>
          </div>

          {/* Submit Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCurrentStep(3)}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Review</span>
            </button>

            <button
              type="button"
              disabled={isSubmitting || !confirmedGenuine}
              onClick={handleSubmitAchievement}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition disabled:opacity-40"
            >
              {isSubmitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isEditMode ? 'Re-submit Achievement' : 'Submit Achievement'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* STEP 5: SUCCESS SCREEN                                   */}
      {/* ======================================================== */}
      {currentStep === 5 && (
        <div className="bg-white border border-slate-200 rounded-3xl p-8 sm:p-12 shadow-card text-center max-w-xl mx-auto space-y-6 animate-scaleUp">
          <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center shadow-xs">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h3 className="text-2xl font-black text-slate-900 tracking-tight font-display">
              {isEditMode ? 'Achievement Re-submitted!' : 'Achievement Submitted!'}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
              Your achievement evidence has been submitted successfully to the departmental coordinator for official institutional verification.
            </p>
          </div>

          {/* Members list summary (for Team records) */}
          {formData.type === 'Team' && formData.members.length > 0 && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-left space-y-2">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                Team Achievement Shared With ({formData.members.length} members):
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {formData.members.map((m) => (
                  <div key={m.user_id} className="flex items-center gap-2 text-xs text-slate-700">
                    <UserAvatar src={m.photo_url} name={m.name} className="w-5 h-5 rounded-full" />
                    <span className="font-semibold truncate">{m.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setUploadedCerts([]);
                setAdditionalPictures([]);
                setFormData({
                  type: 'Individual',
                  team_name: '',
                  members: user ? [{
                    user_id: user.user_id,
                    name: user.name,
                    usn: user.usn_or_emp_id,
                    department: user.department,
                    photo_url: user.photo_url,
                    is_lead: true,
                  }] : [],
                  additional_picture_urls: [],
                  event_photo_url: '',
                  title: '',
                  category: 'Technical',
                  level: 'College',
                  position: '',
                  achievement_date: new Date().toISOString().split('T')[0],
                  description: '',
                  certificate_url: '',
                  certificate_urls: [],
                  certificate_name: '',
                });
                setCurrentStep(1);
              }}
              className="w-full sm:w-auto px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition"
            >
              Add Another Achievement
            </button>

            <Link
              to="/student/my-achievements"
              className="w-full sm:w-auto px-6 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition inline-flex items-center justify-center gap-1.5"
            >
              <span>View My Achievements</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      )}

      {/* Duplicate Record Modal */}
      {isDuplicateModalOpen && duplicateRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-amber-800 font-bold text-sm">
                <AlertCircle className="w-5 h-5 text-amber-600" />
                <span>Existing Matching Submission</span>
              </div>
              <button
                type="button"
                onClick={() => setIsDuplicateModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <p>
                <strong>Title:</strong> {duplicateRecord.title}
              </p>
              <p>
                <strong>Date:</strong> {duplicateRecord.achievement_date}
              </p>
              <p>
                <strong>Submitted By:</strong> {duplicateRecord.student_name} ({duplicateRecord.student_usn})
              </p>
              <p>
                <strong>Status:</strong>{' '}
                <span className="font-bold text-maroon-700">{duplicateRecord.status}</span>
              </p>
              {duplicateRecord.certificate_url && (
                <div className="pt-2">
                  <span className="font-semibold block mb-1">Certificate Preview:</span>
                  <div className="max-h-48 overflow-hidden rounded-xl border border-slate-200">
                    <CertificateViewer
                      certificateUrl={duplicateRecord.certificate_url}
                      allowDownload={false}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsDuplicateModalOpen(false)}
                className="px-4 py-2 bg-maroon-700 text-white text-xs font-bold rounded-xl"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
