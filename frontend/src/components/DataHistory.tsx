import { useEffect, useState, useMemo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  ReferenceArea
} from 'recharts';
import { Download, RotateCw, AlertCircle } from 'lucide-react';
import { useSessions } from '../hooks/useSessions';

interface DataHistoryProps {
  onNavigateDashboard?: () => void;
}

interface SensorData {
  pitch: number;
  roll?: number;
  status?: string;
}

interface RawSessionData {
  id: number;
  recorded_at: string;
  wrench_status: string;
  curve_angle: string | number | null;
  sensors: Record<string, SensorData> | null;
}

interface ChartPoint {
  time: string;
  raw_time: string;
  s1_pitch: number | null; s1_status: string;
  s2_pitch: number | null; s2_status: string;
  s3_pitch: number | null; s3_status: string;
  s4_pitch: number | null; s4_status: string;
  s5_pitch: number | null; s5_status: string;
  s6_pitch: number | null; s6_status: string;
  status: string;
  raw_data: RawSessionData;
}

const toLocalDateKey = (isoDate: string) => {
  const d = new Date(isoDate);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const SERIES_CONFIG = [
  { key: 's1_pitch', label: 'S1 Neck', color: '#111315' },
  { key: 's2_pitch', label: 'S2 Right Arm', color: '#0E7490' },
  { key: 's3_pitch', label: 'S3 Left Arm', color: '#6D28D9' },
  { key: 's4_pitch', label: 'S4 Upper Back', color: '#1D4ED8' },
  { key: 's5_pitch', label: 'S5 Mid Back', color: '#B45309' },
  { key: 's6_pitch', label: 'S6 Pelvis', color: '#B91C1C' },
] as const;

export default function DataHistory({ onNavigateDashboard }: DataHistoryProps) {
  const { sessions, error: sessionsError, fetchSessions, fetchSessionData } = useSessions();
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [hiddenLines, setHiddenLines] = useState<Record<string, boolean>>({});

  const loadSessions = () => {
    setLoading(true);
    setDataError(null);
    fetchSessions().finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSessions();
  }, [fetchSessions]);

  const filteredSessions = useMemo(() => {
    if (!selectedDate) return sessions;
    return sessions.filter(s => toLocalDateKey(s.created_at) === selectedDate);
  }, [sessions, selectedDate]);

  useEffect(() => {
    if (filteredSessions.length > 0) {
      const currentExists = filteredSessions.find(s => s.session_name === selectedSession);
      if (!currentExists) {
        setSelectedSession(filteredSessions[0].session_name);
      }
    } else {
      setSelectedSession('');
      setChartData([]);
    }
  }, [filteredSessions, selectedSession]);

  useEffect(() => {
    if (!selectedSession) return;

    setLoading(true);
    setDataError(null);
    fetchSessionData(selectedSession)
      .then((data: RawSessionData[] | null) => {
        if (!data) {
          setDataError('Could not load telemetry rows for this session.');
          setLoading(false);
          return;
        }

        const formattedData: ChartPoint[] = data.map(row => {
          const timeObj = new Date(row.recorded_at);
          const timeStr = timeObj.toLocaleTimeString();

          let s1Pitch = null, s2Pitch = null, s3Pitch = null, s4Pitch = null, s5Pitch = null, s6Pitch = null;
          let s1Status = 'Neutral Pose', s2Status = 'Neutral Pose', s3Status = 'Neutral Pose', s4Status = 'Neutral Pose', s5Status = 'Neutral Pose', s6Status = 'Neutral Pose';

          if (row.sensors) {
            s1Pitch = row.sensors['UMJ/EV/S1']?.pitch ?? null;
            s1Status = row.sensors['UMJ/EV/S1']?.status ?? 'Neutral Pose';
            s2Pitch = row.sensors['UMJ/EV/S2']?.pitch ?? null;
            s2Status = row.sensors['UMJ/EV/S2']?.status ?? 'Neutral Pose';
            s3Pitch = row.sensors['UMJ/EV/S3']?.pitch ?? null;
            s3Status = row.sensors['UMJ/EV/S3']?.status ?? 'Neutral Pose';
            s4Pitch = row.sensors['UMJ/EV/S4']?.pitch ?? null;
            s4Status = row.sensors['UMJ/EV/S4']?.status ?? 'Neutral Pose';
            s5Pitch = row.sensors['UMJ/EV/S5']?.pitch ?? null;
            s5Status = row.sensors['UMJ/EV/S5']?.status ?? 'Neutral Pose';
            s6Pitch = row.sensors['UMJ/EV/S6']?.pitch ?? null;
            s6Status = row.sensors['UMJ/EV/S6']?.status ?? 'Neutral Pose';
          }

          return {
            time: timeStr,
            raw_time: timeObj.toISOString(),
            s1_pitch: s1Pitch, s1_status: s1Status,
            s2_pitch: s2Pitch, s2_status: s2Status,
            s3_pitch: s3Pitch, s3_status: s3Status,
            s4_pitch: s4Pitch, s4_status: s4Status,
            s5_pitch: s5Pitch, s5_status: s5Status,
            s6_pitch: s6Pitch, s6_status: s6Status,
            status: row.wrench_status,
            raw_data: row
          };
        });
        setChartData(formattedData);
        setLoading(false);
      })
      .catch(() => {
        setDataError('Could not load telemetry rows for this session.');
        setLoading(false);
      });
  }, [selectedSession, fetchSessionData]);

  const activeSessionMeta = useMemo(
    () => filteredSessions.find(s => s.session_name === selectedSession) || null,
    [filteredSessions, selectedSession]
  );

  const sessionSummary = useMemo(() => {
    if (chartData.length === 0) return null;
    let bad = 0;
    let working = 0;
    let neutral = 0;

    for (const pt of chartData) {
      const statuses = [pt.s1_status, pt.s2_status, pt.s3_status, pt.s4_status, pt.s5_status, pt.s6_status];
      if (statuses.includes('Bad Pose') || statuses.includes('Danger')) bad++;
      else if (statuses.includes('Working Pose') || statuses.includes('Warning')) working++;
      else neutral++;
    }

    const total = chartData.length;
    const firstMs = new Date(chartData[0].raw_time).getTime();
    const lastMs = new Date(chartData[total - 1].raw_time).getTime();
    const durationSec = Math.max(0, Math.round((lastMs - firstMs) / 1000));
    const mins = Math.floor(durationSec / 60);
    const secs = durationSec % 60;

    return {
      total,
      duration: `${mins}m ${String(secs).padStart(2, '0')}s`,
      neutralPct: Math.round((neutral / total) * 100),
      workingPct: Math.round((working / total) * 100),
      badPct: Math.round((bad / total) * 100),
    };
  }, [chartData]);

  const offlineRanges = useMemo(() => {
    const ranges: { start: string; end: string; durationStr: string }[] = [];
    let currentStart: string | null = null;
    let count = 0;

    for (let i = 0; i < chartData.length; i++) {
      const point = chartData[i];
      if (point.status === 'OFFLINE') {
        if (!currentStart) {
          currentStart = point.time;
          count = 1;
        } else {
          count++;
        }
      } else if (currentStart) {
        ranges.push({ start: currentStart, end: chartData[i - 1].time, durationStr: `${count}s` });
        currentStart = null;
        count = 0;
      }
    }

    if (currentStart && chartData.length > 0) {
      ranges.push({ start: currentStart, end: chartData[chartData.length - 1].time, durationStr: `${count}s` });
    }
    return ranges;
  }, [chartData]);

  const exportToCSV = () => {
    if (chartData.length === 0) return;

    const sensorCols = [
      { id: 'UMJ/EV/S1', label: 'A (Neck)' },
      { id: 'UMJ/EV/S2', label: 'B (Right Shoulder)' },
      { id: 'UMJ/EV/S3', label: 'C (Left Shoulder)' },
      { id: 'UMJ/EV/S4', label: 'D (Upper Back)' },
      { id: 'UMJ/EV/S5', label: 'E (Mid Back)' },
      { id: 'UMJ/EV/S6', label: 'F (Pelvis)' }
    ];

    let csvContent = 'Timestamp,Wrench Status,Curve Angle';
    sensorCols.forEach(col => {
      csvContent += `,${col.label} Pitch`;
    });
    csvContent += '\n';

    chartData.forEach(point => {
      const row = point.raw_data;
      const d = new Date(point.raw_time);
      const ts = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
      const status = point.status === 'ONLINE' ? 'ON' : 'OFF';
      let rowCsv = `${ts},${status},`;

      const sensors = row.sensors || {};
      sensorCols.forEach(col => {
        const sData = sensors[col.id];
        if (sData && sData.pitch !== undefined) {
          rowCsv += `,${sData.pitch}`;
        } else {
          rowCsv += `,`;
        }
      });

      csvContent += rowCsv + '\n';
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${selectedSession}_Data.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const CustomDot = (props: any) => {
    const { cx, cy, payload, dataKey } = props;
    if (cx === undefined || cy === undefined) return null;

    let status = 'Neutral Pose';
    if (dataKey === 's1_pitch') status = payload.s1_status;
    else if (dataKey === 's2_pitch') status = payload.s2_status;
    else if (dataKey === 's3_pitch') status = payload.s3_status;
    else if (dataKey === 's4_pitch') status = payload.s4_status;
    else if (dataKey === 's5_pitch') status = payload.s5_status;
    else if (dataKey === 's6_pitch') status = payload.s6_status;

    let fill = '#047857';
    if (status === 'Bad Pose' || status === 'Danger') fill = '#B91C1C';
    else if (status === 'Working Pose' || status === 'Warning') fill = '#B45309';

    return <circle cx={cx} cy={cy} r={3} strokeWidth={0} fill={fill} />;
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0].payload;
      return (
        <div className="bg-surface p-3 border border-[#D5D9DF] rounded-md text-xs">
          <p className="font-mono font-semibold text-ink mb-1.5">{label}</p>
          {dataPoint.status === 'OFFLINE' && (
            <p className="font-semibold text-[#B91C1C] mb-1.5 border-b border-hairline pb-1">WRENCH OFF</p>
          )}
          <div className="flex flex-col gap-1">
            <p style={{ color: '#111315' }}>S1 Neck: <span className="font-mono font-semibold">{dataPoint.s1_pitch ?? '-'}°</span> ({dataPoint.s1_status})</p>
            <p style={{ color: '#0E7490' }}>S2 Right Arm: <span className="font-mono font-semibold">{dataPoint.s2_pitch ?? '-'}°</span> ({dataPoint.s2_status})</p>
            <p style={{ color: '#6D28D9' }}>S3 Left Arm: <span className="font-mono font-semibold">{dataPoint.s3_pitch ?? '-'}°</span> ({dataPoint.s3_status})</p>
            <p style={{ color: '#1D4ED8' }}>S4 Upper Back: <span className="font-mono font-semibold">{dataPoint.s4_pitch ?? '-'}°</span> ({dataPoint.s4_status})</p>
            <p style={{ color: '#B45309' }}>S5 Mid Back: <span className="font-mono font-semibold">{dataPoint.s5_pitch ?? '-'}°</span> ({dataPoint.s5_status})</p>
            <p style={{ color: '#B91C1C' }}>S6 Pelvis: <span className="font-mono font-semibold">{dataPoint.s6_pitch ?? '-'}°</span> ({dataPoint.s6_status})</p>
          </div>
        </div>
      );
    }

    if (active && !payload?.length) {
      return (
        <div className="bg-surface p-3 border border-[#D5D9DF] rounded-md text-xs">
          <p className="font-mono font-semibold text-ink mb-1">{label}</p>
          <p className="font-semibold text-[#B91C1C]">WRENCH OFF</p>
        </div>
      );
    }
    return null;
  };

  const handleLegendClick = (e: any) => {
    if (!e?.dataKey) return;
    setHiddenLines(prev => ({
      ...prev,
      [e.dataKey]: !prev[e.dataKey]
    }));
  };

  const activeError = sessionsError || dataError;

  return (
    <div className="flex-1 flex flex-col bg-surface min-h-0">
      <div className="px-4 md:px-6 py-3 bg-canvas border-b border-hairline flex flex-col lg:flex-row lg:items-end justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-base font-bold text-ink tracking-tight">
            {activeSessionMeta
              ? `${activeSessionMeta.session_name} · Pitch Timeline`
              : 'Session Pitch Timeline'}
          </h2>
          <p className="text-inkMuted text-xs mt-0.5">
            {activeSessionMeta
              ? `Subject: ${activeSessionMeta.worker_name} · Click a sensor label in the legend to isolate channels.`
              : 'Select a recorded session to inspect multi-sensor pitch curves and export CSV.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
          <div className="flex flex-col gap-1">
            <label htmlFor="history-date-filter" className="text-[11px] font-semibold text-inkMuted">
              Date
            </label>
            <input
              id="history-date-filter"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="min-h-[44px] md:min-h-[36px] px-2.5 bg-surface border border-[#D5D9DF] rounded-md text-xs font-mono text-ink focus:border-ink"
            />
          </div>

          <div className="flex flex-col gap-1 sm:min-w-[230px]">
            <label htmlFor="history-session-select" className="text-[11px] font-semibold text-inkMuted">
              Session
            </label>
            <select
              id="history-session-select"
              value={selectedSession}
              onChange={(e) => setSelectedSession(e.target.value)}
              className="w-full min-h-[44px] md:min-h-[36px] px-2.5 bg-surface border border-[#D5D9DF] rounded-md text-xs font-medium text-ink focus:border-ink disabled:bg-canvas disabled:text-inkMuted"
              disabled={filteredSessions.length === 0}
            >
              {filteredSessions.map(s => (
                <option key={s.session_name} value={s.session_name}>
                  {s.session_name} ({s.worker_name})
                </option>
              ))}
              {filteredSessions.length === 0 && <option value="">No sessions available</option>}
            </select>
          </div>

          <button
            type="button"
            onClick={exportToCSV}
            disabled={chartData.length === 0}
            className="min-h-[44px] md:min-h-[36px] px-4 bg-ink hover:bg-[#262A30] disabled:bg-[#E2E5E9] disabled:text-inkMuted text-white rounded-md font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {sessionSummary && !loading && !activeError && (
        <div className="grid grid-cols-2 sm:grid-cols-5 border-b border-hairline bg-surface shrink-0 divide-y sm:divide-y-0 sm:divide-x divide-hairline">
          <div className="px-4 py-2.5">
            <span className="text-[11px] text-inkMuted block">Samples</span>
            <span className="text-sm font-mono tabular-nums font-semibold text-ink">{sessionSummary.total}</span>
          </div>
          <div className="px-4 py-2.5">
            <span className="text-[11px] text-inkMuted block">Duration</span>
            <span className="text-sm font-mono tabular-nums font-semibold text-ink">{sessionSummary.duration}</span>
          </div>
          <div className="px-4 py-2.5">
            <span className="text-[11px] text-inkMuted block">Neutral Pose</span>
            <span className="text-sm font-mono tabular-nums font-semibold text-[#047857]">{sessionSummary.neutralPct}%</span>
          </div>
          <div className="px-4 py-2.5">
            <span className="text-[11px] text-inkMuted block">Working Pose</span>
            <span className="text-sm font-mono tabular-nums font-semibold text-[#B45309]">{sessionSummary.workingPct}%</span>
          </div>
          <div className="px-4 py-2.5 col-span-2 sm:col-span-1">
            <span className="text-[11px] text-inkMuted block">Bad Pose</span>
            <span className="text-sm font-mono tabular-nums font-semibold text-[#B91C1C]">{sessionSummary.badPct}%</span>
          </div>
        </div>
      )}

      <div className="flex-1 min-h-[340px] w-full relative bg-surface p-3 md:p-5">
        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 z-10 flex items-center justify-center bg-surface/85"
          >
            <div className="text-ink font-medium text-xs flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-ink border-t-transparent rounded-full animate-spin" aria-hidden="true" />
              <span>Loading session telemetry...</span>
            </div>
          </div>
        )}

        {!loading && activeError && (
          <div role="alert" className="absolute inset-0 z-10 flex items-center justify-center p-4">
            <div className="border border-hairline bg-canvas px-6 py-5 rounded-lg max-w-md text-center flex flex-col items-center gap-3">
              <AlertCircle className="w-5 h-5 text-[#B91C1C]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-ink">Unable to load session history</p>
                <p className="text-xs text-inkMuted mt-1">{activeError}</p>
              </div>
              <button
                type="button"
                onClick={loadSessions}
                className="min-h-[44px] md:min-h-[36px] px-4 bg-ink hover:bg-[#262A30] text-white rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        )}

        {!loading && !activeError && chartData.length === 0 && (
          <div className="absolute inset-0 z-10 flex items-center justify-center p-4">
            <div className="border border-hairline bg-canvas px-6 py-5 rounded-lg max-w-md text-center flex flex-col items-center gap-3">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {selectedDate && sessions.length > 0
                    ? `No sessions recorded on ${selectedDate}`
                    : sessions.length === 0
                    ? 'No sessions recorded yet'
                    : 'No telemetry samples stored in this session'}
                </p>
                <p className="text-xs text-inkMuted mt-1">
                  {selectedDate && sessions.length > 0
                    ? 'Clear the date filter to view recordings from other dates.'
                    : sessions.length === 0
                    ? 'Start a recording session from Live Monitor to capture 1 Hz posture data.'
                    : 'This recording stopped before any sensor frames were saved.'}
                </p>
              </div>

              {selectedDate && sessions.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSelectedDate('')}
                  className="min-h-[44px] md:min-h-[36px] px-4 bg-ink hover:bg-[#262A30] text-white rounded-md text-xs font-semibold transition-colors"
                >
                  Clear Date Filter
                </button>
              ) : sessions.length === 0 && onNavigateDashboard ? (
                <button
                  type="button"
                  onClick={onNavigateDashboard}
                  className="min-h-[44px] md:min-h-[36px] px-4 bg-ink hover:bg-[#262A30] text-white rounded-md text-xs font-semibold transition-colors"
                >
                  Open Live Monitor
                </button>
              ) : null}
            </div>
          </div>
        )}

        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 12, right: 20, left: 0, bottom: 12 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E5E9" />
            <XAxis
              dataKey="time"
              tickMargin={8}
              interval="preserveStartEnd"
              tick={{ fontSize: 11, fill: '#525866' }}
              axisLine={{ stroke: '#D5D9DF' }}
              tickLine={{ stroke: '#D5D9DF' }}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#525866' }}
              domain={['auto', 'auto']}
              axisLine={false}
              tickLine={false}
              unit="°"
            />
            <Tooltip content={<CustomTooltip />} />

            {offlineRanges.map((range, i) => (
              <ReferenceArea
                key={i}
                x1={range.start}
                x2={range.end}
                fill="#B91C1C"
                fillOpacity={0.05}
              />
            ))}

            <Legend
              verticalAlign="top"
              height={34}
              wrapperStyle={{ fontSize: '12px', fontWeight: 500, cursor: 'pointer' }}
              onClick={handleLegendClick}
              formatter={(value, entry: any) => {
                const isActive = !hiddenLines[entry.dataKey];
                return (
                  <span style={{ color: isActive ? '#111315' : '#525866', textDecoration: isActive ? 'none' : 'line-through' }}>
                    {value}
                  </span>
                );
              }}
            />

            {SERIES_CONFIG.map(series => (
              <Line
                key={series.key}
                type="monotone"
                name={series.label}
                dataKey={series.key}
                hide={hiddenLines[series.key]}
                stroke={series.color}
                strokeWidth={1.75}
                dot={<CustomDot dataKey={series.key} />}
                activeDot={<CustomDot dataKey={series.key} />}
                connectNulls={true}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
