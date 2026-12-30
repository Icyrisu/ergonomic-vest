import { useEffect, useState, useRef } from 'react';
import { Socket } from 'socket.io-client';
import { RotateCcw, Play, Square } from 'lucide-react';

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

const MAX_TRACE_POINTS = 40;

const getStatusColor = (status: PostureStatus | 'Waiting') => {
  if (status === 'Bad Pose') return { text: 'text-[#B91C1C]', dot: 'bg-[#B91C1C]', bar: 'bg-[#B91C1C]', short: 'Bad' };
  if (status === 'Working Pose') return { text: 'text-[#B45309]', dot: 'bg-[#B45309]', bar: 'bg-[#B45309]', short: 'Working' };
  if (status === 'Neutral Pose') return { text: 'text-[#047857]', dot: 'bg-[#047857]', bar: 'bg-[#047857]', short: 'Neutral' };
  return { text: 'text-inkMuted', dot: 'bg-[#9CA3AF]', bar: 'bg-[#9CA3AF]', short: 'Idle' };
};

const computeTiltPercent = (sid: string, pitch: number | null) => {
  if (pitch === null) return 0;
  const deviation = sid === 'B' || sid === 'C' ? Math.abs(pitch) : Math.abs(pitch + 90);
  return Math.min(100, Math.max(2, Math.round((deviation / 90) * 100)));
};

