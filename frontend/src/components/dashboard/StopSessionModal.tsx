import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../services/api';

interface StopSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function StopSessionModal({ isOpen, onClose, onSuccess }: StopSessionModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stopError, setStopError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStopError(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleStopSession = async () => {
    setIsSubmitting(true);
    setStopError(null);
    try {
      await api.stopSession();
      onSuccess();
    } catch (err: any) {
      setStopError(err?.message || 'Failed to stop the session. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stop-session-title"
        className="bg-surface rounded-xl shadow-lg w-full max-w-sm overflow-hidden border border-borderline"
      >
        <div className="px-5 py-4 border-b border-borderline bg-[#FEE2E2]/50 flex items-center justify-between gap-2">
          <h2 id="stop-session-title" className="text-lg font-bold text-[#991B1B]">
            Stop Recording Session?
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close dialog"
            className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-lg text-inkMuted hover:text-ink hover:bg-surface transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          {stopError && (
            <div
              role="alert"
              className="mb-4 p-3 bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] rounded-lg text-xs font-medium"
            >
              {stopError}
            </div>
          )}

          <p className="text-inkMuted mb-5 text-sm leading-relaxed">
            Stopping this session will finalize and save all recorded posture samples to the database.
          </p>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-[44px] px-4 font-semibold text-sm text-ink bg-canvas hover:bg-[#E8EBE6] border border-borderline rounded-lg transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleStopSession}
              disabled={isSubmitting}
              className="min-h-[44px] px-5 font-semibold text-sm text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors disabled:opacity-50"
            >
              {isSubmitting ? 'Stopping...' : 'Stop Recording'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
