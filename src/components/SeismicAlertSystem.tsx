import { useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  BellOff,
  CheckCheck,
  Trash2,
  X,
} from 'lucide-react';

export type AlertSeverity = 'warning' | 'critical';

export interface PGAAlertThresholds {
  warning: number;
  critical: number;
}

export interface PGAAlertEvent {
  id: string;
  timestamp: string;
  zone: string;
  pga: number;
  frequencyHz: number;
  severity: AlertSeverity;
  threshold: number;
  actionHint: string;
  acknowledged?: boolean;
}

interface SeismicAlertBellButtonProps {
  alerts: PGAAlertEvent[];
  muted: boolean;
  onToggleMute: () => void;
  onAcknowledgeAll: () => void;
  onClearAll: () => void;
}

export function SeismicAlertBellButton({
  alerts,
  muted,
  onToggleMute,
  onAcknowledgeAll,
  onClearAll,
}: SeismicAlertBellButtonProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = alerts.filter((a) => !a.acknowledged).length;
  const hasCriticalUnread = alerts.some((a) => !a.acknowledged && a.severity === 'critical');

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-mono cursor-pointer transition-colors ${
          hasCriticalUnread
            ? 'bg-rose-950/60 border-rose-600/80 text-rose-200 hover:bg-rose-900/60'
            : unreadCount > 0
              ? 'bg-amber-950/50 border-amber-700/80 text-amber-200 hover:bg-amber-900/50'
              : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-cyan-600'
        }`}
        aria-label="Historial de alertas tempranas sísmicas"
        aria-expanded={open}
      >
        {muted ? (
          <BellOff className="w-3.5 h-3.5 text-slate-400" />
        ) : (
          <Bell
            className={`w-3.5 h-3.5 ${
              hasCriticalUnread ? 'text-rose-400 animate-pulse' : unreadCount > 0 ? 'text-amber-400' : 'text-cyan-400'
            }`}
          />
        )}
        <span className="hidden sm:inline">Alertas</span>
        {unreadCount > 0 && (
          <span
            className={`px-1.5 py-0.2 rounded-full text-[9.5px] font-bold tabular-nums ${
              hasCriticalUnread ? 'bg-rose-500 text-white' : 'bg-amber-500 text-slate-950'
            }`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-[#0F1115] border border-slate-700/90 rounded-xl shadow-2xl shadow-black/80 p-3.5 z-50 flex flex-col gap-2.5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-widest text-slate-100">
                Alertas Tempranas PGA
              </h4>
              <p className="text-[9.5px] font-mono text-slate-400">
                {alerts.length} eventos registrados · {unreadCount} sin leer
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleMute}
                title={muted ? 'Activar notificaciones flotantes' : 'Silenciar notificaciones flotantes'}
                className={`p-1.5 rounded border text-[10px] cursor-pointer transition-colors ${
                  muted
                    ? 'bg-amber-950/50 border-amber-700 text-amber-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-cyan-300'
                }`}
              >
                {muted ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={onAcknowledgeAll}
                title="Marcar todas como leídas"
                className="p-1.5 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-emerald-300 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClearAll}
                title="Limpiar historial"
                className="p-1.5 rounded bg-slate-900 border border-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
            {alerts.length === 0 ? (
              <div className="py-6 text-center text-[11px] font-mono text-slate-500">
                Sin alertas registradas por encima de los umbrales activos.
              </div>
            ) : (
              alerts.map((alert) => {
                const isCrit = alert.severity === 'critical';
                return (
                  <div
                    key={alert.id}
                    className={`rounded-lg border p-2 flex flex-col gap-1 ${
                      isCrit
                        ? 'bg-rose-950/30 border-rose-800/70'
                        : 'bg-amber-950/25 border-amber-800/60'
                    } ${alert.acknowledged ? 'opacity-65' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span
                        className={`flex items-center gap-1 font-semibold uppercase ${
                          isCrit ? 'text-rose-300' : 'text-amber-300'
                        }`}
                      >
                        {isCrit ? (
                          <AlertOctagon className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {isCrit ? 'Crítico' : 'Preventivo'} · {alert.zone}
                      </span>
                      <span className="text-slate-400">{alert.timestamp}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] font-mono">
                      <span className="text-slate-100 font-bold tabular-nums">
                        {alert.pga.toFixed(4)}g{' '}
                        <span className="text-slate-400 font-normal">
                          (umbral {alert.threshold.toFixed(3)}g)
                        </span>
                      </span>
                      <span className="text-cyan-300 tabular-nums">{alert.frequencyHz.toFixed(1)} Hz</span>
                    </div>
                    <div className="text-[9.5px] text-slate-300 leading-snug">{alert.actionHint}</div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface SeismicAlertToastsProps {
  toasts: PGAAlertEvent[];
  onDismiss: (id: string) => void;
}

export function SeismicAlertToasts({ toasts, onDismiss }: SeismicAlertToastsProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-16 right-4 z-40 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)] pointer-events-none"
      aria-live="assertive"
    >
      {toasts.map((toast) => {
        const isCrit = toast.severity === 'critical';
        return (
          <div
            key={toast.id}
            role="alert"
            className={`pointer-events-auto rounded-xl border p-3 shadow-2xl shadow-black/75 backdrop-blur-md flex items-start gap-2.5 transition-all ${
              isCrit
                ? 'bg-[#1a090d]/95 border-rose-500/80 text-rose-100'
                : 'bg-[#181207]/95 border-amber-500/75 text-amber-100'
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {isCrit ? (
                <AlertOctagon className="w-4 h-4 text-rose-400 animate-pulse" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase font-semibold">
                <span className={isCrit ? 'text-rose-300' : 'text-amber-300'}>
                  {isCrit ? 'Alerta Crítica PGA' : 'Alerta Preventiva PGA'}
                </span>
                <span className="text-slate-400 font-normal">{toast.timestamp}</span>
              </div>
              <div className="text-xs font-semibold text-slate-100 mt-0.5 truncate">
                {toast.zone}
              </div>
              <div className="text-[10.5px] font-mono text-slate-200 mt-0.5 tabular-nums">
                {toast.pga.toFixed(4)}g · {toast.frequencyHz.toFixed(1)} Hz{' '}
                <span className="text-slate-400">(≥{toast.threshold.toFixed(3)}g)</span>
              </div>
              <div className="text-[9.5px] text-slate-300 mt-1 leading-snug">
                {toast.actionHint}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="text-slate-400 hover:text-white cursor-pointer shrink-0"
              aria-label="Cerrar notificación"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