const buildPolylinePoints = (values: number[], width: number, height: number) => {
  if (values.length < 2) return '';
  const stepX = width / (MAX_TRACE_POINTS - 1);
  const startOffset = (MAX_TRACE_POINTS - values.length) * stepX;
  return values
    .map((v, i) => {
      const clamped = Math.max(-100, Math.min(10, v));
      const norm = (clamped - (-100)) / 110;
      const x = startOffset + i * stepX;
      const y = height - norm * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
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
  const [tareFeedback, setTareFeedback] = useState<boolean>(false);
  const [traceData, setTraceData] = useState<{ s1: number[]; s4: number[]; s5: number[]; s6: number[] }>({
    s1: [],
    s4: [],
    s5: [],
    s6: [],
  });

  const lastSensorState = useRef<Record<string, SensorReading>>({
    A: { pitch: null, status: 'Waiting' },
    B: { pitch: null, status: 'Waiting' },
    C: { pitch: null, status: 'Waiting' },
    D: { pitch: null, status: 'Waiting' },
    E: { pitch: null, status: 'Waiting' },
    F: { pitch: null, status: 'Waiting' },
  });
  const traceRef = useRef<{ s1: number[]; s4: number[]; s5: number[]; s6: number[] }>({
    s1: [],
    s4: [],
    s5: [],
    s6: [],
  });
  const lastThrottleTime = useRef<number>(0);
  const hasReceivedAnyRef = useRef<boolean>(false);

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

      if (sid === 'A') {
        traceRef.current.s1 = [...traceRef.current.s1.slice(-(MAX_TRACE_POINTS - 1)), pitchVal];
      } else if (sid === 'D') {
        traceRef.current.s4 = [...traceRef.current.s4.slice(-(MAX_TRACE_POINTS - 1)), pitchVal];
      } else if (sid === 'E') {
        traceRef.current.s5 = [...traceRef.current.s5.slice(-(MAX_TRACE_POINTS - 1)), pitchVal];
      } else if (sid === 'F') {
        traceRef.current.s6 = [...traceRef.current.s6.slice(-(MAX_TRACE_POINTS - 1)), pitchVal];
      }

      const palette = getStatusColor(statusVal);
      const valEl = document.getElementById(`val-${sid}`);
      const statusTextEl = document.getElementById(`status-text-${sid}`);
      const statusDotEl = document.getElementById(`status-dot-${sid}`);
      const barEl = document.getElementById(`bar-${sid}`);

      if (valEl) {
        valEl.textContent = `${pitchVal.toFixed(1)}°`;
        valEl.className = 'font-mono tabular-nums text-xs font-semibold text-right text-ink';
      }
      if (statusTextEl) {
        statusTextEl.textContent = palette.short;
        statusTextEl.className = `text-xs font-medium ${palette.text}`;
      }
      if (statusDotEl) {
        statusDotEl.className = `w-1.5 h-1.5 rounded-full shrink-0 ${palette.dot}`;
      }
      if (barEl) {
        barEl.style.width = `${computeTiltPercent(sid, pitchVal)}%`;
        barEl.className = `h-full rounded-full transition-[width] duration-150 ${palette.bar}`;
      }

      const rxBar = document.getElementById('status-bar-rx');
      if (rxBar) {
        rxBar.textContent = `RX ${data.topic} ${pitchVal.toFixed(1)}° · ${new Date().toLocaleTimeString()}`;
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
        setTraceData({
          s1: traceRef.current.s1.slice(),
          s4: traceRef.current.s4.slice(),
          s5: traceRef.current.s5.slice(),
          s6: traceRef.current.s6.slice(),
        });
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
      setTareFeedback(true);
      setTimeout(() => setTareFeedback(false), 2500);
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
    setTareFeedback(true);
    setTimeout(() => setTareFeedback(false), 2500);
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

  const verdictBorder = !hasTelemetry
    ? 'border-l-[#9CA3AF]'
    : overallStatus === 'Bad Pose'
    ? 'border-l-[#B91C1C]'
    : overallStatus === 'Working Pose'
    ? 'border-l-[#B45309]'
    : 'border-l-[#047857]';

  const verdictColor = !hasTelemetry
    ? 'text-inkMuted'
    : overallStatus === 'Bad Pose'
    ? 'text-[#B91C1C]'
    : overallStatus === 'Working Pose'
    ? 'text-[#B45309]'
    : 'text-[#047857]';

  const renderSensorRow = (s: { id: string; code: string; label: string }) => {
    const reading = lastSensorState.current[s.id] || { pitch: null, status: 'Waiting' };
    const palette = getStatusColor(reading.status);
    const pct = computeTiltPercent(s.id, reading.pitch);

    return (
      <div
        key={s.id}
        className="grid grid-cols-[1fr_68px_66px_68px] items-center gap-2 px-4 py-2.5 border-b border-[#F0F2F4] last:border-b-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-xs font-semibold text-inkMuted w-5 shrink-0">{s.code}</span>
          <span className="text-xs font-medium text-ink truncate">{s.label}</span>
        </div>

        <div className="h-1.5 w-full bg-[#ECEEF1] rounded-full overflow-hidden" aria-hidden="true">
          <div
            id={`bar-${s.id}`}
            style={{ width: `${pct}%` }}
            className={`h-full rounded-full transition-[width] duration-150 ${palette.bar}`}
          />
        </div>

        <span
          id={`val-${s.id}`}
          className={`font-mono tabular-nums text-xs font-semibold text-right ${
            reading.pitch !== null ? 'text-ink' : 'text-inkMuted'
          }`}
        >
          {reading.pitch !== null ? `${reading.pitch.toFixed(1)}°` : '--.-°'}
        </span>

        <div className="flex items-center justify-end gap-1.5">
          <span id={`status-dot-${s.id}`} className={`w-1.5 h-1.5 rounded-full shrink-0 ${palette.dot}`} aria-hidden="true" />
          <span id={`status-text-${s.id}`} className={`text-xs font-medium ${palette.text}`}>
            {palette.short}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col lg:flex-row lg:flex-1 lg:min-h-0 bg-surface">
      <section
        aria-label="3D Biomechanics Viewport"
        className="relative shrink-0 lg:shrink lg:flex-1 h-[380px] sm:h-[440px] lg:h-auto lg:min-h-0 bg-canvas border-b lg:border-b-0 lg:border-r border-hairline overflow-hidden"
      >
        <ThreeModel />

        <div
          className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 inline-flex bg-surface border border-[#D5D9DF] rounded-md overflow-hidden"
          role="group"
          aria-label="Camera presets"
        >
          {(
            [
              { key: 'side', label: 'Side' },
              { key: 'front', label: 'Front' },
              { key: 'perspective', label: '3D Iso' },
            ] as const
          ).map((preset, idx) => (
            <button
              key={preset.key}
              type="button"
              aria-pressed={activeCameraView === preset.key}
              onClick={() => handleCameraChange(preset.key)}
              className={`min-h-[44px] md:min-h-[32px] px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                idx > 0 ? 'border-l border-[#D5D9DF]' : ''
              } ${
                activeCameraView === preset.key
                  ? 'bg-ink text-white'
                  : 'bg-surface text-inkMuted hover:text-ink hover:bg-canvas'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-none absolute bottom-3 right-3.5 hidden sm:block">
          <span className="text-[11px] font-mono text-inkMuted">
            Drag to orbit · Scroll to zoom
          </span>
        </div>

        <div className="absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3 flex flex-wrap items-center gap-2">
          <div
            className="inline-flex bg-surface border border-[#D5D9DF] rounded-md overflow-hidden"
            role="group"
            aria-label="Viewport layers"
          >
            <button
              type="button"
              aria-pressed={showCharacter}
              onClick={handleToggleCharacter}
              className={`min-h-[44px] md:min-h-[32px] px-3 text-xs font-medium transition-colors ${
                showCharacter
                  ? 'bg-ink text-white'
                  : 'bg-surface text-inkMuted hover:text-ink hover:bg-canvas'
              }`}
            >
              Mesh
            </button>
            <button
              type="button"
              aria-pressed={showSensors}
              onClick={handleToggleSensors}
              className={`min-h-[44px] md:min-h-[32px] px-3 text-xs font-medium border-l border-[#D5D9DF] transition-colors ${
                showSensors
                  ? 'bg-ink text-white'
                  : 'bg-surface text-inkMuted hover:text-ink hover:bg-canvas'
              }`}
            >
              Sensors
            </button>
          </div>

          <button
            type="button"
            onClick={handleTare}
            title="Zero upright baseline (0°)"
            className="min-h-[44px] md:min-h-[32px] px-3 bg-surface hover:bg-canvas border border-[#D5D9DF] rounded-md text-xs font-medium text-ink inline-flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-inkMuted shrink-0" aria-hidden="true" />
            <span className={tareFeedback ? 'text-[#047857] font-semibold' : ''}>
              {tareFeedback ? 'Zero set (0°)' : 'Tare 0°'}
            </span>
          </button>
        </div>
      </section>

      <aside
        aria-label="Telemetry inspector and session controls"
        className="w-full lg:w-[390px] xl:w-[420px] bg-surface flex flex-col shrink-0 lg:overflow-y-auto"
      >
        <div className="px-4 py-3 border-b border-hairline flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="font-mono tabular-nums text-base font-semibold text-ink">
              {isSessionActive ? formatTimer(elapsedSeconds) : '00:00'}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-inkMuted">
              <span
                className={`w-2 h-2 rounded-full ${isSessionActive ? 'bg-[#B91C1C]' : 'bg-[#9CA3AF]'}`}
                aria-hidden="true"
              />
              <span className={isSessionActive ? 'text-[#B91C1C] font-semibold' : ''}>
                {isSessionActive ? 'Recording' : 'Standby'}
              </span>
            </span>
          </div>

          {!isSessionActive ? (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="min-h-[44px] md:min-h-[36px] px-4 bg-ink hover:bg-[#262A30] text-white rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
              <span>Start Session</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsStopModalOpen(true)}
              className="min-h-[44px] md:min-h-[36px] px-4 bg-[#B91C1C] hover:bg-[#991B1B] text-white rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Square className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
              <span>Stop Session</span>
            </button>
          )}
        </div>

        <div className={`px-4 py-3.5 border-b border-hairline border-l-4 ${verdictBorder}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-inkMuted">Overall Posture</span>
            <span
              className={`font-mono text-[11px] font-medium ${isMLMode ? 'text-[#1D4ED8]' : 'text-[#B45309]'}`}
              title={
                isMLMode
                  ? 'Random Forest classifier active'
                  : 'Manual angle threshold mode for dataset capture'
              }
            >
              {isMLMode ? 'Random Forest ML' : 'Manual Threshold'}
            </span>
          </div>
          <p className={`text-xl font-bold tracking-tight mt-1 ${verdictColor}`}>
            {hasTelemetry ? overallStatus : 'Waiting for Telemetry'}
          </p>
          {(!isSocketConnected || mqttStatus === 'OFFLINE') && (
            <p role="status" className="text-xs text-[#B45309] mt-1">
              {!isSocketConnected
                ? 'Backend WebSocket offline. Reconnecting automatically.'
                : 'MQTT broker offline. Sensor updates paused.'}
            </p>
          )}
        </div>

        <div className="border-b border-hairline">
          <div className="grid grid-cols-[1fr_68px_66px_68px] items-center gap-2 px-4 py-2 bg-canvas border-b border-hairline text-[11px] font-semibold text-inkMuted">
            <span>Spine Channels</span>
            <span>Tilt</span>
            <span className="text-right">Pitch</span>
            <span className="text-right">Status</span>
          </div>
          <div>
            {spineSensors.map(renderSensorRow)}
          </div>

          <div className="px-4 py-1.5 bg-canvas border-y border-hairline text-[11px] font-semibold text-inkMuted">
            Arm Channels
          </div>
          <div>
            {armSensors.map(renderSensorRow)}
          </div>
        </div>

        <div className="px-4 py-3 border-b border-hairline flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-xs font-semibold text-inkMuted w-5 shrink-0">WR</span>
            <div className="min-w-0">
              <span className="text-xs font-medium text-ink block leading-tight">Impact Wrench</span>
              <span className="text-[11px] text-inkMuted block leading-tight">50 Hz FFT tool telemetry</span>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold shrink-0">
            <span
              className={`w-2 h-2 rounded-full ${wrenchStatus ? 'bg-[#047857]' : 'bg-[#9CA3AF]'}`}
              aria-hidden="true"
            />
            <span className={wrenchStatus ? 'text-[#047857]' : 'text-inkMuted'}>
              {wrenchStatus ? 'ACTIVE (ON)' : 'OFF'}
            </span>
          </span>
        </div>

        <div className="px-4 py-3 flex-1 flex flex-col min-h-[140px]">
          <div className="flex items-center justify-between gap-2 mb-2 shrink-0">
            <span className="text-xs font-medium text-inkMuted">Live Spine Trace</span>
            <div className="flex items-center gap-2.5 text-[11px] font-mono">
              <span className="inline-flex items-center gap-1 text-ink">
                <span className="w-2.5 h-0.5 bg-ink inline-block" aria-hidden="true" />
                S1
              </span>
              <span className="inline-flex items-center gap-1 text-[#1D4ED8]">
                <span className="w-2.5 h-0.5 bg-[#1D4ED8] inline-block" aria-hidden="true" />
                S4
              </span>
              <span className="inline-flex items-center gap-1 text-[#B45309]">
                <span className="w-2.5 h-0.5 bg-[#B45309] inline-block" aria-hidden="true" />
                S5
              </span>
              <span className="inline-flex items-center gap-1 text-[#B91C1C]">
                <span className="w-2.5 h-0.5 bg-[#B91C1C] inline-block" aria-hidden="true" />
                S6
              </span>
            </div>
          </div>

          <div className="relative flex-1 min-h-[96px] w-full bg-canvas border border-hairline rounded overflow-hidden">
            <svg viewBox="0 0 320 80" preserveAspectRatio="none" className="w-full h-full block" aria-hidden="true">
              <line x1="0" y1="7" x2="320" y2="7" stroke="#E2E5E9" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="0" y1="40" x2="320" y2="40" stroke="#E2E5E9" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="0" y1="73" x2="320" y2="73" stroke="#E2E5E9" strokeWidth="1" strokeDasharray="3 3" />
              {traceData.s6.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#B91C1C"
                  strokeWidth="1.75"
                  points={buildPolylinePoints(traceData.s6, 320, 80)}
                />
              )}
              {traceData.s5.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#B45309"
                  strokeWidth="1.75"
                  points={buildPolylinePoints(traceData.s5, 320, 80)}
                />
              )}
              {traceData.s4.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#1D4ED8"
                  strokeWidth="1.75"
                  points={buildPolylinePoints(traceData.s4, 320, 80)}
                />
              )}
              {traceData.s1.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#111315"
                  strokeWidth="1.75"
                  points={buildPolylinePoints(traceData.s1, 320, 80)}
                />
              )}
            </svg>

            {traceData.s1.length < 2 &&
              traceData.s4.length < 2 &&
              traceData.s5.length < 2 &&
              traceData.s6.length < 2 && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-[11px] font-mono text-inkMuted bg-canvas/90 px-2 py-0.5">
                    Awaiting live pitch stream
                  </span>
                </div>
              )}

            <span className="pointer-events-none absolute top-1 left-1.5 text-[10px] font-mono text-inkMuted">0°</span>
            <span className="pointer-events-none absolute bottom-1 left-1.5 text-[10px] font-mono text-inkMuted">-90°</span>
          </div>
        </div>
      </aside>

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
