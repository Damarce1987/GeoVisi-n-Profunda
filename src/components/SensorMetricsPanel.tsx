import React, { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Activity, Thermometer, Gauge, Magnet } from 'lucide-react';

export interface SensorData {
  time: string;
  temperature: number;
  pressure: number;
  magneticDensity: number;
}

interface SensorMetricsPanelProps {
  onDataUpdate?: (records: SensorData[]) => void;
}

export default function SensorMetricsPanel({ onDataUpdate }: SensorMetricsPanelProps) {
  const [data, setData] = useState<SensorData[]>([]);
  const [currentTemp, setCurrentTemp] = useState<number>(24.5);
  const [currentPressure, setCurrentPressure] = useState<number>(1013.2);
  const [currentMagnetic, setCurrentMagnetic] = useState<number>(6.2);

  useEffect(() => {
    // Seed initial data
    const initialData: SensorData[] = [];
    const now = new Date();
    for (let i = 15; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 1000);
      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      initialData.push({
        time: timeStr,
        temperature: +(22 + Math.random() * 6).toFixed(1),
        pressure: +(1005 + Math.random() * 20).toFixed(1),
        magneticDensity: +(5 + Math.random() * 3).toFixed(1),
      });
    }
    setData(initialData);

    const interval = setInterval(() => {
      const d = new Date();
      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      const t = +(22 + Math.random() * 6).toFixed(1);
      const p = +(1005 + Math.random() * 20).toFixed(1);
      const m = +(5 + Math.random() * 3).toFixed(1);

      setCurrentTemp(t);
      setCurrentPressure(p);
      setCurrentMagnetic(m);

      const newEntry: SensorData = {
        time: timeStr,
        temperature: t,
        pressure: p,
        magneticDensity: m,
      };

      setData((prev) => [...prev.slice(-19), newEntry]);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    onDataUpdate?.(data);
  }, [data, onDataUpdate]);

  return (
    <div className="bg-[#111111] border border-slate-800 rounded-xl p-3.5 h-full flex flex-col gap-2.5 overflow-hidden">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-semibold tracking-widest text-slate-400 uppercase flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-cyan-400" /> Sensores LoRaWAN
        </h3>
        <span className="text-[9px] bg-cyan-950/60 text-cyan-400 border border-cyan-800/60 px-2 py-0.5 rounded font-mono animate-pulse">
          EN VIVO
        </span>
      </div>

      {/* Metric Cards Summary */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-slate-900/80 border border-slate-800/80 p-1.5 rounded-lg flex flex-col">
          <div className="flex items-center gap-1 text-[9px] text-slate-400 mb-0.5">
            <Thermometer className="w-3 h-3 text-red-400" /> Temp
          </div>
          <div className="text-xs font-mono font-bold text-slate-100 tabular-nums">{currentTemp}°C</div>
        </div>
        <div className="bg-slate-900/80 border border-slate-800/80 p-1.5 rounded-lg flex flex-col">
          <div className="flex items-center gap-1 text-[9px] text-slate-400 mb-0.5">
            <Gauge className="w-3 h-3 text-yellow-400" /> Presión
          </div>
          <div className="text-xs font-mono font-bold text-slate-100 tabular-nums">{currentPressure} hPa</div>
        </div>
        <div className="bg-slate-900/80 border border-slate-800/80 p-1.5 rounded-lg flex flex-col">
          <div className="flex items-center gap-1 text-[9px] text-slate-400 mb-0.5">
            <Magnet className="w-3 h-3 text-cyan-400" /> Mag. Dens
          </div>
          <div className="text-xs font-mono font-bold text-slate-100 tabular-nums">{currentMagnetic} nT</div>
        </div>
      </div>

      {/* Chart */}
      <div className="flex-1 min-h-[120px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="time" stroke="#64748b" fontSize={9} tickLine={false} interval="preserveStartEnd" minTickGap={30} />
            <YAxis stroke="#64748b" fontSize={9} tickLine={false} domain={['auto', 'auto']} />
            <Tooltip contentStyle={{ backgroundColor: '#0A0A0A', border: '1px solid #334155', borderRadius: '8px', fontSize: '11px' }} />
            <Line type="monotone" dataKey="temperature" name="Temp (°C)" stroke="#ef4444" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="pressure" name="Presión (hPa)" stroke="#eab308" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="magneticDensity" name="Mag. (nT)" stroke="#06b6d4" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
