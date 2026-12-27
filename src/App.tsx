/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import SubsoilVisualizer from './components/SubsoilVisualizer';
import TensorProcessor from './components/TensorProcessor';
import SensorMetricsPanel from './components/SensorMetricsPanel';

export default function App() {
  const [selectedBiomarker, setSelectedBiomarker] = useState<'pepilline' | 'terra_preta'>('pepilline');

  return (
    <div className="h-screen w-full bg-[#0A0A0A] text-slate-300 flex overflow-hidden font-sans">
      {/* Sidebar: Frequency Filter and controls */}
      <aside className="w-72 bg-[#111111] border-r border-slate-800 p-6 flex flex-col gap-6">
        <div className="flex items-center gap-2">
           <div className="w-8 h-8 rounded bg-cyan-950 flex items-center justify-center border border-cyan-800">
             <span className="text-cyan-400 font-bold text-xs">GVP</span>
           </div>
           <h1 className="text-sm font-semibold tracking-widest text-slate-100 uppercase">GeoVisión</h1>
        </div>
        
        <div className="flex-1 overflow-y-auto">
          <TensorProcessor />
        </div>
      </aside>

      {/* Main Area: Map Visualization */}
      <main className="flex-1 flex flex-col p-6 gap-6 overflow-hidden">
        <header className="flex justify-between items-center pb-4 border-b border-slate-800">
          <h2 className="text-xl font-medium text-slate-100">Exploración del Subsuelo</h2>
          <div className="flex items-center gap-4">
            <select
              value={selectedBiomarker}
              onChange={(e) => setSelectedBiomarker(e.target.value as 'pepilline' | 'terra_preta')}
              className="bg-slate-900 border border-slate-700 text-cyan-400 text-xs px-3 py-1 rounded font-mono focus:outline-none"
            >
              <option value="pepilline">Pepilline</option>
              <option value="terra_preta">Terra Preta</option>
            </select>
            <div className="px-3 py-1 bg-slate-900 border border-slate-800 rounded text-xs text-cyan-400 font-mono">
              SISTEMA ACTIVO
            </div>
          </div>
        </header>
        
        <div className="flex-1 flex gap-6 overflow-hidden">
          <div className="flex-1 rounded-xl overflow-hidden border border-slate-800 bg-[#0F0F0F]">
            <SubsoilVisualizer 
              frequencyRange={{ min: 0.1, max: 200, label: "0.1Hz - 200MHz" }}
              activeModalities={["Sísmica"]}
              selectedBiomarker={selectedBiomarker}
            />
          </div>
          <div className="w-96">
            <SensorMetricsPanel />
          </div>
        </div>
      </main>
    </div>
  );
}
