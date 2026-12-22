import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  CloudFog,
  CloudRain,
  Cpu,
  Database,
  Eye,
  Gauge,
  Globe,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Server,
  ShieldAlert,
  Siren,
  Sliders,
  Sun,
  TrafficCone,
  Upload,
  Video,
  X,
  Zap,
  ArrowRight,
  ChevronRight,
  Info,
  TrendingDown,
  Timer,
  Network
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';

// --- CONSTANTS & INITIAL DATA ---
const DIRECTIONS = ['North', 'East', 'South', 'West'];
const VEHICLE_COLORS = {
  Car: '#3b82f6',
  Bike: '#06b6d4',
  Bus: '#f59e0b',
  Truck: '#8b5cf6',
  Ambulance: '#ef4444'
};

const HOURLY_DATA = [
  { hour: '06:00', count: 420, waitFixed: 48, waitAI: 22 },
  { hour: '08:00', count: 1280, waitFixed: 86, waitAI: 34 },
  { hour: '10:00', count: 890, waitFixed: 62, waitAI: 26 },
  { hour: '12:00', count: 950, waitFixed: 68, waitAI: 28 },
  { hour: '14:00', count: 780, waitFixed: 55, waitAI: 24 },
  { hour: '16:00', count: 1120, waitFixed: 79, waitAI: 31 },
  { hour: '18:00', count: 1490, waitFixed: 94, waitAI: 38 },
  { hour: '20:00', count: 1050, waitFixed: 71, waitAI: 29 },
  { hour: '22:00', count: 480, waitFixed: 42, waitAI: 19 }
];

const DAILY_TRENDS = [
  { day: 'Mon', vehicles: 18400, efficiency: 91, emergencies: 12 },
  { day: 'Tue', vehicles: 19200, efficiency: 93, emergencies: 15 },
  { day: 'Wed', vehicles: 18900, efficiency: 92, emergencies: 11 },
  { day: 'Thu', vehicles: 20100, efficiency: 90, emergencies: 18 },
  { day: 'Fri', vehicles: 22400, efficiency: 89, emergencies: 21 },
  { day: 'Sat', vehicles: 15600, efficiency: 95, emergencies: 9 },
  { day: 'Sun', vehicles: 13200, efficiency: 96, emergencies: 7 }
];

const WEATHER_SCENARIOS = {
  day: {
    id: 'day',
    label: 'Day (Clear)',
    icon: Sun,
    confidence: 96.4,
    visibility: '100%',
    augmentation: 'Standard RGB normalization & random brightness jitter',
    desc: 'Optimal lighting conditions. YOLOv8 achieves peak precision across all vehicle classes including compact bikes and distant trucks.',
    overlay: 'bg-sky-500/5'
  },
  night: {
    id: 'night',
    label: 'Night (Low Light)',
    icon: Moon,
    confidence: 89.2,
    visibility: '45%',
    augmentation: 'Low-light gamma correction, CLAHE contrast boost & headlight glare masking',
    desc: 'Synthetic night-time training data helps the detector separate tail-lights from ambient street lamps without false positives.',
    overlay: 'bg-slate-950/65'
  },
  rain: {
    id: 'rain',
    label: 'Rain (Wet Road)',
    icon: CloudRain,
    confidence: 86.7,
    visibility: '62%',
    augmentation: 'Motion blur, rain-streak overlays & wet reflection suppression',
    desc: 'Augmented rain streaks prevent bounding-box fragmentation while preserving ambulance strobe light recognition.',
    overlay: 'bg-blue-950/40'
  },
  fog: {
    id: 'fog',
    label: 'Fog (Low Visibility)',
    icon: CloudFog,
    confidence: 82.5,
    visibility: '35%',
    augmentation: 'Atmospheric haze dehazing filter & multi-scale thermal/depth fallback',
    desc: 'Contrast-enhanced preprocessing boosts silhouette edges in dense fog so queue lengths remain accurately estimated.',
    overlay: 'bg-slate-300/35 backdrop-blur-[1px]'
  }
};

const API_ENDPOINTS = [
  { method: 'GET', path: '/api/traffic/live', desc: 'Live vehicle counts & lane densities' },
  { method: 'GET', path: '/api/traffic/statistics', desc: 'Aggregated KPIs & efficiency score' },
  { method: 'POST', path: '/api/traffic/detect', desc: 'YOLOv8 + OpenCV frame inference' },
  { method: 'GET', path: '/api/signals/status', desc: 'Current N/S/E/W signal states & timers' },
  { method: 'POST', path: '/api/signals/update', desc: 'Update min/max green or manual override' },
  { method: 'POST', path: '/api/emergency/priority', desc: 'Trigger safe ambulance lane clearance' },
  { method: 'GET', path: '/api/analytics', desc: 'Historical MongoDB traffic analytics' },
  { method: 'POST', path: '/api/simulation/start', desc: 'Start SUMO TraCI simulation stream' },
  { method: 'POST', path: '/api/simulation/stop', desc: 'Pause/reset SUMO simulation' }
];

