import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Lock, RefreshCw, CheckCircle2, Radio, ChevronDown } from 'lucide-react';

function randomKeySegment(): string {
  const chars = '0123456789ABCDEF';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generateSessionFingerprint(): string {
  return `${randomKeySegment()}-${randomKeySegment()}-${randomKeySegment()}`;
}

export default function SecurityStatusBadge() {
  const [open, setOpen] = useState(false);
  const [zkActive, setZkActive] = useState(true);
  const [purgedCount, setPurgedCount] = useState(3353);
  const [keyFingerprint, setKeyFingerprint] = useState<string>('C4FE-016B-96BA');
  const [lastPurgeTime, setLastPurgeTime] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );
  const [rotating, setRotating] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!zkActive) return;
    const interval = setInterval(() => {
      setPurgedCount((prev) => prev + Math.floor(Math.random() * 3) + 1);
      setLastPurgeTime(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    }, 3500);
    return () => clearInterval(interval);
  }, [zkActive]);

  const handleRotateKey = () => {
    setRotating(true);
    window.setTimeout(() => {
      setKeyFingerprint(generateSessionFingerprint());
      setRotating(false);
    }, 350);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded bg-slate-900/90 border border-slate-700/90 hover:border-cyan-600/80 transition-colors cursor-pointer text-[11px] font-mono"
        aria-expanded={open}
        aria-label="Estado ZK-Filter y cifrado mTLS"
      >
        <span className="flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full ${
              zkActive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
            }`}
          />
          <ShieldCheck
            className={`w-3.5 h-3.5 ${zkActive ? 'text-emerald-400' : 'text-amber-400'}`}
          />
          <span className="text-slate-200 hidden sm:inline">ZK-Filter</span>
        </span>

        <span className="h-3 w-px bg-slate-700" />

        <span className="flex items-center gap-1 text-cyan-400">
          <Lock className="w-3 h-3" />
          <span>mTLS 1.3</span>
        </span>

        <ChevronDown
          className={`w-3 h-3 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-[#0F1115] border border-slate-700/90 rounded-xl shadow-2xl shadow-black/70 p-4 z-50 flex flex-col gap-3 text-xs">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-widest text-slate-100">
                Supervisión Ética y Privacidad
              </h4>
              <p className="text-[10px] text-slate-400 font-mono">
                Arquitectura Espejo Objetivo · Zero-Trust
              </p>
            </div>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/70 text-cyan-300 border border-cyan-800/70">
              SIMULADO
            </span>
          </div>

          {/* ZK-Filter row */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                <ShieldCheck
                  className={`w-3.5 h-3.5 ${zkActive ? 'text-emerald-400' : 'text-amber-400'}`}
                />
                Filtro Zero-Knowledge
              </span>
              <button
                type="button"
                onClick={() => setZkActive((prev) => !prev)}
                className={`text-[10px] font-mono px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                  zkActive
                    ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300 hover:bg-emerald-900/60'
                    : 'bg-amber-950/60 border-amber-700 text-amber-300 hover:bg-amber-900/60'
                }`}
              >
                {zkActive ? 'ACTIVO' : 'EN PAUSA'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono text-slate-400">
              <div>
                Metadatos purgados:{' '}
                <span className="text-slate-100 tabular-nums">{purgedCount.toLocaleString()}</span>
              </div>
              <div className="text-right">
                Última: <span className="text-slate-300">{lastPurgeTime}</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-emerald-400/90 font-mono">
              <Radio className="w-3 h-3" />
              Portadora estabilizada: 432 Hz (ELF suprimido)
            </div>
          </div>

          {/* mTLS & QKD row */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Lock className="w-3.5 h-3.5 text-cyan-400" />
                Canal mTLS + QKD (Referencia)
              </span>
              <span className="text-[10px] font-mono text-cyan-300">TLS 1.3</span>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-slate-400">
                Clave sesión: <span className="text-cyan-300">{keyFingerprint}-…</span>
              </span>
              <button
                type="button"
                onClick={handleRotateKey}
                className="flex items-center gap-1 text-slate-300 hover:text-cyan-300 cursor-pointer"
                title="Rotar huella de clave simulada"
              >
                <RefreshCw className={`w-3 h-3 ${rotating ? 'animate-spin' : ''}`} />
                Rotar
              </button>
            </div>
            <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
              Sin transmisión de datos personales identificables
            </div>
          </div>

          <p className="text-[9.5px] leading-relaxed text-slate-500">
            Panel de supervisión local en cliente. Los indicadores muestran reglas éticas de
            depuración y parámetros de cifrado de referencia; el transporte real HTTPS/mTLS se
            aplica en la infraestructura del servidor.
          </p>
        </div>
      )}
    </div>
  );
}
