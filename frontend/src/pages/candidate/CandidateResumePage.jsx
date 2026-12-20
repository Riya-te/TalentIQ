import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, FileText, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import { resumesService } from '../../services/resumes.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { ErrorState, Spinner } from '../../components/ui/Feedback';
import { formatDateTime, formatFileSize } from '../../utils/formatters';

const ALLOWED_EXT = ['.pdf', '.docx'];
const MAX_MB = 5;

export function CandidateResumePage() {
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [resume, setResume] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadResume = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await resumesService.getMine();
      setResume(data);
    } catch (err) {
      if (err.response?.status === 404) {
        setResume(null);
      } else {
        setError(extractErrorMessage(err, 'Unable to load resume metadata.'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadResume();
    });
    return () => {
      active = false;
    };
  }, [loadResume]);

  const processFile = async (file) => {
    if (!file) return;
    setUploadError('');

    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_EXT.some((ext) => lower.endsWith(ext));
    if (!validExt) {
      setUploadError('Only PDF (.pdf) and DOCX (.docx) files are accepted.');
      return;
    }

    if (file.size > MAX_MB * 1024 * 1024) {
      setUploadError(`File exceeds the ${MAX_MB} MB maximum size limit.`);
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const saved = await resumesService.upload(file, (pct) => setProgress(pct));
      setResume(saved);
      toast.success(resume ? 'Resume replaced successfully.' : 'Resume uploaded successfully.');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Resume upload failed.');
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    await processFile(file);
    e.target.value = '';
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    await processFile(file);
  };

  const handleDownload = async () => {
    if (!resume?._id) return;
    setDownloading(true);
    try {
      await resumesService.download(resume._id, resume.originalFilename);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to download resume.'));
    } finally {
      setDownloading(false);
    }
  };

  const handleDelete = async () => {
    if (!resume?._id) return;
    setDeleting(true);
    try {
      await resumesService.remove(resume._id);
      toast.success('Resume deleted.');
      setDeleteOpen(false);
      await loadResume();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to delete resume.'));
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <Spinner label="Loading resume..." />;
  if (error) return <ErrorState message={error} onRetry={loadResume} />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageBanner
        eyebrow="Verified Document Vault"
        title="Resume Management"
        description="Upload a PDF or DOCX resume. Every file is verified by binary signature and stored outside public directories."
      />

      <Card className="shadow-[0_12px_36px_-22px_rgba(11,16,32,0.22)]">
        <CardHeader
          title={resume ? 'Replace Current Resume' : 'Upload Your Resume'}
          description="Drag and drop a file below or click to browse (PDF / DOCX, max 5 MB)."
        />
        <CardBody>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleFileSelected}
            className="hidden"
          />

          <div
            onClick={() => !uploading && fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploading) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-all ${
              isDragging
                ? 'scale-[1.01] border-[#3563F6] bg-[#EEF3FF] shadow-inner'
                : 'border-slate-300 bg-gradient-to-b from-[#F5F7FC] to-white hover:border-[#3563F6] hover:bg-[#EEF3FF]/40'
            }`}
          >
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3563F6] to-[#A7A5FF] text-white shadow-md">
              <UploadCloud className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-[#0B1020]">
              {uploading
                ? 'Uploading & verifying signature…'
                : isDragging
                  ? 'Drop your resume here'
                  : 'Drag & drop your PDF or DOCX, or click to select'}
            </p>
            <p className="mt-1.5 max-w-md text-xs text-slate-500">
              Replacing your resume keeps previous versions attached to past job applications intact.
            </p>
          </div>

          {uploading && (
            <div className="mt-5 space-y-2">
              <div className="flex justify-between text-xs font-medium text-slate-600 tabular-nums">
                <span>Uploading to TalentIQ storage…</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#3563F6] to-[#A7A5FF] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {uploadError && (
            <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {uploadError}
            </p>
          )}
        </CardBody>
      </Card>

      {resume && (
        <Card className="overflow-hidden shadow-[0_12px_36px_-22px_rgba(11,16,32,0.22)]">
          <div className="surface-midnight flex items-center justify-between px-6 py-3.5 text-white">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C7C5FF]">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              Active Verified Resume
            </span>
            <Badge tone="green">Stored ({resume.storageProvider})</Badge>
          </div>
          <CardBody>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#3563F6]">
                  <FileText className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-base font-semibold text-[#0B1020]">{resume.originalFilename}</p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {formatFileSize(resume.fileSize)} · Uploaded {formatDateTime(resume.uploadedAt)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link to="/candidate/intelligence">
                  <Button size="sm" className="bg-[#3563F6] text-white hover:bg-[#2952DC]">
                    <Sparkles className="h-4 w-4" />
                    Analyze Skill Gaps
                  </Button>
                </Link>
                <Button variant="secondary" size="sm" onClick={handleDownload} isLoading={downloading}>
                  <Download className="h-4 w-4" />
                  Download
                </Button>
                <Button variant="dangerOutline" size="sm" onClick={() => setDeleteOpen(true)}>
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete resume?"
        description="Resumes attached to existing job applications cannot be deleted and must be replaced instead."
        confirmLabel="Delete Resume"
        isLoading={deleting}
      />
    </div>
  );
}
