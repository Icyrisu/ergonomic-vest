import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../services/api';

interface StartSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function StartSessionModal({ isOpen, onClose, onSuccess }: StartSessionModalProps) {
  const [sessionName, setSessionName] = useState('');
  const [workerName, setWorkerName] = useState('');
  const [workerId, setWorkerId] = useState('');
  const [groupName, setGroupName] = useState('');
  const [formError, setFormError] = useState('');
  const [tolerance, setTolerance] = useState<number>(10);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const defaultPoses: Record<string, number[]> = {
    'UMJ/EV/S1': [0, 10],
    'UMJ/EV/S2': [-20, 20],
    'UMJ/EV/S3': [-20, 20],
    'UMJ/EV/S4': [0, 20],
    'UMJ/EV/S5': [-10, 10],
    'UMJ/EV/S6': [-10, 10],
  };

  const [enableManualPose, setEnableManualPose] = useState(false);
  const [useDefault, setUseDefault] = useState(true);
  const [neutralPoses, setNeutralPoses] = useState(defaultPoses);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setIsSubmitting(true);

    try {
      const payloadPoses: any = { ...(useDefault ? defaultPoses : neutralPoses) };
      payloadPoses.tolerance = tolerance;
      payloadPoses.useML = !enableManualPose;

      await api.startSession({
        session_name: sessionName,
        name: workerName,
        id: workerId,
        group: groupName,
        neutralPoses: payloadPoses
      });

      setSessionName('');
      setWorkerName('');
      setWorkerId('');
      setGroupName('');
      onSuccess();
    } catch (err: any) {
      setFormError(err.message || 'Failed to start recording session.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const sensorFields = [
    { id: 'UMJ/EV/S1', label: 'Neck (S1)' },
    { id: 'UMJ/EV/S2', label: 'Right Arm (S2)' },
    { id: 'UMJ/EV/S3', label: 'Left Arm (S3)' },
    { id: 'UMJ/EV/S4', label: 'Upper Back (S4)' },
    { id: 'UMJ/EV/S5', label: 'Mid Back (S5)' },
    { id: 'UMJ/EV/S6', label: 'Pelvis (S6)' }
  ];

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
        aria-labelledby="start-session-title"
        className="bg-surface rounded-xl shadow-lg w-full max-w-lg max-h-[92dvh] overflow-y-auto border border-borderline"
      >
        <div className="px-5 py-4 border-b border-borderline bg-canvas/60 flex items-start justify-between gap-3">
          <div>
            <h2 id="start-session-title" className="text-lg font-bold text-ink">
              Start Recording Session
            </h2>
            <p className="text-xs sm:text-sm text-inkMuted mt-0.5">
              Enter worker details and posture evaluation mode.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close dialog"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 inline-flex items-center justify-center rounded-lg text-inkMuted hover:text-ink hover:bg-surface transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          <form onSubmit={handleSubmit}>
            {formError && (
              <div
                role="alert"
                className="mb-4 p-3 bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] rounded-lg text-sm font-medium"
              >
                {formError}
              </div>
            )}

            <div className="space-y-3.5 mb-5">
              <div>
                <label htmlFor="session-name" className="block text-xs font-semibold text-ink mb-1">
                  Session Name
                </label>
                <input
                  id="session-name"
                  type="text"
                  required
                  value={sessionName}
                  onChange={(e) => setSessionName(e.target.value)}
                  placeholder="e.g., Session-001"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-canvas/60 border border-borderline rounded-lg text-sm text-ink placeholder:text-inkMuted focus:bg-surface focus:border-brand transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="worker-name" className="block text-xs font-semibold text-ink mb-1">
                    Worker Name
                  </label>
                  <input
                    id="worker-name"
                    type="text"
                    required
                    value={workerName}
                    onChange={(e) => setWorkerName(e.target.value)}
                    placeholder="Full name"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-canvas/60 border border-borderline rounded-lg text-sm text-ink placeholder:text-inkMuted focus:bg-surface focus:border-brand transition-colors"
                  />
                </div>

                <div>
                  <label htmlFor="worker-id" className="block text-xs font-semibold text-ink mb-1">
                    Worker ID
                  </label>
                  <input
                    id="worker-id"
                    type="text"
                    required
                    value={workerId}
                    onChange={(e) => setWorkerId(e.target.value)}
                    placeholder="ID number"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-canvas/60 border border-borderline rounded-lg text-sm text-ink placeholder:text-inkMuted focus:bg-surface focus:border-brand transition-colors"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="worker-group" className="block text-xs font-semibold text-ink mb-1">
                  Group <span className="text-inkMuted font-normal">(Optional)</span>
                </label>
                <input
                  id="worker-group"
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Department or station"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-canvas/60 border border-borderline rounded-lg text-sm text-ink placeholder:text-inkMuted focus:bg-surface focus:border-brand transition-colors"
                />
              </div>
            </div>

            <div className="mb-5 p-4 border border-borderline rounded-xl bg-canvas/50">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <span id="manual-mode-label" className="text-sm font-bold text-ink block">
                    Manual Angle Parameters
                  </span>
                  <span className="text-xs text-inkMuted">
                    {enableManualPose
                      ? 'Enabled: manual dataset collection without ML'
                      : 'Disabled: Random Forest ML model evaluates posture'}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enableManualPose}
                  aria-labelledby="manual-mode-label"
                  onClick={() => setEnableManualPose(prev => !prev)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-150 ${
                    enableManualPose ? 'bg-[#B45309]' : 'bg-[#64748B]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-150 ${
                      enableManualPose ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {!enableManualPose ? (
                <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#6EE7B7] text-[#065F46] text-xs leading-relaxed">
                  <span className="font-bold block mb-0.5">Machine Learning Model Active</span>
                  Posture classification (Neutral Pose, Working Pose, Bad Pose) is evaluated automatically by the trained Random Forest model.
                </div>
              ) : (
                <>
                  <div className="mb-3 p-2.5 rounded-lg bg-[#FEF3C7] border border-[#FCD34D] text-[#92400E] text-xs flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>Dataset Collection Mode:</strong> ML evaluation is turned off.
                    </span>
                    <label
                      htmlFor="use-default-angles"
                      className="flex items-center gap-2 font-semibold text-ink select-none min-h-[32px]"
                    >
                      <input
                        id="use-default-angles"
                        type="checkbox"
                        checked={useDefault}
                        onChange={(e) => setUseDefault(e.target.checked)}
                        className="w-4 h-4 rounded border-borderline accent-brand"
                      />
                      <span>Use Default</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {sensorFields.map((sensor) => (
                      <div key={sensor.id} className="flex flex-col">
                        <span className="text-xs font-semibold text-inkMuted mb-1">{sensor.label}</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            aria-label={`${sensor.label} minimum angle`}
                            disabled={useDefault}
                            value={useDefault ? defaultPoses[sensor.id][0] : neutralPoses[sensor.id][0]}
                            onChange={(e) =>
                              setNeutralPoses({
                                ...neutralPoses,
                                [sensor.id]: [Number(e.target.value), neutralPoses[sensor.id][1]]
                              })
                            }
                            className="w-full min-h-[40px] px-2.5 py-1.5 text-sm font-mono tabular-nums bg-surface border border-borderline rounded-lg disabled:bg-canvas disabled:text-inkMuted"
                          />
                          <span className="text-inkMuted font-semibold text-xs" aria-hidden="true">to</span>
                          <input
                            type="number"
                            aria-label={`${sensor.label} maximum angle`}
                            disabled={useDefault}
                            value={useDefault ? defaultPoses[sensor.id][1] : neutralPoses[sensor.id][1]}
                            onChange={(e) =>
                              setNeutralPoses({
                                ...neutralPoses,
                                [sensor.id]: [neutralPoses[sensor.id][0], Number(e.target.value)]
                              })
                            }
                            className="w-full min-h-[40px] px-2.5 py-1.5 text-sm font-mono tabular-nums bg-surface border border-borderline rounded-lg disabled:bg-canvas disabled:text-inkMuted"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col mt-3.5">
                    <label htmlFor="tolerance-deg" className="text-xs font-semibold text-ink mb-1">
                      Tolerance Pose (Degrees)
                    </label>
                    <input
                      id="tolerance-deg"
                      type="number"
                      value={tolerance}
                      onChange={(e) => setTolerance(parseFloat(e.target.value))}
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono tabular-nums bg-surface border border-borderline rounded-lg disabled:bg-canvas disabled:text-inkMuted"
                      required
                      disabled={useDefault}
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="min-h-[44px] px-4 font-semibold text-sm text-ink bg-canvas hover:bg-[#E8EBE6] border border-borderline rounded-lg transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] px-5 font-semibold text-sm text-white bg-brand hover:bg-brandHover rounded-lg transition-colors disabled:opacity-50"
              >
                {isSubmitting ? 'Starting...' : 'Start Recording'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
