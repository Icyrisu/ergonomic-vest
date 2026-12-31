import { useEffect, useState, useMemo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceArea,
  Brush
} from 'recharts';
import { Download, RotateCw, AlertCircle, Search, ChevronDown } from 'lucide-react';
import { useSessions } from '../hooks/useSessions';
import { BOARD_POSITIONS, getShortBoardPosition } from '../constants/boardPositions';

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
  sensors: Record<string, SensorData> | null;
}

interface ChartPoint {
  time: string;
  time_ms: string;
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

const formatDateShort = (isoDate: string) => {
  const d = new Date(isoDate);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleString('en-US', { month: 'short' });
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${mon} ${hh}:${min}`;
};

const formatTimeMs = (d: Date) => {
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${min}:${ss}.${ms}`;
};

const formatTimestampCsv = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day} ${formatTimeMs(d)}`;
};

const escapeCsvField = (value: string | number | null | undefined) => {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const SERIES_CONFIG = [
  { key: 's1_pitch', code: 'S1', label: 'Neck', group: 'spine', color: '#111315' },
  { key: 's4_pitch', code: 'S4', label: 'Upper Back', group: 'spine', color: '#1D4ED8' },
  { key: 's5_pitch', code: 'S5', label: 'Mid Back', group: 'spine', color: '#B45309' },
  { key: 's6_pitch', code: 'S6', label: 'Pelvis', group: 'spine', color: '#B91C1C' },
  { key: 's2_pitch', code: 'S2', label: 'Right Arm', group: 'arms', color: '#0E7490' },
  { key: 's3_pitch', code: 'S3', label: 'Left Arm', group: 'arms', color: '#6D28D9' },
] as const;

type SeriesKey = typeof SERIES_CONFIG[number]['key'];
type ChannelGroup = 'all' | 'spine' | 'arms';

const MAX_DISPLAY_POINTS = 600;

export default function DataHistory({ onNavigateDashboard }: DataHistoryProps) {
  const { sessions, error: sessionsError, fetchSessions, fetchSessionData } = useSessions();
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedPosition, setSelectedPosition] = useState<string>('');
  const [channelGroup, setChannelGroup] = useState<ChannelGroup>('all');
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
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter(s => {
      if (selectedDate && toLocalDateKey(s.created_at) !== selectedDate) return false;
      if (selectedPosition && (s.activity_position || '') !== selectedPosition) return false;
      if (q) {
        const nameMatch = String(s.session_name || '').toLowerCase().includes(q);
        const workerMatch = String(s.worker_name || '').toLowerCase().includes(q);
        const posMatch = String(s.activity_position || '').toLowerCase().includes(q);
        if (!nameMatch && !workerMatch && !posMatch) return false;
      }
      return true;
    });
  }, [sessions, selectedDate, selectedPosition, searchQuery]);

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
          const timeShort = timeObj.toLocaleTimeString();
          const timeMs = formatTimeMs(timeObj);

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
            time: timeShort,
            time_ms: timeMs,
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

  const displayChartData = useMemo(() => {
    if (chartData.length <= MAX_DISPLAY_POINTS) return chartData;
    const step = Math.ceil(chartData.length / MAX_DISPLAY_POINTS);
    const sampled: ChartPoint[] = [];
    for (let i = 0; i < chartData.length; i += step) {
      sampled.push(chartData[i]);
    }
    if (sampled[sampled.length - 1] !== chartData[chartData.length - 1]) {
      sampled.push(chartData[chartData.length - 1]);
    }
    return sampled;
  }, [chartData]);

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
    const durationSec = Math.max(0, (lastMs - firstMs) / 1000);
    const mins = Math.floor(durationSec / 60);
    const secs = Math.round(durationSec % 60);
    const rateHz = durationSec > 0.2 ? (total / durationSec).toFixed(1) : '-';

    return {
      total,
      rateHz,
      duration: `${mins}m ${String(secs).padStart(2, '0')}s`,
      neutralPct: Math.round((neutral / total) * 100),
      workingPct: Math.round((working / total) * 100),
      badPct: Math.round((bad / total) * 100),
    };
  }, [chartData]);

  const sensorStats = useMemo(() => {
    if (chartData.length === 0) return [];
    return SERIES_CONFIG.map(series => {
      let min = Infinity;
      let max = -Infinity;
      let sum = 0;
      let count = 0;
      for (const pt of chartData) {
        const val = pt[series.key];
        if (typeof val === 'number' && !isNaN(val)) {
          if (val < min) min = val;
          if (val > max) max = val;
          sum += val;
          count++;
        }
      }
      return {
        ...series,
        hasData: count > 0,
        min: count > 0 ? min.toFixed(1) : '-',
        avg: count > 0 ? (sum / count).toFixed(1) : '-',
        max: count > 0 ? max.toFixed(1) : '-',
        range: count > 0 ? (max - min).toFixed(1) : '-',
      };
    });
  }, [chartData]);

  const offlineRanges = useMemo(() => {
    const ranges: { start: string; end: string }[] = [];
    let currentStart: string | null = null;

    for (let i = 0; i < displayChartData.length; i++) {
      const point = displayChartData[i];
      if (point.status === 'OFFLINE') {
        if (!currentStart) {
          currentStart = point.time_ms;
        }
      } else if (currentStart) {
        ranges.push({ start: currentStart, end: displayChartData[i - 1].time_ms });
        currentStart = null;
      }
    }

    if (currentStart && displayChartData.length > 0) {
      ranges.push({ start: currentStart, end: displayChartData[displayChartData.length - 1].time_ms });
    }
    return ranges;
  }, [displayChartData]);

  const handleChannelGroupChange = (group: ChannelGroup) => {
    setChannelGroup(group);
    if (group === 'all') {
      setHiddenLines({});
    } else {
      const next: Record<string, boolean> = {};
      SERIES_CONFIG.forEach(s => {
        next[s.key] = s.group !== group;
      });
      setHiddenLines(next);
    }
  };

  const toggleSingleChannel = (key: SeriesKey) => {
    setHiddenLines(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const exportToCSV = () => {
    if (chartData.length === 0 || !selectedSession) return;

    const workerName = activeSessionMeta?.worker_name || '';
    const activityPosition = activeSessionMeta?.activity_position || '';

    const sensorIds = [
      'UMJ/EV/S1',
      'UMJ/EV/S2',
      'UMJ/EV/S3',
      'UMJ/EV/S4',
      'UMJ/EV/S5',
      'UMJ/EV/S6'
    ];

    let csvContent =
      'Timestamp,Session Name,Worker Name,Activity Position,Wrench Status,S1 (Neck) Pitch,S2 (Right Arm) Pitch,S3 (Left Arm) Pitch,S4 (Upper Back) Pitch,S5 (Mid Back) Pitch,S6 (Pelvis) Pitch\n';

    chartData.forEach(point => {
      const row = point.raw_data;
      const ts = formatTimestampCsv(new Date(point.raw_time));
      const status = point.status === 'ONLINE' ? 'ON' : 'OFF';
      const sensors = row.sensors || {};

      const values = [
        ts,
        selectedSession,
        workerName,
        activityPosition,
        status,
        ...sensorIds.map(id => (sensors[id]?.pitch !== undefined ? sensors[id].pitch : ''))
      ].map(escapeCsvField);

      csvContent += `${values.join(',')}\n`;
    });

    const safeFileName = selectedSession.replace(/[^a-zA-Z0-9._-]/g, '_');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${safeFileName}.csv`);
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

    return <circle cx={cx} cy={cy} r={2.5} strokeWidth={0} fill={fill} />;
  };

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const dataPoint: ChartPoint = payload[0].payload;
      return (
        <div className="bg-surface p-3 border border-[#D5D9DF] rounded-md text-xs shadow-sm">
          <div className="flex items-center justify-between gap-4 mb-1.5 pb-1 border-b border-hairline">
            <span className="font-mono font-semibold text-ink">{dataPoint.time_ms}</span>
            <span className={`font-mono font-semibold ${dataPoint.status === 'ONLINE' ? 'text-[#047857]' : 'text-inkMuted'}`}>
              WR {dataPoint.status === 'ONLINE' ? 'ON' : 'OFF'}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            {SERIES_CONFIG.filter(s => !hiddenLines[s.key]).map(s => {
              const pitchVal = dataPoint[s.key];
              const statusKey = s.key.replace('_pitch', '_status') as keyof ChartPoint;
              const statusVal = String(dataPoint[statusKey] || '');
              return (
                <div key={s.key} className="flex items-center justify-between gap-4">
                  <span style={{ color: s.color }} className="font-medium">
                    {s.code} {s.label}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-ink">
                    {pitchVal !== null ? `${pitchVal}°` : '-'} <span className="font-sans font-normal text-inkMuted">({statusVal})</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    return null;
  };

  const activeError = sessionsError || dataError;
  const hasFilters = Boolean(searchQuery || selectedDate || selectedPosition);
  const showDots = displayChartData.length <= 240;

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedDate('');
    setSelectedPosition('');
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row bg-surface min-h-0">
      <aside
        aria-label="Recorded sessions browser"
        className="w-full lg:w-[300px] xl:w-[320px] border-b lg:border-b-0 lg:border-r border-hairline bg-surface flex flex-col shrink-0 lg:min-h-0"
      >
        <div className="px-3.5 py-3 bg-canvas border-b border-hairline space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-ink tracking-tight">
              Recorded Sessions ({filteredSessions.length})
            </h2>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[11px] font-semibold text-[#1D4ED8] hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-inkMuted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="history-search"
              type="text"
              aria-label="Search session name or worker"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search session or worker..."
              className="w-full min-h-[40px] md:min-h-[34px] pl-8 pr-2.5 bg-surface border border-[#D5D9DF] rounded-md text-xs text-ink placeholder:text-inkMuted focus:border-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="history-date-filter" className="sr-only">
                Filter by date
              </label>
              <input
                id="history-date-filter"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full min-h-[40px] md:min-h-[34px] px-2 bg-surface border border-[#D5D9DF] rounded-md text-[11px] font-mono text-ink focus:border-ink"
              />
            </div>

            <div className="relative">
              <label htmlFor="history-position-filter" className="sr-only">
                Filter by board position
              </label>
              <select
                id="history-position-filter"
                value={selectedPosition}
                onChange={(e) => setSelectedPosition(e.target.value)}
                className="w-full min-h-[40px] md:min-h-[34px] pl-2.5 pr-8 bg-surface border border-[#D5D9DF] rounded-md text-[11px] text-ink appearance-none focus:border-ink"
              >
                <option value="">All positions</option>
                {BOARD_POSITIONS.map(pos => (
                  <option key={pos.value} value={pos.value}>
                    {pos.shortLabel}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-inkMuted pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <div className="max-h-[200px] lg:max-h-none lg:flex-1 overflow-y-auto divide-y divide-[#F0F2F4]">
          {filteredSessions.length === 0 ? (
            <div className="px-4 py-6 text-center">
              <p className="text-xs font-medium text-ink">
                {sessions.length === 0 ? 'No sessions saved yet' : 'No matching sessions'}
              </p>
              <p className="text-[11px] text-inkMuted mt-1">
                {sessions.length === 0
                  ? 'Start a recording from Live Monitor.'
                  : 'Adjust date, position, or search query.'}
              </p>
            </div>
          ) : (
            filteredSessions.map(s => {
              const isSelected = s.session_name === selectedSession;
              return (
                <button
                  key={s.session_name}
                  type="button"
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => setSelectedSession(s.session_name)}
                  className={`w-full text-left px-3.5 py-2.5 min-h-[56px] transition-colors border-l-[3px] ${
                    isSelected
                      ? 'border-l-ink bg-canvas'
                      : 'border-l-transparent bg-surface hover:bg-canvas/60'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-ink truncate">
                      {s.session_name}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-inkMuted shrink-0">
                      {formatDateShort(s.created_at)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-xs text-inkMuted truncate">
                      {s.worker_name}
                    </span>
                    <span className="text-[11px] font-mono text-inkMuted truncate max-w-[130px]">
                      {getShortBoardPosition(s.activity_position)}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      <section
        aria-label="Session telemetry inspector"
        className="flex-1 min-w-0 flex flex-col bg-surface lg:min-h-0 lg:overflow-y-auto"
      >
        <div className="px-4 md:px-5 py-3 border-b border-hairline flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-ink tracking-tight truncate">
              {activeSessionMeta ? activeSessionMeta.session_name : 'Session Pitch Timeline'}
            </h2>
            <p className="text-xs text-inkMuted mt-0.5 truncate">
              {activeSessionMeta
                ? `${activeSessionMeta.worker_name} · ${activeSessionMeta.activity_position || 'Unspecified board position'}`
                : 'Select a recorded session from the list to inspect 10 Hz posture traces.'}
            </p>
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

        {sessionSummary && !loading && !activeError && (
          <div className="grid grid-cols-3 sm:grid-cols-6 border-b border-hairline bg-surface shrink-0 divide-x divide-hairline">
            <div className="px-3.5 py-2 border-b sm:border-b-0 border-hairline">
              <span className="text-[11px] text-inkMuted block">Samples</span>
              <span className="text-sm font-mono tabular-nums font-semibold text-ink">{sessionSummary.total}</span>
            </div>
            <div className="px-3.5 py-2 border-b sm:border-b-0 border-hairline">
              <span className="text-[11px] text-inkMuted block">Rate</span>
              <span className="text-sm font-mono tabular-nums font-semibold text-ink">{sessionSummary.rateHz} Hz</span>
            </div>
            <div className="px-3.5 py-2 border-b sm:border-b-0 border-hairline">
              <span className="text-[11px] text-inkMuted block">Duration</span>
              <span className="text-sm font-mono tabular-nums font-semibold text-ink">{sessionSummary.duration}</span>
            </div>
            <div className="px-3.5 py-2">
              <span className="text-[11px] text-inkMuted block">Neutral</span>
              <span className="text-sm font-mono tabular-nums font-semibold text-[#047857]">{sessionSummary.neutralPct}%</span>
            </div>
            <div className="px-3.5 py-2">
              <span className="text-[11px] text-inkMuted block">Working</span>
              <span className="text-sm font-mono tabular-nums font-semibold text-[#B45309]">{sessionSummary.workingPct}%</span>
            </div>
            <div className="px-3.5 py-2">
              <span className="text-[11px] text-inkMuted block">Bad</span>
              <span className="text-sm font-mono tabular-nums font-semibold text-[#B91C1C]">{sessionSummary.badPct}%</span>
            </div>
          </div>
        )}

        <div className="px-4 md:px-5 py-2 bg-canvas border-b border-hairline flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div
            className="inline-flex bg-surface border border-[#D5D9DF] rounded-md overflow-hidden"
            role="group"
            aria-label="Channel groups"
          >
            {(
              [
                { id: 'all', label: 'All (6)' },
                { id: 'spine', label: 'Spine' },
                { id: 'arms', label: 'Arms' },
              ] as const
            ).map((grp, idx) => (
              <button
                key={grp.id}
                type="button"
                aria-pressed={channelGroup === grp.id}
                onClick={() => handleChannelGroupChange(grp.id)}
                className={`min-h-[36px] md:min-h-[30px] px-2.5 text-xs font-medium transition-colors ${
                  idx > 0 ? 'border-l border-[#D5D9DF]' : ''
                } ${
                  channelGroup === grp.id
                    ? 'bg-ink text-white'
                    : 'bg-surface text-inkMuted hover:text-ink'
                }`}
              >
                {grp.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Toggle sensor traces">
            {SERIES_CONFIG.map(series => {
              const isVisible = !hiddenLines[series.key];
              return (
                <button
                  key={series.key}
                  type="button"
                  aria-pressed={isVisible}
                  onClick={() => toggleSingleChannel(series.key)}
                  className={`min-h-[36px] md:min-h-[28px] px-2 rounded text-[11px] font-mono inline-flex items-center gap-1.5 border transition-colors ${
                    isVisible
                      ? 'bg-surface border-[#D5D9DF] text-ink font-medium'
                      : 'bg-canvas border-transparent text-inkMuted line-through opacity-70'
                  }`}
                >
                  <span
                    className="w-2.5 h-0.5 inline-block shrink-0"
                    style={{ backgroundColor: series.color }}
                    aria-hidden="true"
                  />
                  <span>{series.code}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 min-h-[290px] w-full relative bg-surface px-2 md:px-4 py-3">
          {loading && (
            <div
              role="status"
              aria-live="polite"
              className="absolute inset-0 z-10 flex items-center justify-center bg-surface/85"
            >
              <div className="text-ink font-medium text-xs flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-ink border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                <span>Loading recorded session telemetry...</span>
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
                    {hasFilters && sessions.length > 0
                      ? 'No sessions match the current filters'
                      : sessions.length === 0
                      ? 'No sessions recorded yet'
                      : 'No telemetry samples stored in this session'}
                  </p>
                  <p className="text-xs text-inkMuted mt-1">
                    {hasFilters && sessions.length > 0
                      ? 'Clear your search, date, or board position filter to inspect saved sessions.'
                      : sessions.length === 0
                      ? 'Start a recording session from Live Monitor to capture 10 Hz posture data.'
                      : 'This recording stopped before any sensor frames were saved.'}
                  </p>
                </div>

                {hasFilters && sessions.length > 0 ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="min-h-[44px] md:min-h-[36px] px-4 bg-ink hover:bg-[#262A30] text-white rounded-md text-xs font-semibold transition-colors"
                  >
                    Clear Filters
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
            <LineChart data={displayChartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E5E9" />
              <XAxis
                dataKey="time_ms"
                tickMargin={8}
                interval="preserveStartEnd"
                tick={{ fontSize: 10, fill: '#525866' }}
                tickFormatter={(val: string) => (val ? val.slice(0, 8) : '')}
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

              {SERIES_CONFIG.map(series => (
                <Line
                  key={series.key}
                  type="monotone"
                  name={`${series.code} ${series.label}`}
                  dataKey={series.key}
                  hide={hiddenLines[series.key]}
                  stroke={series.color}
                  strokeWidth={1.75}
                  dot={showDots ? <CustomDot dataKey={series.key} /> : false}
                  activeDot={<CustomDot dataKey={series.key} />}
                  isAnimationActive={false}
                  connectNulls={true}
                />
              ))}

              {displayChartData.length > 40 && (
                <Brush
                  dataKey="time"
                  height={24}
                  stroke="#525866"
                  fill="#F6F7F8"
                  travellerWidth={8}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {sensorStats.length > 0 && !loading && !activeError && (
          <div className="border-t border-hairline bg-surface shrink-0 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-canvas border-b border-hairline text-[11px] font-semibold text-inkMuted">
                  <th className="py-1.5 px-4 font-semibold">Sensor Channel</th>
                  <th className="py-1.5 px-3 text-right font-semibold">Min Pitch</th>
                  <th className="py-1.5 px-3 text-right font-semibold">Avg Pitch</th>
                  <th className="py-1.5 px-3 text-right font-semibold">Max Pitch</th>
                  <th className="py-1.5 px-4 text-right font-semibold">Range (&Delta;)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F4]">
                {sensorStats.map(st => (
                  <tr key={st.key} className="hover:bg-canvas/50">
                    <td className="py-1.5 px-4">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-0.5 inline-block shrink-0"
                          style={{ backgroundColor: st.color }}
                          aria-hidden="true"
                        />
                        <span className="font-mono font-semibold text-inkMuted w-5 shrink-0">{st.code}</span>
                        <span className="font-medium text-ink">{st.label}</span>
                      </div>
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums text-inkMuted">
                      {st.hasData ? `${st.min}°` : '-'}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums font-semibold text-ink">
                      {st.hasData ? `${st.avg}°` : '-'}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums text-inkMuted">
                      {st.hasData ? `${st.max}°` : '-'}
                    </td>
                    <td className="py-1.5 px-4 text-right font-mono tabular-nums text-inkMuted">
                      {st.hasData ? `${st.range}°` : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
