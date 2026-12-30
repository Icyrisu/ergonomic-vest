import { useEffect, useState, useRef } from 'react';
import { Socket } from 'socket.io-client';
import {
  Clock,
  RotateCcw,
  Play,
  Square,
  Wrench,
  AlertTriangle
} from 'lucide-react';

import ThreeModel from './ThreeModel';
import StartSessionModal from './dashboard/StartSessionModal';
import StopSessionModal from './dashboard/StopSessionModal';

interface DashboardProps {
  socket: Socket | null;
  mqttStatus?: string;
  isSocketConnected?: boolean;
}

type PostureStatus = 'Neutral Pose' | 'Working Pose' | 'Bad Pose';

interface SensorReading {
  pitch: number | null;
  status: PostureStatus | 'Waiting';
}

const getSensorCardClasses = (status: PostureStatus | 'Waiting') => {
  if (status === 'Bad Pose') {
    return {
      card: 'p-2.5 rounded-lg border border-[#FCA5A5] bg-[#FEE2E2]/60 flex flex-col justify-between gap-1 transition-colors',
      value: 'text-lg font-bold font-mono tabular-nums tracking-tight text-[#991B1B]',
      badge: 'text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] inline-block self-start',
    };
  }
  if (status === 'Working Pose') {
    return {
      card: 'p-2.5 rounded-lg border border-[#FCD34D] bg-[#FEF3C7]/60 flex flex-col justify-between gap-1 transition-colors',
      value: 'text-lg font-bold font-mono tabular-nums tracking-tight text-[#92400E]',
      badge: 'text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D] inline-block self-start',
    };
  }
  if (status === 'Neutral Pose') {
    return {
      card: 'p-2.5 rounded-lg border border-[#6EE7B7] bg-[#ECFDF5]/60 flex flex-col justify-between gap-1 transition-colors',
      value: 'text-lg font-bold font-mono tabular-nums tracking-tight text-[#065F46]',
      badge: 'text-[11px] font-semibold px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] border border-[#6EE7B7] inline-block self-start',
    };
  }
  return {
    card: 'p-2.5 rounded-lg border border-borderline bg-canvas/60 flex flex-col justify-between gap-1 transition-colors',
    value: 'text-lg font-bold font-mono tabular-nums tracking-tight text-inkMuted',
    badge: 'text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] inline-block self-start',
  };
};

