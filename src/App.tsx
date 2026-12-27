/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useRef, useState } from 'react';
import { Box, Check, Download, GitBranch, Scale } from 'lucide-react';
import SubsoilVisualizer from './components/SubsoilVisualizer';
import TensorProcessor from './components/TensorProcessor';
import SensorMetricsPanel, { SensorData } from './components/SensorMetricsPanel';
import PGAMonitorPanel, { PGADataPoint } from './components/PGAMonitorPanel';
import SecurityStatusBadge from './components/SecurityStatusBadge';
import FaultVeinExplorer from './components/FaultVeinExplorer';
import MiningOraclePanel from './components/MiningOraclePanel';
import {
  PGAAlertEvent,
  PGAAlertThresholds,
  SeismicAlertBellButton,
  SeismicAlertToasts,
} from './components/SeismicAlertSystem';
import { GeologicModality } from './types';

type ViewMode = 'faults' | 'subsoil' | 'oracles';

const FREQUENCY_PRESETS = [
  { min: 0.1, max: 10, label: '0.1–10 Hz' },
  { min: 10, max: 50, label: '10–50 Hz' },
  { min: 50, max: 200, label: '50–200 Hz' },
  { min: 0.1, max: 200, label: '0.1Hz–200MHz' },
];

const ALL_MODALITIES: GeologicModality[] = [
  'Sísmica',
  'Gravimétrica',
  'Electromagnética',
  'Satelital',
];

