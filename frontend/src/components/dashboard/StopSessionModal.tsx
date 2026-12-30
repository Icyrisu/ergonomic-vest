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
        className="bg-surface rounded-lg shadow-lg w-full max-w-sm overflow-hidden border border-[#D5D9DF]"
      >
        <div className="px-5 py-3.5 border-b border-hairline bg-canvas flex items-center justify-between gap-2">
          <h2 id="stop-session-title" className="text-base font-bold text-[#B91C1C]">
            Stop Recording Session?
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close dialog"
            className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-md text-inkMuted hover:text-ink hover:bg-surface transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          {stopError && (
            <div
              role="alert"
              className="mb-4 px-3 py-2.5 border-l-4 border-l-[#B91C1C] bg-canvas border border-hairline text-[#B91C1C] rounded text-xs font-medium"
            >
              {stopError}
            </div>
          )}

          <p className="text-inkMuted mb-5 text-xs leading-relaxed">
            Stopping this session finalizes and saves all recorded posture samples to the database.
          </p>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-[44px] md:min-h-[38px] px-4 font-semibold text-xs text-ink bg-surface hover:bg-canvas border border-[#D5D9DF] rounded-md transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleStopSession}
              disabled={isSubmitting}
              className="min-h-[44px] md:min-h-[38px] px-4 font-semibold text-xs text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-md transition-colors disabled:opacity-50"
            >
              {isSubmitting ? 'Stopping...' : 'Stop Recording'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