// --- HELPER: SIMULATED INTERSECTION CANVAS (Used on Hero & Simulation Center) ---
function IntersectionCanvas({
  height = 360,
  running = true,
  density = 5,
  signalState = { North: 'GREEN', South: 'RED', East: 'RED', West: 'RED' },
  emergencyLane = null,
  onVehicleCountUpdate = null,
  compact = false
}) {
  const canvasRef = useRef(null);
  const vehiclesRef = useRef([]);
  const frameRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const resize = () => {
      const parent = canvas.parentElement;
      if (parent) {
        canvas.width = parent.clientWidth;
        canvas.height = height;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const spawnVehicle = (dir) => {
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const isEmergency = emergencyLane === dir && Math.random() < 0.25;
      const type = isEmergency ? 'Ambulance' : Math.random() < 0.15 ? 'Bus' : Math.random() < 0.2 ? 'Bike' : 'Car';
      const color = isEmergency
        ? '#ef4444'
        : type === 'Bus'
        ? '#f59e0b'
        : type === 'Bike'
        ? '#06b6d4'
        : '#3b82f6';
      const size = type === 'Bus' ? { l: 28, w: 12 } : type === 'Bike' ? { l: 12, w: 6 } : { l: 20, w: 10 };

      let x = cx, y = cy, vx = 0, vy = 0;
      const speed = isEmergency ? 2.6 : 1.6 + Math.random() * 0.6;
      if (dir === 'North') { x = cx - 18; y = -20; vy = speed; }
      if (dir === 'South') { x = cx + 18; y = h + 20; vy = -speed; }
      if (dir === 'East') { x = w + 20; y = cy - 18; vx = -speed; }
      if (dir === 'West') { x = -20; y = cy + 18; vx = speed; }

      return { id: Math.random(), dir, type, color, x, y, vx, vy, speed, ...size };
    };

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const roadW = 86;

      // Background
      ctx.fillStyle = '#050b14';
      ctx.fillRect(0, 0, w, h);

      // Subtle grid
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 36) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 36) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      }

      // Roads
      ctx.fillStyle = '#111827';
      ctx.fillRect(cx - roadW / 2, 0, roadW, h);
      ctx.fillRect(0, cy - roadW / 2, w, roadW);

      // Road Borders
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - roadW / 2, -2, roadW, h + 4);
      ctx.strokeRect(-2, cy - roadW / 2, w + 4, roadW);

      // Dashed Lane Dividers
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.setLineDash([10, 10]);
      ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, cy - roadW / 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy + roadW / 2); ctx.lineTo(cx, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(cx - roadW / 2, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + roadW / 2, cy); ctx.lineTo(w, cy); ctx.stroke();
      ctx.setLineDash([]);

      // Stop lines
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - roadW / 2, cy - roadW / 2); ctx.lineTo(cx, cy - roadW / 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy + roadW / 2); ctx.lineTo(cx + roadW / 2, cy + roadW / 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + roadW / 2, cy - roadW / 2); ctx.lineTo(cx + roadW / 2, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - roadW / 2, cy); ctx.lineTo(cx - roadW / 2, cy + roadW / 2); ctx.stroke();

      // Signal glowing indicators
      const sigPos = {
        North: { x: cx - roadW / 2 - 12, y: cy - roadW / 2 - 12 },
        South: { x: cx + roadW / 2 + 12, y: cy + roadW / 2 + 12 },
        East: { x: cx + roadW / 2 + 12, y: cy - roadW / 2 - 12 },
        West: { x: cx - roadW / 2 - 12, y: cy + roadW / 2 + 12 }
      };

      DIRECTIONS.forEach((d) => {
        const st = signalState[d] || 'RED';
        const col = st === 'GREEN' ? '#10b981' : st === 'YELLOW' ? '#f59e0b' : '#ef4444';
        const pos = sigPos[d];
        ctx.save();
        ctx.shadowBlur = 14;
        ctx.shadowColor = col;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (!compact) {
          ctx.fillStyle = '#94a3b8';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(d[0], pos.x, pos.y + (d === 'North' || d === 'East' ? -13 : 20));
        }
      });

      // Spawn vehicles
      if (running) {
        frameRef.current++;
        const spawnInterval = Math.max(14, Math.floor(65 - density * 5));
        if (frameRef.current % spawnInterval === 0 && vehiclesRef.current.length < 48) {
          const dir = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
          vehiclesRef.current.push(spawnVehicle(dir));
        }
      }

      // Update & Draw Vehicles
      const counts = { North: 0, South: 0, East: 0, West: 0 };
      const nextVehicles = [];

      for (const v of vehiclesRef.current) {
        if (running) {
          const st = signalState[v.dir] || 'RED';
          let stop = false;
          const stopDist = roadW / 2 + 14;

          if (st !== 'GREEN') {
            if (v.dir === 'North' && v.y < cy - roadW / 2 && v.y > cy - stopDist - 8) stop = true;
            if (v.dir === 'South' && v.y > cy + roadW / 2 && v.y < cy + stopDist + 8) stop = true;
            if (v.dir === 'East' && v.x > cx + roadW / 2 && v.x < cx + stopDist + 8) stop = true;
            if (v.dir === 'West' && v.x < cx - roadW / 2 && v.x > cx - stopDist - 8) stop = true;
          }

          if (!stop) {
            v.x += v.vx;
            v.y += v.vy;
          }
        }

        if (v.x > -40 && v.x < w + 40 && v.y > -40 && v.y < h + 40) {
          nextVehicles.push(v);
          counts[v.dir]++;

          ctx.save();
          ctx.translate(v.x, v.y);
          if (v.dir === 'North' || v.dir === 'South') {
            ctx.fillStyle = v.color;
            ctx.beginPath();
            ctx.roundRect(-v.w / 2, -v.l / 2, v.w, v.l, 3);
            ctx.fill();
            // Headlights
            ctx.fillStyle = '#fef08a';
            const hy = v.dir === 'North' ? v.l / 2 - 2 : -v.l / 2;
            ctx.fillRect(-v.w / 2 + 1, hy, 2, 2);
            ctx.fillRect(v.w / 2 - 3, hy, 2, 2);
          } else {
            ctx.fillStyle = v.color;
            ctx.beginPath();
            ctx.roundRect(-v.l / 2, -v.w / 2, v.l, v.w, 3);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            const hx = v.dir === 'West' ? v.l / 2 - 2 : -v.l / 2;
            ctx.fillRect(hx, -v.w / 2 + 1, 2, 2);
            ctx.fillRect(hx, v.w / 2 - 3, 2, 2);
          }

          if (v.type === 'Ambulance') {
            const flash = Math.floor(Date.now() / 180) % 2 === 0;
            ctx.fillStyle = flash ? '#ef4444' : '#3b82f6';
            ctx.beginPath();
            ctx.arc(0, 0, 3, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      vehiclesRef.current = nextVehicles;
      if (onVehicleCountUpdate && frameRef.current % 15 === 0) {
        onVehicleCountUpdate(counts);
      }
    };

    const rafLoop = () => {
      draw();
      rafId = requestAnimationFrame(rafLoop);
    };
    let rafId = requestAnimationFrame(rafLoop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [running, density, signalState, emergencyLane, height, compact]);

  return <canvas ref={canvasRef} className="w-full block rounded-xl" style={{ height }} />;
}

// --- HELPER: LIVE AI CAMERA FEED WITH YOLO BOUNDING BOXES ---
function CameraFeedCanvas({ cameraDir, showBoxes, weatherId = 'day' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const boxes = [
      { id: 1, label: 'Car', conf: 96, x: 120, y: 60, w: 68, h: 42, speed: 1.4, color: '#3b82f6' },
      { id: 2, label: 'Bus', conf: 94, x: 290, y: 125, w: 128, h: 54, speed: 0.9, color: '#f59e0b' },
      { id: 3, label: 'Bike', conf: 91, x: 60, y: 195, w: 42, h: 28, speed: 2.1, color: '#06b6d4' },
      { id: 4, label: 'Truck', conf: 93, x: 420, y: 210, w: 112, h: 52, speed: 0.8, color: '#8b5cf6' },
      { id: 5, label: 'Ambulance', conf: 98, x: 210, y: 255, w: 86, h: 44, speed: 1.8, color: '#ef4444' }
    ];

    const resize = () => {
      const p = canvas.parentElement;
      if (p) {
        canvas.width = p.clientWidth;
        canvas.height = 310;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    let raf;
    const loop = () => {
      const w = canvas.width;
      const h = canvas.height;
      // Road surface
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      // Perspective lanes
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 2;
      ctx.setLineDash([16, 14]);
      for (let ly = 75; ly < h; ly += 75) {
        ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(w, ly); ctx.stroke();
      }
      ctx.setLineDash([]);

      // Update & render detected vehicles
      boxes.forEach((b) => {
        b.x += b.speed;
        if (b.x > w + 40) b.x = -b.w - 20;

        // Vehicle body
        ctx.fillStyle = b.color + 'cc';
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 6);
        ctx.fill();

        // Windshield
        ctx.fillStyle = '#0f172a88';
        ctx.fillRect(b.x + b.w - 18, b.y + 6, 12, b.h - 12);

        if (b.label === 'Ambulance') {
          const flash = Math.floor(Date.now() / 160) % 2 === 0;
          ctx.fillStyle = flash ? '#ef4444' : '#3b82f6';
          ctx.fillRect(b.x + 12, b.y - 3, 14, 5);
        }

        // YOLO Bounding Box
        if (showBoxes) {
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 2;
          ctx.strokeRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);

          const tag = `${b.label} ${b.conf}%`;
          ctx.font = 'bold 11px monospace';
          const tw = ctx.measureText(tag).width + 10;
          ctx.fillStyle = b.color;
          ctx.fillRect(b.x - 4, b.y - 22, tw, 18);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(tag, b.x + 1, b.y - 9);
        }
      });

      // Rain effect if selected
      if (weatherId === 'rain') {
        ctx.strokeStyle = 'rgba(148, 210, 255, 0.35)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 45; i++) {
          const rx = (Math.random() * w);
          const ry = (Math.random() * h);
          ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 6, ry + 14); ctx.stroke();
        }
      }

      // HUD Overlay
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(10, 10, 220, 26);
      ctx.fillStyle = '#22d3ee';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`CAM-${cameraDir.toUpperCase()} | YOLOv8n | 30 FPS`, 18, 27);

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [cameraDir, showBoxes, weatherId]);

  return <canvas ref={canvasRef} className="w-full block rounded-xl" style={{ height: 310 }} />;
}

