import React, { useRef, useEffect, useState } from "react";
import { Layers, RotateCw, ZoomIn, Eye, EyeOff, Sliders, ShieldCheck } from "lucide-react";
import { GeologicLayer, GeologicModality } from "../types";

interface SubsoilVisualizerProps {
  frequencyRange: { min: number; max: number; label: string };
  activeModalities: GeologicModality[];
  selectedBiomarker: "all" | "pepilline" | "terra_preta" | "none";
}

const DEFAULT_LAYERS: GeologicLayer[] = [
  { name: "Sedimento Superficial", depthStart: 0, depthEnd: 150, density: 1.8, conductivity: 45, biomarkerLevel: 5, color: "#4b5563" },
  { name: "Arcilla Compacta", depthStart: 150, depthEnd: 350, density: 2.2, conductivity: 120, biomarkerLevel: 10, color: "#6b7280" },
  { name: "Caliza Fracturada", depthStart: 350, depthEnd: 600, density: 2.5, conductivity: 250, biomarkerLevel: 45, color: "#1f2937" },
  { name: "Arenas Gasíferas (Yacimiento)", depthStart: 600, depthEnd: 850, density: 1.9, conductivity: 10, biomarkerLevel: 95, color: "#b45309" },
  { name: "Pizarra Orgánica (Basamento)", depthStart: 850, depthEnd: 1200, density: 2.8, conductivity: 80, biomarkerLevel: 80, color: "#111827" }
];

