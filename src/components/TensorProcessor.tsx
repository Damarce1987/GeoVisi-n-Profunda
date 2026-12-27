import { useState, useEffect } from "react";
import { Cpu, Zap, Activity, Flame, ShieldAlert } from "lucide-react";

export default function TensorProcessor() {
  const [isProcessing, setIsProcessing] = useState<boolean>(true);
  const [tensorGrid, setTensorGrid] = useState<number[][]>([]);
  const [flops, setFlops] = useState<number>(312.4);
  const [gpuTemp, setGpuTemp] = useState<number>(68);
  const [tensorProgress, setTensorProgress] = useState<number>(45);

  // Generate and update simulated tensor calculations
  useEffect(() => {
    const rows = 6;
    const cols = 6;
    // Initial grid
    const initial: number[][] = [];
    for (let i = 0; i < rows; i++) {
      const r: number[] = [];
      for (let j = 0; j < cols; j++) {
        r.push(Math.random() * 0.99);
      }
      initial.push(r);
    }
    setTensorGrid(initial);
  }, []);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isProcessing) {
      interval = setInterval(() => {
        setTensorGrid((prev) =>
          prev.map((row) =>
            row.map((val) => {
              // Update floating tensor weights
              const noise = (Math.random() - 0.5) * 0.1;
              return Math.max(0, Math.min(0.9999, val + noise));
            })
          )
        );

        // Update performance indicators
        setFlops((prev) => +(prev + (Math.random() - 0.5) * 12).toFixed(1));
        setGpuTemp((prev) => {
          const base = 68;
          const fluctuation = Math.sin(Date.now() / 1000) * 3;
          return Math.round(base + fluctuation);
        });

        // Loop tensor calculation cycle
        setTensorProgress((prev) => {
          if (prev >= 100) return 0;
          return prev + 1;
        });
      }, 500);
    }
    return () => clearInterval(interval);
  }, [isProcessing]);

  const handleManualSweep = () => {
    setIsProcessing(true);
    setTensorProgress(0);
    // Spike values
    setFlops(512.8);
    setGpuTemp(78);
  };

  return (
    <div id="tensor-container" className="bg-slate-950 rounded-xl border border-slate-800 p-4 flex flex-col justify-between h-full">
      {/* Header and status */}
      <div className="flex justify-between items-start mb-3">
        <div>
          <h3 className="text-sm font-semibold font-sans tracking-wide text-slate-100 uppercase flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-emerald-400" />
            Procesador Tensorial IEC
          </h3>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            Computación CUDA de Ultra-Capacidad
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`inline-block w-2 h-2 rounded-full ${isProcessing ? "bg-emerald-400 animate-pulse" : "bg-red-500"}`} />
          <span className="text-[10px] font-mono text-slate-400 uppercase">
            {isProcessing ? "Procesando IEC" : "Pausado"}
          </span>
        </div>
      </div>

      {/* GPU performance monitors */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
        <div className="bg-slate-900 border border-slate-800 p-2 rounded">
          <div className="text-[9px] font-mono text-slate-400 uppercase">Rendimiento</div>
          <div className="text-sm font-semibold font-mono text-emerald-400 flex items-center gap-0.5 mt-0.5">
            <Zap className="w-3 h-3" />
            {flops} TFLOPS
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-2 rounded">
          <div className="text-[9px] font-mono text-slate-400 uppercase">Temperatura GPU</div>
          <div className="text-sm font-semibold font-mono text-amber-500 flex items-center gap-0.5 mt-0.5">
            <Flame className="w-3 h-3" />
            {gpuTemp}°C
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-2 rounded">
          <div className="text-[9px] font-mono text-slate-400 uppercase">Memoria HBM3</div>
          <div className="text-sm font-semibold font-mono text-slate-200 mt-0.5">
            81.4 GB / 96.0 GB
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-2 rounded">
          <div className="text-[9px] font-mono text-slate-400 uppercase">Núcleos CUDA Activos</div>
          <div className="text-sm font-semibold font-mono text-blue-400 flex items-center gap-0.5 mt-0.5">
            <Activity className="w-3 h-3" />
            16,384 Cores
          </div>
        </div>
      </div>

      {/* Tensor Matrix Weights visualizer */}
      <div className="bg-slate-950 border border-slate-900 rounded-lg p-2.5 mb-3 flex-grow flex flex-col justify-center">
        <div className="text-[10px] font-mono text-slate-500 mb-1.5 flex justify-between">
          <span>TENSOR_COORDINATES_IEC_GRID</span>
          <span>STABILITY_FACTOR: 0.9992</span>
        </div>
        <div className="grid grid-cols-6 gap-1 md:gap-1.5">
          {tensorGrid.map((row, rIdx) =>
            row.map((val, cIdx) => {
              // Map intensity of cell to background color
              const opacity = Math.floor(val * 100);
              return (
                <div
                  key={`${rIdx}-${cIdx}`}
                  className="aspect-square flex items-center justify-center rounded text-[9px] font-mono transition-colors duration-300 relative group"
                  style={{
                    backgroundColor: `rgba(16, 185, 129, ${val * 0.4})`,
                    border: `1px solid rgba(16, 185, 129, ${val * 0.2 + 0.1})`,
                    color: val > 0.65 ? "#fff" : "#94a3b8"
                  }}
                >
                  {val.toFixed(3)}
                  {/* Tooltip on hover */}
                  <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-1 bg-slate-900 text-white text-[8px] p-1 rounded border border-slate-700 z-50 whitespace-nowrap">
                    Tensor: [{rIdx},{cIdx}] | Peso: {val.toFixed(6)}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Progress & triggers */}
      <div className="space-y-3">
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-mono text-slate-400">
            <span>SINCRO-BARRIDO MATRICIAL (TECADN)</span>
            <span className="text-emerald-400 font-semibold">{tensorProgress}%</span>
          </div>
          <div className="w-full bg-slate-850 h-1.5 rounded-full overflow-hidden border border-slate-800">
            <div
              className="bg-emerald-500 h-full transition-all duration-300"
              style={{ width: `${tensorProgress}%` }}
            />
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleManualSweep}
            className="flex-grow bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-semibold py-1.5 px-3 rounded text-xs font-sans tracking-wide transition-all uppercase flex items-center justify-center gap-1.5"
          >
            <Cpu className="w-3.5 h-3.5" />
            Iniciar Barrido IEC
          </button>
          <button
            onClick={() => setIsProcessing(!isProcessing)}
            className={`px-3 py-1.5 rounded text-xs font-mono border transition-all ${
              isProcessing
                ? "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                : "bg-red-950/20 text-red-400 border-red-500/30"
            }`}
          >
            {isProcessing ? "Pausar" : "Reanudar"}
          </button>
        </div>
      </div>
    </div>
  );
}
