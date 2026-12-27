/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useRef, useState } from 'react';
import { Check, Download } from 'lucide-react';
import SubsoilVisualizer from './components/SubsoilVisualizer';
import TensorProcessor from './components/TensorProcessor';
import SensorMetricsPanel, { SensorData } from './components/SensorMetricsPanel';
import PGAMonitorPanel, { PGADataPoint } from './components/PGAMonitorPanel';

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
  const [exported, setExported] = useState<boolean>(false);

  const sensorDataRef = useRef<SensorData[]>([]);
  const pgaDataRef = useRef<PGADataPoint[]>([]);

  const handleSensorDataUpdate = useCallback((records: SensorData[]) => {
    sensorDataRef.current = records;
  }, []);

  const handlePgaDataUpdate = useCallback((records: PGADataPoint[]) => {
    pgaDataRef.current = records;
  }, []);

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
    ];

    const rows = orderedTimes.map((time) => {
      const s = sensorByTime.get(time);
      const p = pgaByTime.get(time);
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
      <main className="flex-1 flex flex-col p-4 lg:p-5 gap-4 overflow-hidden min-w-0">
        <header className="flex flex-wrap justify-between items-center gap-3 pb-3 border-b border-slate-800 shrink-0">
          <h2 className="text-lg lg:text-xl font-medium text-slate-100">Exploración del Subsuelo</h2>
          <div className="flex items-center gap-2.5 flex-wrap">
            <select
              value={selectedBiomarker}
              onChange={(e) => setSelectedBiomarker(e.target.value as 'pepilline' | 'terra_preta')}
              className="bg-slate-900 border border-slate-700 text-cyan-400 text-xs px-3 py-1.5 rounded font-mono focus:outline-none focus:border-cyan-500"
            >
              <option value="pepilline">Pepilline</option>
              <option value="terra_preta">Terra Preta</option>
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border transition-colors cursor-pointer ${
                exported
                  ? 'bg-emerald-950/60 border-emerald-700 text-emerald-400'
                  : 'bg-cyan-950/40 border-cyan-800/80 text-cyan-300 hover:bg-cyan-900/50 hover:border-cyan-500'
              }`}
            >
              {exported ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              {exported ? 'CSV Exportado' : 'Exportar CSV'}
            </button>
            <div className="px-3 py-1.5 bg-slate-900 border border-slate-800 rounded text-xs text-cyan-400 font-mono">
              SISTEMA ACTIVO
            </div>
          </div>
        </header>

        <div className="flex-1 flex flex-col lg:flex-row gap-4 overflow-y-auto lg:overflow-hidden min-h-0">
          <div className="flex-1 min-w-0 min-h-[420px] lg:min-h-0 rounded-xl overflow-hidden border border-slate-800 bg-[#0F0F0F]">
            <SubsoilVisualizer
              frequencyRange={{ min: 0.1, max: 200, label: '0.1Hz - 200MHz' }}
              activeModalities={['Sísmica']}
              selectedBiomarker={selectedBiomarker}
            />
          </div>
          <div className="w-full lg:w-[390px] xl:w-[420px] flex flex-col gap-4 shrink-0 lg:overflow-y-auto min-h-0">
            <div className="flex-1 min-h-[280px]">
              <PGAMonitorPanel onDataUpdate={handlePgaDataUpdate} />
            </div>
            <div className="flex-1 min-h-[235px]">
              <SensorMetricsPanel onDataUpdate={handleSensorDataUpdate} />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