export default function SubsoilVisualizer({
  frequencyRange,
  activeModalities,
  selectedBiomarker
}: SubsoilVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Interaction States
  const [rotateX, setRotateX] = useState<number>(-25);
  const [rotateY, setRotateY] = useState<number>(35);
  const [zoom, setZoom] = useState<number>(1.0);
  const [depthSlice, setDepthSlice] = useState<number>(1000); // meters
  const [showWireframe, setShowWireframe] = useState<boolean>(false);
  const [isRotating, setIsRotating] = useState<boolean>(true);
  const [selectedLayerIndex, setSelectedLayerIndex] = useState<number | null>(null);

  // Rotation animation
  useEffect(() => {
    let animId: number;
    if (isRotating) {
      const updateRotation = () => {
        setRotateY((prev) => (prev + 0.15) % 360);
        animId = requestAnimationFrame(updateRotation);
      };
      animId = requestAnimationFrame(updateRotation);
    }
    return () => cancelAnimationFrame(animId);
  }, [isRotating]);

  // Handle Dragging for Orbit Controls
  const isDraggingRef = useRef(false);
  const previousMousePosition = useRef({ x: 0, y: 0 });

  const handleMouseDown = (e: React.MouseEvent) => {
    isDraggingRef.current = true;
    previousMousePosition.current = { x: e.clientX, y: e.clientY };
    setIsRotating(false); // Pause auto-rotation when user interacts
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return;
    const deltaX = e.clientX - previousMousePosition.current.x;
    const deltaY = e.clientY - previousMousePosition.current.y;

    setRotateY((prev) => (prev + deltaX * 0.5) % 360);
    setRotateX((prev) => Math.max(-60, Math.min(60, prev - deltaY * 0.5)));

    previousMousePosition.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseUpOrLeave = () => {
    isDraggingRef.current = false;
  };

  // Render subsoil geophysics on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Adapt to parent container width
    const resizeCanvas = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      canvas.width = (rect?.width || 600) * window.devicePixelRatio;
      canvas.height = 420 * window.devicePixelRatio;
      canvas.style.width = "100%";
      canvas.style.height = "420px";
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    };

    resizeCanvas();

    const w = canvas.width / window.devicePixelRatio;
    const h = canvas.height / window.devicePixelRatio;

    ctx.clearRect(0, 0, w, h);

    // Render Setup
    const cx = w / 2;
    const cy = h / 2 + 20;
    const cubeWidth = 200 * zoom;
    const cubeHeight = 220 * zoom;
    const cubeDepth = 200 * zoom;

    // Convert Degrees to Radians
    const radX = (rotateX * Math.PI) / 180;
    const radY = (rotateY * Math.PI) / 180;

    // 3D Isometric projection formulas
    const project = (x3d: number, y3d: number, z3d: number) => {
      // Rotate around Y axis
      const x1 = x3d * Math.cos(radY) - z3d * Math.sin(radY);
      const z1 = x3d * Math.sin(radY) + z3d * Math.cos(radY);

      // Rotate around X axis
      const y2 = y3d * Math.cos(radX) - z1 * Math.sin(radX);
      const z2 = y3d * Math.sin(radX) + z1 * Math.cos(radX);

      // Perspective projection
      const scale = 350 / (350 + z2);
      return {
        x: cx + x1 * scale,
        y: cy + y2 * scale,
        depth: z2
      };
    };

    // Define 3D corner coordinates of the geological column
    const drawColumn = () => {
      // We slice the column based on depthSlice (0 to 1200 meters)
      const maxPossibleDepth = 1200;
      const sliceRatio = Math.min(1, depthSlice / maxPossibleDepth);
      const activeHeight = cubeHeight * sliceRatio;

      // Draw Background grid / Starfield for scientific depth feel
      ctx.strokeStyle = "rgba(16, 185, 129, 0.05)";
      ctx.lineWidth = 1;
      for (let i = 0; i < w; i += 40) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
      }
      for (let i = 0; i < h; i += 40) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }

      // Layer segments
      let accumulatedHeight = -cubeHeight / 2;

      DEFAULT_LAYERS.forEach((layer, index) => {
        const layerThicknessPct = (layer.depthEnd - layer.depthStart) / maxPossibleDepth;
        const layerHeight = cubeHeight * layerThicknessPct;

        // Check if layer is cut off by depth slicer
        const layerYStart = accumulatedHeight;
        let layerYEnd = accumulatedHeight + layerHeight;

        if (layerYStart > -cubeHeight / 2 + activeHeight) {
          // Layer is completely below the current depth slice
          accumulatedHeight += layerHeight;
          return;
        }

        if (layerYEnd > -cubeHeight / 2 + activeHeight) {
          layerYEnd = -cubeHeight / 2 + activeHeight;
        }

        const topY = layerYStart;
        const botY = layerYEnd;
        const currentThickness = botY - topY;

        if (currentThickness <= 1) {
          accumulatedHeight += layerHeight;
          return;
        }

        // Draw 3D box for this geological stratum
        const halfW = cubeWidth / 2;
        const halfD = cubeDepth / 2;

        const corners = {
          t0: project(-halfW, topY, -halfD),
          t1: project(halfW, topY, -halfD),
          t2: project(halfW, topY, halfD),
          t3: project(-halfW, topY, halfD),
          b0: project(-halfW, botY, -halfD),
          b1: project(halfW, botY, -halfD),
          b2: project(halfW, botY, halfD),
          b3: project(-halfW, botY, halfD),
        };

        const isLayerSelected = selectedLayerIndex === index;

        // Colors with alpha based on mode
        const layerColor = showWireframe ? "transparent" : layer.color;
        const isReservoir = layer.name.includes("Yacimiento");

        // Front-Left Face (Corners: t0, t3, b3, b0) - Facing toward left
        ctx.beginPath();
        ctx.moveTo(corners.t0.x, corners.t0.y);
        ctx.lineTo(corners.t3.x, corners.t3.y);
        ctx.lineTo(corners.b3.x, corners.b3.y);
        ctx.lineTo(corners.b0.x, corners.b0.y);
        ctx.closePath();
        if (!showWireframe) {
          const grad = ctx.createLinearGradient(corners.t0.x, corners.t0.y, corners.t3.x, corners.b3.y);
          grad.addColorStop(0, layerColor);
          grad.addColorStop(1, adjustColorBrightness(layerColor, -20));
          ctx.fillStyle = grad;
          ctx.fill();
        }
        ctx.strokeStyle = isLayerSelected ? "#10b981" : "rgba(110, 121, 135, 0.4)";
        ctx.lineWidth = isLayerSelected ? 2 : 1;
        ctx.stroke();

        // Front-Right Face (Corners: t3, t2, b2, b3) - Facing toward right
        ctx.beginPath();
        ctx.moveTo(corners.t3.x, corners.t3.y);
        ctx.lineTo(corners.t2.x, corners.t2.y);
        ctx.lineTo(corners.b2.x, corners.b2.y);
        ctx.lineTo(corners.b3.x, corners.b3.y);
        ctx.closePath();
        if (!showWireframe) {
          const grad = ctx.createLinearGradient(corners.t3.x, corners.t3.y, corners.t2.x, corners.b2.y);
          grad.addColorStop(0, adjustColorBrightness(layerColor, -10));
          grad.addColorStop(1, adjustColorBrightness(layerColor, -30));
          ctx.fillStyle = grad;
          ctx.fill();
        }
        ctx.strokeStyle = isLayerSelected ? "#10b981" : "rgba(110, 121, 135, 0.4)";
        ctx.stroke();

        // Top Face (Only visible for the top of each layer or the sliced top)
        ctx.beginPath();
        ctx.moveTo(corners.t0.x, corners.t0.y);
        ctx.lineTo(corners.t1.x, corners.t1.y);
        ctx.lineTo(corners.t2.x, corners.t2.y);
        ctx.lineTo(corners.t3.x, corners.t3.y);
        ctx.closePath();
        if (!showWireframe) {
          ctx.fillStyle = adjustColorBrightness(layerColor, 15);
          ctx.fill();
        }
        ctx.strokeStyle = isLayerSelected ? "#10b981" : "rgba(110, 121, 135, 0.4)";
        ctx.stroke();

        // Overlay Biomarker Glow Heatmap if active and matches filter
        const matchesBiomarker = 
          selectedBiomarker === "all" ||
          (selectedBiomarker === "pepilline" && isReservoir) ||
          (selectedBiomarker === "terra_preta" && index === 2);

        if (matchesBiomarker && !showWireframe && layer.biomarkerLevel > 20) {
          const glowAlpha = (layer.biomarkerLevel / 100) * 0.45;
          const glowColor = isReservoir ? `rgba(245, 158, 11, ${glowAlpha})` : `rgba(16, 185, 129, ${glowAlpha})`;

          ctx.fillStyle = glowColor;
          ctx.beginPath();
          ctx.moveTo(corners.t0.x, corners.t0.y);
          ctx.lineTo(corners.t3.x, corners.t3.y);
          ctx.lineTo(corners.b3.x, corners.b3.y);
          ctx.lineTo(corners.b0.x, corners.b0.y);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(corners.t3.x, corners.t3.y);
          ctx.lineTo(corners.t2.x, corners.t2.y);
          ctx.lineTo(corners.b2.x, corners.b2.y);
          ctx.lineTo(corners.b3.x, corners.b3.y);
          ctx.closePath();
          ctx.fill();

          // Particle spikes indicating gaseous reservoirs or deep biomarkers
          ctx.fillStyle = isReservoir ? "#f59e0b" : "#10b981";
          for (let p = 0; p < 8; p++) {
            const px = corners.t3.x + (Math.sin(p * 45) * 20 * zoom);
            const py = corners.t3.y + (p * (currentThickness / 9));
            ctx.beginPath();
            ctx.arc(px, py, 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Draw Hydrocarbon/Gas bubbles inside reservoir
        if (isReservoir && !showWireframe) {
          ctx.fillStyle = "rgba(245, 158, 11, 0.6)";
          for (let b = 0; b < 12; b++) {
            const bx = corners.t3.x + (Math.sin(b * 12) * 35 * zoom);
            const by = corners.t3.y + 15 + (b * (currentThickness / 14));
            ctx.beginPath();
            ctx.arc(bx, by, Math.sin(b) * 4 + 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Seismic Waves representation if 'Sísmica' is active and matches current frequency range
        const hasSeismic = activeModalities.includes("Sísmica");
        if (hasSeismic) {
          const waveFreq = frequencyRange.min === 0.1 ? 4 : frequencyRange.min === 10 ? 12 : 25;
          ctx.strokeStyle = "rgba(16, 185, 129, 0.4)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let sx = -halfW; sx <= halfW; sx += 5) {
            const sy = topY + (currentThickness / 2) + Math.sin(sx * (waveFreq / 100) + Date.now() * 0.003) * 12;
            const pt = project(sx, sy, 0);
            if (sx === -halfW) {
              ctx.moveTo(pt.x, pt.y);
            } else {
              ctx.lineTo(pt.x, pt.y);
            }
          }
          ctx.stroke();
        }

        // Gravimetric Vector Lines if 'Gravimétrica' active
        const hasGrav = activeModalities.includes("Gravimétrica");
        if (hasGrav && index === 3) {
          ctx.strokeStyle = "rgba(239, 68, 68, 0.5)";
          ctx.lineWidth = 1;
          // Downward gravity force vectors
          for (let gx = -halfW + 20; gx < halfW; gx += 40) {
            const startPt = project(gx, topY + 10, 0);
            const endPt = project(gx, botY - 10, 0);
            ctx.beginPath();
            ctx.moveTo(startPt.x, startPt.y);
            ctx.lineTo(endPt.x, endPt.y);
            ctx.stroke();
            // Arrowhead
            ctx.fillStyle = "rgba(239, 68, 68, 0.7)";
            ctx.beginPath();
            ctx.moveTo(endPt.x, endPt.y);
            ctx.lineTo(endPt.x - 3, endPt.y - 6);
            ctx.lineTo(endPt.x + 3, endPt.y - 6);
            ctx.closePath();
            ctx.fill();
          }
        }

        // Electromagnetic distortions if 'Electromagnética' active
        const hasEM = activeModalities.includes("Electromagnética");
        if (hasEM) {
          ctx.strokeStyle = "rgba(59, 130, 246, 0.3)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          const emCenter = project(0, topY + (currentThickness / 2), 0);
          ctx.ellipse(emCenter.x, emCenter.y, 40 * zoom, 15 * zoom, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        accumulatedHeight += layerHeight;
      });

      // Draw Depth slicing ruler and geological indicators on the side
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
      ctx.font = "10px monospace";
      DEFAULT_LAYERS.forEach((layer) => {
        if (layer.depthStart < depthSlice) {
          const labelPt = project(cubeWidth / 2 + 10, (cubeHeight * (layer.depthStart / maxPossibleDepth)) - cubeHeight / 2 + 15, 0);
          ctx.fillStyle = "rgba(16, 185, 129, 0.85)";
          ctx.fillText(`- ${layer.depthStart}m: ${layer.name}`, labelPt.x, labelPt.y);
        }
      });
    };

    drawColumn();

  }, [rotateX, rotateY, zoom, depthSlice, showWireframe, frequencyRange, activeModalities, selectedBiomarker, selectedLayerIndex]);

  // Utility to dim/brighten HEX colors for 3D shading
  const adjustColorBrightness = (hex: string, percent: number) => {
    let R = parseInt(hex.substring(1, 3), 16);
    let G = parseInt(hex.substring(3, 5), 16);
    let B = parseInt(hex.substring(5, 7), 16);

    R = Math.max(0, Math.min(255, R + (R * percent) / 100));
    G = Math.max(0, Math.min(255, G + (G * percent) / 100));
    B = Math.max(0, Math.min(255, B + (B * percent) / 100));

    const rHex = Math.round(R).toString(16).padStart(2, "0");
    const gHex = Math.round(G).toString(16).padStart(2, "0");
    const bHex = Math.round(B).toString(16).padStart(2, "0");

    return `#${rHex}${gHex}${bHex}`;
  };

  return (
    <div id="subsoil-container" ref={containerRef} className="bg-slate-950 rounded-xl border border-slate-800 p-4 relative overflow-hidden flex flex-col justify-between h-full">
      {/* Header telemetry info */}
      <div className="flex justify-between items-start z-10">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <h3 className="text-sm font-semibold font-sans tracking-wide text-slate-100 uppercase">
              Modelo 3D del Subsuelo
            </h3>
          </div>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            Geolocalización: 38° 59&apos; S, 68° 12&apos; O | Precisión: Milimétrica
          </p>
        </div>
        <div className="bg-slate-900 border border-slate-800 px-2 py-1 rounded text-[10px] font-mono text-emerald-400">
          TECADN BINARIO V4.1
        </div>
      </div>

      {/* Canvas Interactive Screen */}
      <div 
        className="my-3 relative cursor-grab active:cursor-grabbing border border-slate-900 bg-slate-950/60 rounded-lg flex items-center justify-center min-h-[300px]"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
      >
        <canvas ref={canvasRef} className="block" />

        {/* Floating live depth indicator */}
        <div className="absolute left-3 bottom-3 bg-slate-900/95 border border-slate-800 p-2 rounded text-[11px] font-mono text-slate-300">
          <div className="text-emerald-400 font-semibold mb-0.5">ESTRATIGRAFÍA ACTIVA</div>
          <div>Corte: 0m - {depthSlice}m</div>
          <div>Tensores: IEC-Grid v4.2</div>
          <div>Frecuencia: {frequencyRange.label}</div>
        </div>

        {/* Guide helper */}
        <div className="absolute right-3 top-3 text-[10px] font-mono text-slate-500 pointer-events-none">
          Click + Arrastrar para rotar 3D
        </div>
      </div>

      {/* Visualizer Controls */}
      <div className="mt-2 space-y-3 z-10 bg-slate-900/50 p-3 rounded-lg border border-slate-800/40">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Depth Slicer */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-xs font-mono text-slate-300">
              <span className="flex items-center gap-1">
                <Sliders className="w-3 w-3 text-emerald-400" /> Profundidad (m)
              </span>
              <span className="text-emerald-400 font-semibold">{depthSlice}m</span>
            </div>
            <input
              type="range"
              min="150"
              max="1200"
              step="50"
              value={depthSlice}
              onChange={(e) => setDepthSlice(Number(e.target.value))}
              className="w-full accent-emerald-500 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer"
            />
          </div>

          {/* Perspective Angle */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-xs font-mono text-slate-300">
              <span className="flex items-center gap-1">
                <RotateCw className="w-3 w-3 text-emerald-400" /> Rotación Horizontal
              </span>
              <span>{Math.round(rotateY)}°</span>
            </div>
            <input
              type="range"
              min="0"
              max="360"
              value={rotateY}
              onChange={(e) => {
                setIsRotating(false);
                setRotateY(Number(e.target.value));
              }}
              className="w-full accent-emerald-500 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer"
            />
          </div>

          {/* Isometric Zoom */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-xs font-mono text-slate-300">
              <span className="flex items-center gap-1">
                <ZoomIn className="w-3 w-3 text-emerald-400" /> Escala Científica
              </span>
              <span>{Math.round(zoom * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.7"
              max="1.5"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-emerald-500 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer"
            />
          </div>
        </div>

        {/* Row of Utility toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/40">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowWireframe(!showWireframe)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono border transition-all ${
                showWireframe
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/50"
                  : "bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200"
              }`}
            >
              {showWireframe ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              {showWireframe ? "Sólido" : "Esqueleto 3D"}
            </button>

            <button
              onClick={() => setIsRotating(!isRotating)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono border transition-all ${
                isRotating
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                  : "bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200"
              }`}
            >
              <RotateCw className={`w-3 h-3 ${isRotating ? "animate-spin" : ""}`} />
              Auto-Giro
            </button>
          </div>

          <div className="flex gap-1.5">
            {DEFAULT_LAYERS.map((layer, index) => (
              <button
                key={layer.name}
                onClick={() => setSelectedLayerIndex(selectedLayerIndex === index ? null : index)}
                style={{ backgroundColor: selectedLayerIndex === index ? "#10b981" : layer.color }}
                title={layer.name}
                className={`w-4 h-4 rounded-full border transition-all ${
                  selectedLayerIndex === index
                    ? "border-white scale-125 ring-2 ring-emerald-400/50"
                    : "border-slate-900 hover:scale-110"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