function escapeCsvCell(value: string | number | undefined): string {
  const str = value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export default function App() {
  const [selectedBiomarker, setSelectedBiomarker] = useState<'pepilline' | 'terra_preta'>('pepilline');
  const [viewMode, setViewMode] = useState<ViewMode>('faults');
  const [freqIndex, setFreqIndex] = useState<number>(3);
  const [activeModalities, setActiveModalities] = useState<GeologicModality[]>([
    'Sísmica',
    'Electromagnética',
  ]);
  const [exported, setExported] = useState<boolean>(false);
  const [pgaThresholds, setPgaThresholds] = useState<PGAAlertThresholds>({
    warning: 0.195,
    critical: 0.205,
  });
  const [alertHistory, setAlertHistory] = useState<PGAAlertEvent[]>([]);
  const [activeToasts, setActiveToasts] = useState<PGAAlertEvent[]>([]);
  const [alertsMuted, setAlertsMuted] = useState<boolean>(false);

  const sensorDataRef = useRef<SensorData[]>([]);
  const pgaDataRef = useRef<PGADataPoint[]>([]);
  const alertsMutedRef = useRef<boolean>(false);
  alertsMutedRef.current = alertsMuted;

  const handleSensorDataUpdate = useCallback((records: SensorData[]) => {
    sensorDataRef.current = records;
  }, []);

  const handlePgaDataUpdate = useCallback((records: PGADataPoint[]) => {
    pgaDataRef.current = records;
  }, []);

  const handleAlertEvent = useCallback((event: PGAAlertEvent) => {
    setAlertHistory((prev) => [event, ...prev].slice(0, 20));
    if (!alertsMutedRef.current) {
      setActiveToasts((prev) => [event, ...prev].slice(0, 3));
      window.setTimeout(() => {
        setActiveToasts((prev) => prev.filter((t) => t.id !== event.id));
      }, 6500);
    }
  }, []);

  const handleDismissToast = useCallback((id: string) => {
    setActiveToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleAcknowledgeAll = useCallback(() => {
    setAlertHistory((prev) => prev.map((a) => ({ ...a, acknowledged: true })));
  }, []);

  const handleClearAlerts = useCallback(() => {
    setAlertHistory([]);
    setActiveToasts([]);
  }, []);

  const toggleModality = (mod: GeologicModality) => {
    setActiveModalities((prev) =>
      prev.includes(mod) ? (prev.length > 1 ? prev.filter((m) => m !== mod) : prev) : [...prev, mod]
    );
  };

  const handleExportCsv = () => {
    const sensorRecords = sensorDataRef.current;
    const pgaRecords = pgaDataRef.current;
    const sensorByTime = new Map<string, SensorData>();
    const pgaByTime = new Map<string, PGADataPoint>();
    const orderedTimes: string[] = [];

    for (const s of sensorRecords) {
      if (!sensorByTime.has(s.time) && !pgaByTime.has(s.time)) {
        orderedTimes.push(s.time);
      }
      sensorByTime.set(s.time, s);
    }
    for (const p of pgaRecords) {
      if (!sensorByTime.has(p.time) && !pgaByTime.has(p.time)) {
        orderedTimes.push(p.time);
      }
      pgaByTime.set(p.time, p);
    }

    const headers = [
      'Timestamp',
      'Biomarcador',
      'Temperatura_C',
      'Presion_hPa',
      'Densidad_Magnetica_nT',
      'PGA_Cordillera_Oriental_g',
      'Freq_Cordillera_Hz',
      'PGA_Pacifico_Cauca_g',
      'Freq_Pacifico_Cauca_Hz',
      'Umbral_Preventivo_g',
      'Umbral_Critico_g',
      'Estado_Alerta_PGA',
    ];

    const rows = orderedTimes.map((time) => {
      const s = sensorByTime.get(time);
      const p = pgaByTime.get(time);
      const maxPga = p ? Math.max(p.cordilleraOriental, p.pacificoCauca) : null;
      const alertState =
        maxPga === null
          ? ''
          : maxPga >= pgaThresholds.critical
            ? 'CRITICO'
            : maxPga >= pgaThresholds.warning
              ? 'PREVENTIVO'
              : 'NORMAL';
      return [
        time,
        selectedBiomarker,
        s?.temperature ?? '',
        s?.pressure ?? '',
        s?.magneticDensity ?? '',
        p ? p.cordilleraOriental.toFixed(4) : '',
        p ? p.freqCordillera.toFixed(2) : '',
        p ? p.pacificoCauca.toFixed(4) : '',
        p ? p.freqPacifico.toFixed(2) : '',
        pgaThresholds.warning.toFixed(3),
        pgaThresholds.critical.toFixed(3),
        alertState,
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csvContent = `\uFEFF${headers.join(',')}\n${rows.join('\n')}\n`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const link = document.createElement('a');
    link.href = url;
    link.download = `geovision_telemetry_${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExported(true);
    window.setTimeout(() => setExported(false), 2000);
  };

  return (
    <div className="h-screen w-full bg-[#0A0A0A] text-slate-300 flex overflow-hidden font-sans">
      {/* Sidebar: Frequency Filter and controls */}
      <aside className="hidden md:flex w-64 xl:w-72 bg-[#111111] border-r border-slate-800 p-5 flex-col gap-5 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-cyan-950 flex items-center justify-center border border-cyan-800">
            <span className="text-cyan-400 font-bold text-xs">GVP</span>
          </div>
          <h1 className="text-sm font-semibold tracking-widest text-slate-100 uppercase">GeoVisión</h1>
        </div>

        <div className="flex-1 overflow-y-auto pr-1">
          <TensorProcessor />
        </div>
      </aside>

      {/* Main Area: Map Visualization & Telemetry */}
      <main className="flex-1 flex flex-col p-4 lg:p-5 gap-3.5 overflow-hidden min-w-0">
        <header className="flex flex-wrap justify-between items-center gap-2.5 pb-3 border-b border-slate-800 shrink-0">
          <h2 className="text-lg lg:text-xl font-medium text-slate-100">Exploración del Subsuelo</h2>
          <div className="flex items-center gap-2 flex-wrap">
            <SeismicAlertBellButton
              alerts={alertHistory}
              muted={alertsMuted}
              onToggleMute={() => setAlertsMuted((m) => !m)}
              onAcknowledgeAll={handleAcknowledgeAll}
              onClearAll={handleClearAlerts}
            />
            <SecurityStatusBadge />
            <select
              value={selectedBiomarker}
              onChange={(e) => setSelectedBiomarker(e.target.value as 'pepilline' | 'terra_preta')}
              className="bg-slate-900 border border-slate-700 text-cyan-400 text-xs px-2.5 py-1.5 rounded font-mono focus:outline-none focus:border-cyan-500"
            >
              <option value="pepilline">Pepilline</option>
              <option value="terra_preta">Terra Preta</option>
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-mono border transition-colors cursor-pointer ${
                exported
                  ? 'bg-emerald-950/60 border-emerald-700 text-emerald-400'
                  : 'bg-cyan-950/40 border-cyan-800/80 text-cyan-300 hover:bg-cyan-900/50 hover:border-cyan-500'
              }`}
            >
              {exported ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              {exported ? 'Exportado' : 'Exportar CSV'}
            </button>
            <div className="px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded text-[11px] text-cyan-400 font-mono hidden xl:block">
              SISTEMA ACTIVO
            </div>
          </div>
        </header>

        {/* Central View Switcher + Subsoil Modality Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 bg-[#111111] border border-slate-800 rounded-lg p-1">
            <button
              type="button"
              onClick={() => setViewMode('faults')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                viewMode === 'faults'
                  ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-700/70'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              Fallas, Vetas y TVEI
            </button>
            <button
              type="button"
              onClick={() => setViewMode('subsoil')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                viewMode === 'subsoil'
                  ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-700/70'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              Modelo 3D Subsuelo
            </button>
            <button
              type="button"
              onClick={() => setViewMode('oracles')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                viewMode === 'oracles'
                  ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-700/70'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              Oráculos ANM / RUCOM
            </button>
          </div>

          {viewMode === 'subsoil' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {ALL_MODALITIES.map((mod) => {
                const active = activeModalities.includes(mod);
                return (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => toggleModality(mod)}
                    className={`px-2 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
                      active
                        ? 'bg-emerald-950/60 border-emerald-700/80 text-emerald-300'
                        : 'bg-slate-900/70 border-slate-800 text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {mod}
                  </button>
                );
              })}
              <select
                value={freqIndex}
                onChange={(e) => setFreqIndex(Number(e.target.value))}
                className="bg-slate-900 border border-slate-700 text-cyan-300 text-[10px] px-2 py-1 rounded font-mono focus:outline-none"
              >
                {FREQUENCY_PRESETS.map((p, idx) => (
                  <option key={p.label} value={idx}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex-1 flex flex-col lg:flex-row gap-4 overflow-y-auto lg:overflow-hidden min-h-0">
          <div className="flex-1 min-w-0 min-h-[460px] lg:min-h-0 rounded-xl overflow-hidden border border-slate-800 bg-[#0F0F0F]">
            {viewMode === 'faults' ? (
              <FaultVeinExplorer />
            ) : viewMode === 'oracles' ? (
              <MiningOraclePanel />
            ) : (
              <SubsoilVisualizer
                frequencyRange={FREQUENCY_PRESETS[freqIndex]}
                activeModalities={activeModalities}
                selectedBiomarker={selectedBiomarker}
              />
            )}
          </div>
          <div className="w-full lg:w-[390px] xl:w-[420px] flex flex-col gap-4 shrink-0 lg:overflow-y-auto min-h-0">
            <div className="flex-1 min-h-[280px]">
              <PGAMonitorPanel
                onDataUpdate={handlePgaDataUpdate}
                thresholds={pgaThresholds}
                onThresholdsChange={setPgaThresholds}
                onAlertEvent={handleAlertEvent}
              />
            </div>
            <div className="flex-1 min-h-[235px]">
              <SensorMetricsPanel onDataUpdate={handleSensorDataUpdate} />
            </div>
          </div>
        </div>
      </main>
      <SeismicAlertToasts toasts={activeToasts} onDismiss={handleDismissToast} />
    </div>
  );
}