export default function Dashboard({ socket, mqttStatus = 'CHECKING', isSocketConnected = false }: DashboardProps) {
  const [wrenchStatus, setWrenchStatus] = useState<boolean>(false);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isStopModalOpen, setIsStopModalOpen] = useState<boolean>(false);
  const [isSessionActive, setIsSessionActive] = useState<boolean>(false);

  const [hasTelemetry, setHasTelemetry] = useState<boolean>(false);
  const [overallStatus, setOverallStatus] = useState<PostureStatus>('Neutral Pose');
  const [isMLMode, setIsMLMode] = useState<boolean>(true);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [activeCameraView, setActiveCameraView] = useState<'perspective' | 'front' | 'side'>('perspective');
  const [showCharacter, setShowCharacter] = useState<boolean>(true);
  const [showSensors, setShowSensors] = useState<boolean>(true);
  const [tareFeedback, setTareFeedback] = useState<string | null>(null);

  const lastSensorState = useRef<Record<string, SensorReading>>({
    A: { pitch: null, status: 'Waiting' },
    B: { pitch: null, status: 'Waiting' },
    C: { pitch: null, status: 'Waiting' },
    D: { pitch: null, status: 'Waiting' },
    E: { pitch: null, status: 'Waiting' },
    F: { pitch: null, status: 'Waiting' },
  });
  const lastThrottleTime = useRef<number>(0);
  const hasReceivedAnyRef = useRef<boolean>(false);
  const [sensorValues] = useState<Record<string, SensorReading>>(lastSensorState.current);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isSessionActive) {
      interval = setInterval(() => {
        setElapsedSeconds(prev => prev + 1);
      }, 1000);
    } else {
      setElapsedSeconds(0);
    }
    return () => clearInterval(interval);
  }, [isSessionActive]);

  const formatTimer = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  useEffect(() => {
    if (!socket) return;

    const topicToInternalId: Record<string, string> = {
      'UMJ/EV/S1': 'A',
      'UMJ/EV/S2': 'B',
      'UMJ/EV/S3': 'C',
      'UMJ/EV/S4': 'D',
      'UMJ/EV/S5': 'E',
      'UMJ/EV/S6': 'F'
    };

    const bonesMap: Record<string, string> = {
      'F': 'pelvis',
      'E': 'spine2',
      'D': 'chest',
      'A': 'neck',
      'C': 'rShoulder',
      'B': 'lShoulder'
    };

    const spinePitch: Record<string, number> = {
      A: -90, D: -90, E: -90, F: -90
    };

    const updateSpineBones = () => {
      if (!(window as any).boneTargets) return;
      const t = (window as any).boneTargets;

      const bowF = spinePitch.F + 90;
      const bowE = spinePitch.E + 90;
      const bowD = spinePitch.D + 90;
      const bowA = spinePitch.A + 90;

      const toRad = (deg: number) => deg * (Math.PI / 180);
      const diffFtoE = toRad(bowE - bowF);

      if (t.pelvis) t.pelvis.x = toRad(bowF);
      if (t.spine1) t.spine1.x = diffFtoE / 2;
      if (t.spine2) t.spine2.x = diffFtoE / 2;
      if (t.chest)  t.chest.x  = toRad(bowD - bowE);
      if (t.neck)   t.neck.x   = toRad(bowA - bowD);
    };

    const handleSensorData = (data: any) => {
      const sid = topicToInternalId[data.topic];
      if (!sid) return;

      const pitchVal = data.pitch !== undefined ? Number(data.pitch) : 0;
      const statusVal: PostureStatus =
        data.status === 'Bad Pose' || data.status === 'Working Pose'
          ? data.status
          : 'Neutral Pose';

      lastSensorState.current[sid] = { pitch: pitchVal, status: statusVal };

      if (!hasReceivedAnyRef.current) {
        hasReceivedAnyRef.current = true;
        setHasTelemetry(true);
      }

      const styles = getSensorCardClasses(statusVal);
      const uiLabel = document.getElementById(`val-${sid}`);
      const uiStatus = document.getElementById(`status-${sid}`);
      const uiCard = document.getElementById(`card-${sid}`);

      if (uiLabel) {
        uiLabel.textContent = `${pitchVal.toFixed(1)}°`;
        uiLabel.className = styles.value;
      }
      if (uiStatus) {
        uiStatus.textContent = statusVal;
        uiStatus.className = styles.badge;
      }
      if (uiCard) {
        uiCard.className = styles.card;
      }

      const rxTicker = document.getElementById('rx-debug-ticker');
      if (rxTicker) {
        rxTicker.textContent = `Last packet: ${data.topic} (${pitchVal.toFixed(1)}°) at ${new Date().toLocaleTimeString()}`;
      }

      if ((window as any).updateBoneStatus) {
        (window as any).updateBoneStatus(bonesMap[sid], statusVal);
      }

      if (sid === 'B' || sid === 'C') {
        if ((window as any).boneTargets) {
          const boneName = bonesMap[sid];
          const t = (window as any).boneTargets[boneName];
          if (t) {
            const bowArm = pitchVal;
            const bowChest = spinePitch.D !== undefined ? spinePitch.D + 90 : 0;
            t.x = (bowArm - bowChest) * (Math.PI / 180);
            t.z = 0;
          }
        }
      } else {
        spinePitch[sid] = pitchVal;
        updateSpineBones();
      }

      const now = performance.now();
      if (now - lastThrottleTime.current > 200) {
        lastThrottleTime.current = now;
        const statuses = Object.values(lastSensorState.current).map(v => v.status);
        const newOverall: PostureStatus = statuses.includes('Bad Pose')
          ? 'Bad Pose'
          : statuses.includes('Working Pose')
          ? 'Working Pose'
          : 'Neutral Pose';
        setOverallStatus(prev => (prev !== newOverall ? newOverall : prev));
      }
    };

    const handleWrenchStatus = (isOn: boolean) => {
      setWrenchStatus(isOn);
      if (window.updateWrenchState) {
        window.updateWrenchState(isOn);
      }
    };

    const handleSessionStatus = (isActive: boolean) => {
      setIsSessionActive(isActive);
      if (!isActive) {
        setIsMLMode(true);
      }
    };

    const handleEvaluationMode = (payload: { useML?: boolean }) => {
      if (payload && typeof payload.useML === 'boolean') {
        setIsMLMode(payload.useML);
      }
    };

    const handleTareAck = () => {
      setTareFeedback('Zero set (0°)');
      setTimeout(() => setTareFeedback(null), 3000);
    };

    socket.on('sensor_data', handleSensorData);
    socket.on('wrench_status', handleWrenchStatus);
    socket.on('session_status', handleSessionStatus);
    socket.on('evaluation_mode', handleEvaluationMode);
    socket.on('tare_synced', handleTareAck);
    socket.on('tare_ack', handleTareAck);

    socket.emit('request_session_status');

    return () => {
      socket.off('sensor_data', handleSensorData);
      socket.off('wrench_status', handleWrenchStatus);
      socket.off('session_status', handleSessionStatus);
      socket.off('evaluation_mode', handleEvaluationMode);
      socket.off('tare_synced', handleTareAck);
      socket.off('tare_ack', handleTareAck);
    };
  }, [socket]);

  const handleCameraChange = (view: 'perspective' | 'front' | 'side') => {
    setActiveCameraView(view);
    if (window.setCameraView) {
      window.setCameraView(view);
    }
  };

  const handleToggleCharacter = () => {
    const next = !showCharacter;
    setShowCharacter(next);
    if (window.toggleCharacter) {
      window.toggleCharacter(next);
    }
  };

  const handleToggleSensors = () => {
    const next = !showSensors;
    setShowSensors(next);
    if (window.toggleSensors) {
      window.toggleSensors(next);
    }
  };

  const handleTare = () => {
    if (socket) {
      socket.emit('tare_request', { timestamp: new Date().toISOString() });
    }
    setTareFeedback('Zero set (0°)');
    setTimeout(() => setTareFeedback(null), 3000);
  };

  const spineSensors = [
    { id: 'A', code: 'S1', label: 'Neck' },
    { id: 'D', code: 'S4', label: 'Upper Back' },
    { id: 'E', code: 'S5', label: 'Mid Back' },
    { id: 'F', code: 'S6', label: 'Pelvis' },
  ];

  const armSensors = [
    { id: 'B', code: 'S2', label: 'Right Arm' },
    { id: 'C', code: 'S3', label: 'Left Arm' },
  ];

  const overallBadgeStyle = !hasTelemetry
    ? 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]'
    : overallStatus === 'Bad Pose'
    ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
    : overallStatus === 'Working Pose'
    ? 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
    : 'bg-[#ECFDF5] text-[#065F46] border-[#6EE7B7]';

  const overallDotStyle = !hasTelemetry
    ? 'bg-[#64748B]'
    : overallStatus === 'Bad Pose'
    ? 'bg-[#DC2626]'
    : overallStatus === 'Working Pose'
    ? 'bg-[#D97706]'
    : 'bg-[#059669]';

  const renderSensorCard = (s: { id: string; code: string; label: string }) => {
    const data = sensorValues[s.id] || { pitch: null, status: 'Waiting' };
    const styles = getSensorCardClasses(data.status);

    return (
      <div key={s.id} id={`card-${s.id}`} className={styles.card}>
        <div className="flex items-center justify-between gap-1">
          <span className="text-xs font-medium text-inkMuted truncate">{s.label}</span>
          <span className="text-[11px] font-mono font-semibold text-ink bg-surface/90 border border-borderline px-1.5 py-0.5 rounded shrink-0">
            {s.code}
          </span>
        </div>

        <span id={`val-${s.id}`} className={styles.value}>
          {data.pitch !== null ? `${data.pitch.toFixed(1)}°` : '--.-°'}
        </span>

        <span id={`status-${s.id}`} className={styles.badge}>
          {data.status === 'Waiting' ? 'Waiting' : data.status}
        </span>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3 lg:h-full lg:min-h-0">
      {(!isSocketConnected || mqttStatus === 'OFFLINE') && (
        <div
          role="status"
          className="bg-[#FEF3C7] border border-[#FCD34D] text-[#92400E] px-3.5 py-2.5 rounded-lg flex items-center gap-2.5 text-xs sm:text-sm font-medium shrink-0"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {!isSocketConnected
              ? 'WebSocket is offline. Waiting to reconnect to the backend telemetry service.'
              : 'MQTT broker is offline. Live vest sensor readings are paused until connection resumes.'}
          </span>
        </div>
      )}

      <section
        aria-label="Live posture and connection status"
        className="bg-surface px-3.5 py-2.5 rounded-xl border border-borderline flex flex-col xl:flex-row xl:items-center justify-between gap-3 shrink-0"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-inkMuted">Overall Posture</span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold px-2.5 py-1 rounded-md border ${overallBadgeStyle}`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${overallDotStyle}`} aria-hidden="true" />
              {hasTelemetry ? overallStatus : 'Waiting for telemetry'}
            </span>
          </div>

          <span
            className={`inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-md border ${
              isMLMode
                ? 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]'
                : 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
            }`}
            title={
              isMLMode
                ? 'Posture evaluated using the trained Random Forest model'
                : 'Manual threshold mode for dataset collection without ML'
            }
          >
            {isMLMode ? 'ML Model Active' : 'Dataset Mode'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-1 rounded-md border ${
                isSocketConnected
                  ? 'bg-[#ECFDF5] text-[#065F46] border-[#6EE7B7]'
                  : 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
              }`}
              title="WebSocket connection to backend"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${isSocketConnected ? 'bg-[#059669]' : 'bg-[#DC2626]'}`}
                aria-hidden="true"
              />
              WS {isSocketConnected ? 'Online' : 'Offline'}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-1 rounded-md border ${
                mqttStatus === 'ONLINE'
                  ? 'bg-[#ECFDF5] text-[#065F46] border-[#6EE7B7]'
                  : mqttStatus === 'OFFLINE'
                  ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                  : 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
              }`}
              title="Backend connection to MQTT broker"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  mqttStatus === 'ONLINE'
                    ? 'bg-[#059669]'
                    : mqttStatus === 'OFFLINE'
                    ? 'bg-[#DC2626]'
                    : 'bg-[#D97706]'
                }`}
                aria-hidden="true"
              />
              MQTT {mqttStatus === 'ONLINE' ? 'Online' : mqttStatus === 'OFFLINE' ? 'Offline' : 'Checking'}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums font-semibold text-ink bg-canvas px-2.5 py-1.5 rounded-md border border-borderline">
            <Clock className="w-3.5 h-3.5 text-inkMuted shrink-0" aria-hidden="true" />
            <span>{isSessionActive ? formatTimer(elapsedSeconds) : '00:00'}</span>
            <span
              className={`text-[11px] font-sans font-semibold px-1.5 py-0.5 rounded ${
                isSessionActive
                  ? 'bg-[#FEE2E2] text-[#991B1B]'
                  : 'text-inkMuted'
              }`}
            >
              {isSessionActive ? 'REC' : 'Idle'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleTare}
            title="Set current upright posture as zero baseline"
            className="min-h-[44px] md:min-h-[36px] px-3 text-xs font-semibold bg-surface hover:bg-canvas active:bg-brandSoft text-ink border border-borderline rounded-lg transition-colors inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5 text-inkMuted shrink-0" aria-hidden="true" />
            {tareFeedback ? <span className="text-[#065F46]">{tareFeedback}</span> : <span>Tare 0°</span>}
          </button>
        </div>
      </section>

      <div className="flex flex-col lg:flex-row gap-3 lg:flex-1 lg:min-h-0">
        <section
          aria-label="3D Biomechanics Model"
          className="shrink-0 lg:shrink lg:flex-1 lg:min-h-0 bg-surface rounded-xl border border-borderline flex flex-col overflow-hidden"
        >
          <div className="px-3.5 py-2.5 bg-surface border-b border-borderline flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="text-sm font-bold text-ink leading-tight">3D Biomechanics Model</h2>
              <p className="text-xs text-inkMuted hidden sm:block mt-0.5">
                Drag to rotate view, scroll to zoom
              </p>
            </div>

            <div className="flex items-center gap-1.5" role="group" aria-label="Camera presets">
              {(
                [
                  { key: 'side', label: 'Side' },
                  { key: 'front', label: 'Front' },
                  { key: 'perspective', label: '3D Iso' },
                ] as const
              ).map(preset => (
                <button
                  key={preset.key}
                  type="button"
                  aria-pressed={activeCameraView === preset.key}
                  onClick={() => handleCameraChange(preset.key)}
                  className={`min-h-[44px] md:min-h-[36px] px-3 text-xs font-semibold rounded-lg border whitespace-nowrap transition-colors ${
                    activeCameraView === preset.key
                      ? 'bg-brand text-white border-brand'
                      : 'bg-surface text-inkMuted border-borderline hover:bg-canvas hover:text-ink'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative h-[340px] sm:h-[380px] lg:h-auto lg:flex-1 lg:min-h-[320px] w-full bg-[#FAFBF9]">
            <ThreeModel />

            <div
              className="absolute bottom-3 left-3 flex items-center gap-2 bg-surface/95 p-1.5 rounded-lg border border-borderline"
              role="group"
              aria-label="3D display layers"
            >
              <button
                type="button"
                aria-pressed={showCharacter}
                onClick={handleToggleCharacter}
                className={`min-h-[44px] md:min-h-[34px] px-3 rounded-md font-semibold text-xs transition-colors border ${
                  showCharacter
                    ? 'bg-ink text-white border-ink'
                    : 'bg-surface text-inkMuted border-borderline hover:bg-canvas hover:text-ink'
                }`}
              >
                Mesh
              </button>
              <button
                type="button"
                aria-pressed={showSensors}
                onClick={handleToggleSensors}
                className={`min-h-[44px] md:min-h-[34px] px-3 rounded-md font-semibold text-xs transition-colors border ${
                  showSensors
                    ? 'bg-ink text-white border-ink'
                    : 'bg-surface text-inkMuted border-borderline hover:bg-canvas hover:text-ink'
                }`}
              >
                Sensors
              </button>
            </div>

            <div className="hidden xl:block absolute bottom-3 right-3 bg-surface/95 px-2.5 py-1.5 rounded-md border border-borderline">
              <span id="rx-debug-ticker" className="text-[11px] font-mono tabular-nums text-inkMuted">
                Waiting for MQTT telemetry
              </span>
            </div>
          </div>
        </section>

        <aside
          aria-label="Session controls and sensor readings"
          className="w-full lg:w-[340px] xl:w-[380px] flex flex-col gap-3 shrink-0"
        >
          {!isSessionActive ? (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="w-full min-h-[48px] px-4 bg-brand hover:bg-brandHover active:bg-[#08382A] text-white rounded-xl font-semibold text-sm transition-colors flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
              <span>Start Recording Session</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsStopModalOpen(true)}
              className="w-full min-h-[48px] px-4 bg-[#B91C1C] hover:bg-[#991B1B] active:bg-[#7F1D1D] text-white rounded-xl font-semibold text-sm transition-colors flex items-center justify-center gap-2"
            >
              <Square className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
              <span>Stop Recording Session</span>
            </button>
          )}

          <div className="bg-surface p-3.5 rounded-xl border border-borderline flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                  wrenchStatus
                    ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]'
                    : 'bg-canvas border-borderline text-inkMuted'
                }`}
                aria-hidden="true"
              >
                <Wrench className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-ink leading-tight">Impact Wrench</h2>
                <p className="text-xs text-inkMuted mt-0.5">Tool vibration telemetry</p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono text-xs font-semibold shrink-0 ${
                wrenchStatus
                  ? 'bg-[#ECFDF5] text-[#065F46] border-[#6EE7B7]'
                  : 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${wrenchStatus ? 'bg-[#059669]' : 'bg-[#64748B]'}`}
                aria-hidden="true"
              />
              {wrenchStatus ? 'ACTIVE (ON)' : 'OFF'}
            </span>
          </div>

          <div className="bg-surface p-3.5 rounded-xl border border-borderline flex flex-col gap-3 flex-1">
            <div className="flex items-baseline justify-between gap-2 border-b border-borderline pb-2">
              <h2 className="text-sm font-bold text-ink">Pitch Angles</h2>
              <span className="text-xs text-inkMuted">Relative to upright</span>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-inkMuted">Spine Chain (S1, S4, S5, S6)</span>
              <div className="grid grid-cols-2 gap-2">
                {spineSensors.map(renderSensorCard)}
              </div>
            </div>

            <div className="flex flex-col gap-1.5 pt-2 border-t border-borderline">
              <span className="text-xs font-semibold text-inkMuted">Arms (S2, S3)</span>
              <div className="grid grid-cols-2 gap-2">
                {armSensors.map(renderSensorCard)}
              </div>
            </div>
          </div>
        </aside>
      </div>

      <StartSessionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => setIsModalOpen(false)}
      />

      <StopSessionModal
        isOpen={isStopModalOpen}
        onClose={() => setIsStopModalOpen(false)}
        onSuccess={() => setIsStopModalOpen(false)}
      />
    </div>
  );
}