// --- MAIN APPLICATION ---
export default function App() {
  const [activeTab, setActiveTab] = useState('landing');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [now, setNow] = useState(new Date());

  // Global Traffic & Signal State
  const [laneCounts, setLaneCounts] = useState({ North: 14, South: 9, East: 22, West: 11 });
  const [minGreen, setMinGreen] = useState(12);
  const [maxGreen, setMaxGreen] = useState(60);
  const [yellowDur, setYellowDur] = useState(4);
  const [autoMode, setAutoMode] = useState(true);
  const [activeDir, setActiveDir] = useState('East');
  const [phase, setPhase] = useState('GREEN'); // GREEN | YELLOW
  const [countdown, setCountdown] = useState(24);
  const [emergencyLane, setEmergencyLane] = useState(null);
  const [emergencyStage, setEmergencyStage] = useState('IDLE'); // IDLE | CLEARING | PRIORITY

  // Dashboard Real-time Data
  const [densitySeries, setDensitySeries] = useState([
    { time: '14:20', density: 42 },
    { time: '14:21', density: 48 },
    { time: '14:22', density: 56 },
    { time: '14:23', density: 61 },
    { time: '14:24', density: 53 },
    { time: '14:25', density: 64 }
  ]);
  const [events, setEvents] = useState([
    { id: 1, time: '14:25:12', type: 'SIGNAL', msg: 'East lane extended to 28s due to High density (22 vehicles).' },
    { id: 2, time: '14:24:05', type: 'DENSITY', msg: 'North approach crossed Medium threshold (14 vehicles).' },
    { id: 3, time: '14:21:40', type: 'EMERGENCY', msg: 'Ambulance cleared on South corridor. Normal cycle resumed.' }
  ]);

  // Live Camera & Upload State
  const [cameraDir, setCameraDir] = useState('North');
  const [showBoxes, setShowBoxes] = useState(true);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState(null);
  const [uploadedFileName, setUploadedFileName] = useState('');

  // Weather & Simulation State
  const [weatherId, setWeatherId] = useState('day');
  const [simRunning, setSimRunning] = useState(true);
  const [simDensity, setSimDensity] = useState(6);
  const [simScenario, setSimScenario] = useState('Normal');
  const [simCounts, setSimCounts] = useState({ North: 4, South: 3, East: 5, West: 2 });

  const logEvent = (type, msg) => {
    const t = new Date().toLocaleTimeString();
    setEvents((prev) => [{ id: Date.now() + Math.random(), time: t, type, msg }, ...prev.slice(0, 9)]);
  };

  // Clock Tick
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Calculate Dynamic Green Duration
  const calcGreenDuration = (count) => {
    if (count < 8) return minGreen;
    if (count <= 18) return Math.round((minGreen + maxGreen) / 2);
    return maxGreen;
  };

  // Signal Controller Timer Loop
  useEffect(() => {
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev > 1) return prev - 1;

        // If Emergency is CLEARING conflicting lanes -> switch to PRIORITY
        if (emergencyLane && emergencyStage === 'CLEARING') {
          setActiveDir(emergencyLane);
          setPhase('GREEN');
          setEmergencyStage('PRIORITY');
          logEvent('EMERGENCY', `All conflicting lanes RED. ${emergencyLane} lane granted GREEN priority for Ambulance.`);
          return 20;
        }

        // If Emergency PRIORITY finished -> clear emergency
        if (emergencyLane && emergencyStage === 'PRIORITY') {
          setEmergencyLane(null);
          setEmergencyStage('IDLE');
          logEvent('EMERGENCY', `Ambulance passed. Returning intersection to AI adaptive cycle.`);
        }

        if (!autoMode && !emergencyLane) return 15;

        if (phase === 'GREEN') {
          setPhase('YELLOW');
          return yellowDur;
        } else {
          const nextIdx = (DIRECTIONS.indexOf(activeDir) + 1) % DIRECTIONS.length;
          const nextDir = DIRECTIONS[nextIdx];
          setActiveDir(nextDir);
          setPhase('GREEN');
          const dur = calcGreenDuration(laneCounts[nextDir]);
          logEvent('SIGNAL', `${nextDir} lane GREEN for ${dur}s (${laneCounts[nextDir]} vehicles detected).`);
          return dur;
        }
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [phase, activeDir, autoMode, minGreen, maxGreen, yellowDur, laneCounts, emergencyLane, emergencyStage]);

  // Simulate live dashboard density & lane count fluctuations
  useEffect(() => {
    const t = setInterval(() => {
      setLaneCounts((prev) => ({
        North: Math.max(2, Math.min(30, prev.North + Math.floor(Math.random() * 5 - 2))),
        South: Math.max(2, Math.min(30, prev.South + Math.floor(Math.random() * 5 - 2))),
        East: Math.max(2, Math.min(30, prev.East + Math.floor(Math.random() * 5 - 2))),
        West: Math.max(2, Math.min(30, prev.West + Math.floor(Math.random() * 5 - 2)))
      }));
      setDensitySeries((prev) => {
        const label = new Date().toLocaleTimeString([], { minute: '2-digit', second: '2-digit' });
        const nextVal = Math.max(25, Math.min(92, (prev[prev.length - 1]?.density || 50) + Math.floor(Math.random() * 14 - 7)));
        return [...prev.slice(-11), { time: label, density: nextVal }];
      });
    }, 3000);
    return () => clearInterval(t);
  }, []);

  const triggerEmergency = (dir) => {
    setEmergencyLane(dir);
    if (activeDir === dir && phase === 'GREEN') {
      setEmergencyStage('PRIORITY');
      setCountdown(20);
      logEvent('EMERGENCY', `Ambulance detected on ${dir}. Extending existing GREEN phase safely.`);
    } else {
      setEmergencyStage('CLEARING');
      setPhase('YELLOW');
      setCountdown(yellowDur);
      logEvent('EMERGENCY', `ALERT: Ambulance detected on ${dir}! Clearing ${activeDir} with ${yellowDur}s Yellow phase first.`);
    }
  };

  const clearEmergency = () => {
    setEmergencyLane(null);
    setEmergencyStage('IDLE');
    logEvent('EMERGENCY', 'Manual emergency override cleared. Normal AI optimization resumed.');
  };

  const signalStateMap = useMemo(() => {
    const map = { North: 'RED', South: 'RED', East: 'RED', West: 'RED' };
    map[activeDir] = phase;
    return map;
  }, [activeDir, phase]);

  const totalVehicles = laneCounts.North + laneCounts.South + laneCounts.East + laneCounts.West;
  const vehiclePieData = useMemo(() => [
    { name: 'Cars', value: Math.round(totalVehicles * 0.48), color: VEHICLE_COLORS.Car },
    { name: 'Bikes', value: Math.round(totalVehicles * 0.28), color: VEHICLE_COLORS.Bike },
    { name: 'Buses', value: Math.round(totalVehicles * 0.10), color: VEHICLE_COLORS.Bus },
    { name: 'Trucks', value: Math.round(totalVehicles * 0.11), color: VEHICLE_COLORS.Truck },
    { name: 'Ambulances', value: emergencyLane ? 1 : 0, color: VEHICLE_COLORS.Ambulance }
  ], [totalVehicles, emergencyLane]);

  const handleVideoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadedVideoUrl) URL.revokeObjectURL(uploadedVideoUrl);
    setUploadedVideoUrl(URL.createObjectURL(file));
    setUploadedFileName(file.name);
    logEvent('DENSITY', `Local traffic video loaded: ${file.name} (Preview Mode).`);
  };

  const applyScenario = (name) => {
    setSimScenario(name);
    if (name === 'Normal') { setSimDensity(5); clearEmergency(); }
    if (name === 'Rush Hour') { setSimDensity(10); clearEmergency(); }
    if (name === 'Heavy West') {
      setSimDensity(8);
      setLaneCounts((p) => ({ ...p, West: 26, East: 6, North: 8, South: 7 }));
    }
    if (name === 'Emergency') {
      setSimDensity(7);
      triggerEmergency('West');
    }
  };

  const navItems = [
    { id: 'landing', label: 'Overview', icon: Globe },
    { id: 'dashboard', label: 'Main Dashboard', icon: LayoutDashboard },
    { id: 'monitoring', label: 'Live Monitoring', icon: Camera },
    { id: 'signals', label: 'Signal Control', icon: TrafficCone },
    { id: 'emergency', label: 'Emergency Priority', icon: Siren },
    { id: 'weather', label: 'Weather Robustness', icon: CloudRain },
    { id: 'analytics', label: 'Traffic Analytics', icon: BarChart3 },
    { id: 'simulation', label: 'Simulation Center', icon: Cpu }
  ];

  // --- LANDING PAGE ---
  if (activeTab === 'landing') {
    return (
      <div className="min-h-screen bg-[#050b14] text-slate-100 font-sans selection:bg-cyan-500/30">
        {/* Top Navbar */}
        <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#050b14]/85 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
                <TrafficCone className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="font-bold tracking-tight text-sm sm:text-base">ITMS</div>
                <div className="text-[10px] text-cyan-400 tracking-wider uppercase">Smart Traffic Control</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30">
                <Radio className="w-3 h-3 animate-pulse" /> SIMULATED DEMO MODE
              </span>
              <button
                onClick={() => setActiveTab('dashboard')}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-sm font-semibold transition shadow-lg shadow-blue-500/25 flex items-center gap-1.5"
              >
                Open Command Center <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-semibold mb-5">
              <Zap className="w-3.5 h-3.5" /> AI-Powered Smart Traffic Control
            </div>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight text-white">
              INTELLIGENT TRAFFIC <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-blue-400 to-emerald-400">MANAGEMENT SYSTEM</span>
            </h1>
            <p className="mt-4 text-lg text-slate-300 font-medium">
              Smarter Signals. Faster Roads. Safer Cities.
            </p>
            <p className="mt-3 text-slate-400 leading-relaxed max-w-xl">
              Replace rigid fixed-timer traffic signals with real-time computer vision, dynamic green-duration optimization, and safe emergency vehicle preemption.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <button
                onClick={() => setActiveTab('dashboard')}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold shadow-xl shadow-cyan-500/20 flex items-center gap-2 transition"
              >
                Get Started <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setActiveTab('simulation')}
                className="px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center gap-2 transition"
              >
                <Play className="w-4 h-4 text-emerald-400" /> Live Simulation
              </button>
            </div>
            <div className="mt-8 grid grid-cols-3 gap-4 pt-6 border-t border-slate-800/80">
              <div>
                <div className="text-2xl font-bold text-cyan-400">42%</div>
                <div className="text-xs text-slate-400">Lower Wait Time</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-emerald-400">96%</div>
                <div className="text-xs text-slate-400">AI Accuracy</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-red-400">&lt;4s</div>
                <div className="text-xs text-slate-400">Emergency Preempt</div>
              </div>
            </div>
          </div>

          <div className="relative rounded-2xl border border-cyan-500/30 bg-[#0b1220]/90 p-3 shadow-2xl shadow-cyan-950/50">
            <div className="flex items-center justify-between px-2 pb-2 text-xs text-slate-400">
              <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live 4-Way Smart Intersection Preview
              </span>
              <span className="font-mono text-cyan-300">{activeDir.toUpperCase()} : {phase} ({countdown}s)</span>
            </div>
            <IntersectionCanvas height={340} running={true} density={6} signalState={signalStateMap} emergencyLane={emergencyLane} />
          </div>
        </section>

        {/* Problem vs Solution */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid md:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-[#0b1220] border border-red-500/20 p-6">
            <div className="flex items-center gap-2 text-red-400 font-semibold mb-3">
              <AlertTriangle className="w-5 h-5" /> The Problem: Fixed-Timer Signals
            </div>
            <p className="text-slate-400 text-sm leading-relaxed">
              Traditional traffic lights run on static timers regardless of actual lane volume. Empty roads get green lights while packed lanes stall—causing severe congestion, wasted fuel, excess CO₂ emissions, and life-threatening delays for ambulances.
            </p>
          </div>
          <div className="rounded-2xl bg-[#0b1220] border border-emerald-500/20 p-6">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold mb-3">
              <CheckCircle2 className="w-5 h-5" /> Our Solution: AI-Adaptive ITMS
            </div>
            <p className="text-slate-400 text-sm leading-relaxed">
              YOLOv8 + OpenCV analyze intersection camera feeds in real time, estimating vehicle counts per class and lane density. Our dynamic signal engine adjusts green timings safely and grants instant priority to approaching emergency vehicles.
            </p>
          </div>
        </section>

        {/* How It Works Pipeline */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
          <h2 className="text-2xl font-bold mb-6 text-center">How the System Works</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { step: '01', title: 'Camera Input', desc: 'RTSP/CCTV feeds or uploaded traffic videos stream live frames.', icon: Video, col: 'text-blue-400' },
              { step: '02', title: 'YOLO & OpenCV', desc: 'Real-time vehicle detection & classification (Cars, Bikes, Buses, Trucks, Ambulances).', icon: Eye, col: 'text-cyan-400' },
              { step: '03', title: 'Density Engine', desc: 'Computes lane queue density & flags emergency vehicles immediately.', icon: Gauge, col: 'text-amber-400' },
              { step: '04', title: 'Signal Controller', desc: 'Dynamically updates N/S/E/W green timings with safe clearance.', icon: TrafficCone, col: 'text-emerald-400' }
            ].map((item) => (
              <div key={item.step} className="rounded-2xl bg-[#0b1220] border border-slate-800 p-5 hover:border-cyan-500/40 transition">
                <div className="flex items-center justify-between mb-3">
                  <item.icon className={`w-6 h-6 ${item.col}`} />
                  <span className="text-xs font-mono text-slate-500">STEP {item.step}</span>
                </div>
                <h3 className="font-semibold text-white mb-1">{item.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Tech Stack */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-16">
          <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-6 flex flex-col md:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-lg">Production-Ready Technology Stack</h3>
              <p className="text-xs text-slate-400">Architected for seamless hackathon demos and real smart-city deployment.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {['React', 'Vite', 'Tailwind CSS', 'Recharts', 'FastAPI', 'WebSockets', 'YOLOv8', 'OpenCV', 'MongoDB', 'SUMO'].map((t) => (
                <span key={t} className="px-3 py-1 rounded-full bg-slate-900 border border-slate-700 text-xs font-medium text-cyan-300">
                  {t}
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>
    );
  }

  // --- COMMAND CENTER SHELL (Views 2 - 8) ---
  return (
    <div className="min-h-screen bg-[#050b14] text-slate-100 flex font-sans">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/60 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-[#0b1220] border-r border-slate-800/80 flex flex-col transition-transform duration-200 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/80">
          <button onClick={() => setActiveTab('landing')} className="flex items-center gap-2.5 text-left">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
              <TrafficCone className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight">ITMS Control</div>
              <div className="text-[10px] text-cyan-400">Command Center</div>
            </div>
          </button>
          <button className="lg:hidden p-1 text-slate-400" onClick={() => setSidebarOpen(false)}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => { setActiveTab(item.id); setSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 ${item.id === 'emergency' && emergencyLane ? 'text-red-400 animate-pulse' : ''}`} />
                <span className="flex-1 text-left">{item.label}</span>
                {item.id === 'emergency' && emergencyLane && (
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800/80">
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-xs">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold mb-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              System Online
            </div>
            <div className="text-slate-400 text-[11px]">Active Mode: <span className="text-amber-400 font-medium">Simulated Demo</span></div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="h-16 bg-[#0b1220]/90 backdrop-blur border-b border-slate-800/80 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-lg bg-slate-800 text-slate-300">
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-bold text-base sm:text-lg tracking-tight">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30">
              <Info className="w-3 h-3" /> SIMULATED DEMO MODE
            </span>
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg text-cyan-300">
              <Clock className="w-3.5 h-3.5" /> {now.toLocaleTimeString()}
            </div>
          </div>
        </header>

        {/* Active Emergency Global Banner */}
        {emergencyLane && (
          <div className="bg-red-500/20 border-b border-red-500/50 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2 text-red-200 font-semibold">
              <Siren className="w-5 h-5 text-red-400 animate-bounce" />
              EMERGENCY OVERRIDE ACTIVE: Ambulance detected on <span className="underline">{emergencyLane}</span> corridor ({emergencyStage})
            </div>
            <button onClick={clearEmergency} className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold">
              Clear Override
            </button>
          </div>
        )}

        {/* Dynamic Page Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* 2. MAIN DASHBOARD */}
          {activeTab === 'dashboard' && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                {[
                  { label: 'Total Vehicles', val: totalVehicles * 24, sub: '+12% vs avg', icon: Car, col: 'text-blue-400' },
                  { label: 'Active Junctions', val: '12 / 12', sub: 'All online', icon: Network, col: 'text-cyan-400' },
                  { label: 'Congestion Level', val: totalVehicles > 55 ? 'HIGH' : totalVehicles > 35 ? 'MED' : 'LOW', sub: 'AI monitored', icon: Activity, col: totalVehicles > 55 ? 'text-red-400' : 'text-amber-400' },
                  { label: 'Avg Wait Time', val: '26.4s', sub: '-42% vs fixed', icon: Timer, col: 'text-emerald-400' },
                  { label: 'Emergencies', val: emergencyLane ? '1 ACTIVE' : '0', sub: 'Priority ready', icon: Siren, col: emergencyLane ? 'text-red-400' : 'text-slate-300' },
                  { label: 'Traffic Efficiency', val: '93.2%', sub: '+18% boost', icon: TrendingDown, col: 'text-emerald-400' }
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-2xl bg-[#0b1220] border border-slate-800 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] text-slate-400 font-medium">{kpi.label}</span>
                      <kpi.icon className={`w-4 h-4 ${kpi.col}`} />
                    </div>
                    <div className={`text-xl font-bold ${kpi.col}`}>{kpi.val}</div>
                    <div className="text-[10px] text-slate-500 mt-1">{kpi.sub}</div>
                  </div>
                ))}
              </div>

              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 rounded-2xl bg-[#0b1220] border border-slate-800 p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-semibold text-sm">Real-Time Traffic Density (%)</h2>
                    <span className="text-[11px] text-cyan-400 font-mono">Updated every 3s (Simulated)</span>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={densitySeries}>
                        <defs>
                          <linearGradient id="densGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                        <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 8 }} />
                        <Area type="monotone" dataKey="density" stroke="#06b6d4" fillOpacity={1} fill="url(#densGrad)" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-5">
                  <h2 className="font-semibold text-sm mb-4">Vehicle Distribution</h2>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={vehiclePieData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3}>
                          {vehiclePieData.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 8 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-wrap justify-center gap-3 mt-1">
                    {vehiclePieData.map((d) => (
                      <div key={d.name} className="flex items-center gap-1.5 text-[11px] text-slate-300">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} /> {d.name}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-5">
                <h2 className="font-semibold text-sm mb-3">Recent System Events</h2>
                <div className="space-y-2">
                  {events.map((ev) => (
                    <div key={ev.id} className="flex items-start gap-3 text-xs p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
                      <span className="font-mono text-slate-500 shrink-0">{ev.time}</span>
                      <span className={`px-2 py-0.5 rounded font-semibold text-[10px] shrink-0 ${
                        ev.type === 'EMERGENCY' ? 'bg-red-500/20 text-red-400' : ev.type === 'SIGNAL' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-cyan-500/20 text-cyan-400'
                      }`}>{ev.type}</span>
                      <span className="text-slate-300">{ev.msg}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* 3. LIVE TRAFFIC MONITORING */}
          {activeTab === 'monitoring' && (
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      {DIRECTIONS.map((d) => (
                        <button
                          key={d}
                          onClick={() => { setCameraDir(d); setUploadedVideoUrl(null); }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                            cameraDir === d && !uploadedVideoUrl ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          Cam {d[0]}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setShowBoxes((b) => !b)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                          showBoxes ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {showBoxes ? 'Bounding Boxes: ON' : 'Bounding Boxes: OFF'}
                      </button>
                      <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" /> Upload Video
                        <input type="file" accept="video/*" className="hidden" onChange={handleVideoUpload} />
                      </label>
                    </div>
                  </div>

                  {uploadedVideoUrl ? (
                    <div className="relative rounded-xl overflow-hidden bg-black">
                      <video src={uploadedVideoUrl} controls autoPlay loop className="w-full max-h-[310px] object-contain" />
                      <div className="p-2 bg-slate-900/90 text-xs text-amber-300 flex items-center justify-between">
                        <span>Local Video Preview: {uploadedFileName} (Connect FastAPI + YOLOv8 backend for live inference)</span>
                        <button onClick={() => setUploadedVideoUrl(null)} className="text-slate-400 hover:text-white">Reset Demo</button>
                      </div>
                    </div>
                  ) : (
                    <CameraFeedCanvas cameraDir={cameraDir} showBoxes={showBoxes} weatherId={weatherId} />
                  )}
                </div>

                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 flex items-center gap-2">
                  <Info className="w-4 h-4 shrink-0" />
                  <span><strong>Transparency Notice:</strong> This preview runs simulated YOLO bounding boxes in the browser. Upload a video to preview local footage, or link <code>POST /api/traffic/detect</code> for real PyTorch/YOLOv8 inference.</span>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-5 space-y-4">
                <h2 className="font-semibold text-sm flex items-center gap-2"><Eye className="w-4 h-4 text-cyan-400" /> Live Detection Metrics</h2>
                <div className="space-y-3">
                  {[
                    { cls: 'Cars', count: 14, conf: 96, col: 'bg-blue-500' },
                    { cls: 'Bikes', count: 9, conf: 91, col: 'bg-cyan-500' },
                    { cls: 'Buses', count: 3, conf: 94, col: 'bg-amber-500' },
                    { cls: 'Trucks', count: 2, conf: 93, col: 'bg-violet-500' },
                    { cls: 'Ambulances', count: emergencyLane ? 1 : 0, conf: 98, col: 'bg-red-500' }
                  ].map((item) => (
                    <div key={item.cls} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-300">{item.cls}</span>
                        <span className="font-mono text-slate-400">{item.count} detected · {item.conf}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div className={`h-full ${item.col}`} style={{ width: `${Math.min(100, item.count * 6)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="pt-4 border-t border-slate-800 grid grid-cols-2 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-slate-900">
                    <div className="text-lg font-bold text-cyan-400">94.4%</div>
                    <div className="text-[10px] text-slate-400">Avg Confidence</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900">
                    <div className="text-lg font-bold text-emerald-400">MEDIUM</div>
                    <div className="text-[10px] text-slate-400">Road Density</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 4. SMART TRAFFIC SIGNAL CONTROL */}
          {activeTab === 'signals' && (
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 grid sm:grid-cols-2 gap-4">
                {DIRECTIONS.map((dir) => {
                  const st = signalStateMap[dir];
                  const isActive = activeDir === dir;
                  const count = laneCounts[dir];
                  const densityTag = count < 8 ? 'LOW' : count <= 18 ? 'MEDIUM' : 'HIGH';
                  return (
                    <div key={dir} className={`rounded-2xl p-5 border transition ${isActive ? 'bg-[#0b1220] border-cyan-500/60 shadow-lg shadow-cyan-500/10' : 'bg-[#0b1220] border-slate-800'}`}>
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <div className="font-bold text-lg">{dir} Road</div>
                          <div className="text-xs text-slate-400">{count} vehicles · <span className={densityTag === 'HIGH' ? 'text-red-400' : densityTag === 'MEDIUM' ? 'text-amber-400' : 'text-emerald-400'}>{densityTag}</span></div>
                        </div>
                        <div className="flex flex-col gap-1.5 bg-slate-950 p-2 rounded-xl border border-slate-800">
                          <span className={`w-4 h-4 rounded-full ${st === 'RED' ? 'bg-red-500 shadow-[0_0_12px_#ef4444]' : 'bg-red-950'}`} />
                          <span className={`w-4 h-4 rounded-full ${st === 'YELLOW' ? 'bg-amber-400 shadow-[0_0_12px_#f59e0b]' : 'bg-amber-950'}`} />
                          <span className={`w-4 h-4 rounded-full ${st === 'GREEN' ? 'bg-emerald-500 shadow-[0_0_12px_#10b981]' : 'bg-emerald-950'}`} />
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${st === 'GREEN' ? 'bg-emerald-500/20 text-emerald-400' : st === 'YELLOW' ? 'bg-amber-500/20 text-amber-400' : 'bg-red-500/20 text-red-400'}`}>
                          {st} {isActive && emergencyLane === dir ? '· PRIORITY' : ''}
                        </span>
                        <span className="font-mono text-2xl font-bold text-white">
                          {isActive ? `${countdown}s` : '--'}
                        </span>
                      </div>
                      {!autoMode && (
                        <button
                          onClick={() => { setActiveDir(dir); setPhase('GREEN'); setCountdown(calcGreenDuration(count)); }}
                          className="mt-3 w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-cyan-300"
                        >
                          Force Green Override
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-5 space-y-5">
                <h2 className="font-semibold text-sm flex items-center gap-2"><Sliders className="w-4 h-4 text-cyan-400" /> Signal Algorithm Config</h2>
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-xs font-medium">Auto AI Adaptive Mode</span>
                  <button
                    onClick={() => setAutoMode((m) => !m)}
                    className={`px-3 py-1 rounded-full text-xs font-bold ${autoMode ? 'bg-emerald-500 text-slate-950' : 'bg-slate-700 text-slate-300'}`}
                  >
                    {autoMode ? 'AUTO ON' : 'MANUAL'}
                  </button>
                </div>
                <div className="space-y-4 text-xs">
                  <div>
                    <div className="flex justify-between mb-1"><span>Min Green Duration</span><span className="font-mono text-cyan-400">{minGreen}s</span></div>
                    <input type="range" min={10} max={30} value={minGreen} onChange={(e) => setMinGreen(Number(e.target.value))} className="w-full accent-cyan-500" />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1"><span>Max Green Duration</span><span className="font-mono text-cyan-400">{maxGreen}s</span></div>
                    <input type="range" min={30} max={90} value={maxGreen} onChange={(e) => setMaxGreen(Number(e.target.value))} className="w-full accent-cyan-500" />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1"><span>Yellow Clearance</span><span className="font-mono text-amber-400">{yellowDur}s</span></div>
                    <input type="range" min={3} max={6} value={yellowDur} onChange={(e) => setYellowDur(Number(e.target.value))} className="w-full accent-amber-500" />
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 text-[11px] text-slate-400 space-y-1">
                  <div><strong className="text-emerald-400">Low (&lt;8):</strong> {minGreen}s green</div>
                  <div><strong className="text-amber-400">Medium (8-18):</strong> {Math.round((minGreen + maxGreen) / 2)}s green</div>
                  <div><strong className="text-red-400">High (&gt;18):</strong> {maxGreen}s green</div>
                </div>
              </div>
            </div>
          )}

          {/* 5. EMERGENCY VEHICLE PRIORITY */}
          {activeTab === 'emergency' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-[#0b1220] border border-red-500/30 p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                  <div>
                    <h2 className="text-lg font-bold flex items-center gap-2 text-red-400"><ShieldAlert className="w-5 h-5" /> Emergency Preemption Console</h2>
                    <p className="text-xs text-slate-400 mt-1">Safe clearance sequence: Conflicting active lanes switch to YELLOW ({yellowDur}s) → RED before the ambulance lane turns GREEN.</p>
                  </div>
                  <div className={`px-4 py-2 rounded-xl font-bold text-sm border ${emergencyLane ? 'bg-red-500/20 text-red-300 border-red-500/40 animate-pulse' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'}`}>
                    {emergencyLane ? `ACTIVE: ${emergencyLane.toUpperCase()} (${emergencyStage})` : 'ALL CORRIDORS CLEAR'}
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {DIRECTIONS.map((dir) => (
                    <button
                      key={dir}
                      onClick={() => triggerEmergency(dir)}
                      className="p-4 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-left transition group"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <Siren className="w-5 h-5 text-red-400 group-hover:scale-110 transition" />
                        <span className="text-[10px] font-mono text-red-300">SIMULATE</span>
                      </div>
                      <div className="font-bold text-white">Ambulance: {dir}</div>
                      <div className="text-[11px] text-slate-400">Trigger safe priority override</div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-4">
                <IntersectionCanvas height={320} running={true} density={5} signalState={signalStateMap} emergencyLane={emergencyLane} />
              </div>
            </div>
          )}

          {/* 6. WEATHER CONDITIONS */}
          {activeTab === 'weather' && (
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 rounded-2xl bg-[#0b1220] border border-slate-800 p-4 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {Object.values(WEATHER_SCENARIOS).map((w) => {
                    const Icon = w.icon;
                    return (
                      <button
                        key={w.id}
                        onClick={() => setWeatherId(w.id)}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border transition ${
                          weatherId === w.id ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' : 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-4 h-4" /> {w.label}
                      </button>
                    );
                  })}
                </div>
                <div className="relative rounded-xl overflow-hidden border border-slate-800">
                  <CameraFeedCanvas cameraDir="North" showBoxes={true} weatherId={weatherId} />
                  <div className={`absolute inset-0 pointer-events-none transition-all duration-300 ${WEATHER_SCENARIOS[weatherId].overlay}`} />
                </div>
              </div>

              <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-5 space-y-4">
                <h2 className="font-bold text-base">{WEATHER_SCENARIOS[weatherId].label}</h2>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-slate-900">
                    <div className="text-xl font-bold text-cyan-400">{WEATHER_SCENARIOS[weatherId].confidence}%</div>
                    <div className="text-[10px] text-slate-400">Model Confidence</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900">
                    <div className="text-xl font-bold text-emerald-400">{WEATHER_SCENARIOS[weatherId].visibility}</div>
                    <div className="text-[10px] text-slate-400">Road Visibility</div>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-cyan-300 mb-1">Image Augmentation Pipeline</div>
                  <p className="text-xs text-slate-300 bg-slate-900 p-3 rounded-xl border border-slate-800">
                    {WEATHER_SCENARIOS[weatherId].augmentation}
                  </p>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{WEATHER_SCENARIOS[weatherId].desc}</p>
              </div>
            </div>
          )}

          {/* 7. TRAFFIC ANALYTICS */}
          {activeTab === 'analytics' && (
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-5">
                <h2 className="font-semibold text-sm mb-4">Congestion Comparison: Fixed Timer vs AI-Optimized (Avg Wait sec)</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={HOURLY_DATA}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="hour" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} />
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 8 }} />
                      <Legend />
                      <Bar dataKey="waitFixed" name="Fixed Timer (s)" fill="#ef4444" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="waitAI" name="AI Optimized (s)" fill="#10b981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-5">
                <h2 className="font-semibold text-sm mb-4">Hourly Vehicle Volume</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={HOURLY_DATA}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="hour" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} />
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 8 }} />
                      <Bar dataKey="count" name="Vehicles" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-2 rounded-2xl bg-[#0b1220] border border-slate-800 p-5">
                <h2 className="font-semibold text-sm mb-4">Daily Traffic & Efficiency Trends</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={DAILY_TRENDS}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="day" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} />
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 8 }} />
                      <Legend />
                      <Line type="monotone" dataKey="vehicles" name="Total Vehicles" stroke="#06b6d4" strokeWidth={2.5} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* 8. SIMULATION CENTER */}
          {activeTab === 'simulation' && (
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2">
                      <button onClick={() => setSimRunning((r) => !r)} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5">
                        {simRunning ? <><Pause className="w-3.5 h-3.5" /> Pause</> : <><Play className="w-3.5 h-3.5" /> Start</>}
                      </button>
                      <button onClick={() => { setSimScenario('Normal'); setSimDensity(5); clearEmergency(); }} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5" /> Reset
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['Normal', 'Rush Hour', 'Heavy West', 'Emergency'].map((sc) => (
                        <button
                          key={sc}
                          onClick={() => applyScenario(sc)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${simScenario === sc ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' : 'bg-slate-900 text-slate-400 border-slate-800'}`}
                        >
                          {sc}
                        </button>
                      ))}
                    </div>
                  </div>
                  <IntersectionCanvas
                    height={360}
                    running={simRunning}
                    density={simDensity}
                    signalState={signalStateMap}
                    emergencyLane={emergencyLane}
                    onVehicleCountUpdate={setSimCounts}
                  />
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                      <span className="text-slate-400 whitespace-nowrap">Vehicle Density:</span>
                      <input type="range" min={1} max={10} value={simDensity} onChange={(e) => setSimDensity(Number(e.target.value))} className="w-full accent-cyan-500" />
                      <span className="font-mono text-cyan-400 font-bold">{simDensity}/10</span>
                    </div>
                    <div className="flex gap-3 font-mono text-slate-300">
                      <span>N:{simCounts.North}</span>
                      <span>E:{simCounts.East}</span>
                      <span>S:{simCounts.South}</span>
                      <span>W:{simCounts.West}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0b1220] border border-slate-800 p-5 space-y-4">
                <h2 className="font-semibold text-sm flex items-center gap-2"><Server className="w-4 h-4 text-cyan-400" /> FastAPI & SUMO Architecture</h2>
                <div className="text-[11px] text-emerald-400 flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 rounded-lg">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  WebSocket Stream Ready (Simulated locally)
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {API_ENDPOINTS.map((ep) => (
                    <div key={ep.path} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px]">
                      <div className="flex items-center gap-2 font-mono">
                        <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${ep.method === 'GET' ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                          {ep.method}
                        </span>
                        <span className="text-slate-200">{ep.path}</span>
                      </div>
                      <div className="text-slate-400 mt-1">{ep.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}