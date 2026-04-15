import React, { useEffect, useRef, useState } from 'react';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  is_lava?: boolean;
}

interface RacePlayer {
  id: string;
  username: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  isGrounded: boolean;
  winner: boolean;
  dead: boolean;
}

interface PlatformerCanvasProps {
  username: string;
}

export default function PlatformerCanvas({ username }: PlatformerCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<number | null>(null);

  const playersRef = useRef<Record<string, RacePlayer>>({});
  const mapRef = useRef<Rect[]>([]);
  const finishXRef = useRef<number>(10000);
  const gameOverRef = useRef<boolean>(false);
  const [status, setStatus] = useState('Connecting...');
  const [level, setLevel] = useState(1);
  const [champion, setChampion] = useState('');

  const sendRestart = () => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'race_restart' }));
      setStatus('Respawning...');
    }
  };

  // Input state
  const keys = useRef<{ [key: string]: boolean }>({});

  useEffect(() => {
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;

      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const defaultWsUrl = `${wsProtocol}//${window.location.hostname}:8080/ws/race?id=${encodeURIComponent(username)}`;
      const wsUrl = import.meta.env.VITE_WS_URL ? (import.meta.env.VITE_WS_URL + '/race?id=' + encodeURIComponent(username)) : defaultWsUrl;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setStatus('Connected');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'race_update') {
            playersRef.current = data.players || {};
            mapRef.current = data.map || [];
            finishXRef.current = data.finishX || 10000;
            gameOverRef.current = data.over || false;
            if (data.level) setLevel(data.level);
            if (data.winner) setChampion(data.winner);
          }
        } catch (e) {
          console.error(e);
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        setStatus('Disconnected');
        reconnectRef.current = window.setTimeout(connect, 1000);
      };

      ws.onerror = () => { ws.close(); };
    };

    connect();

    // Input tracking
    const handleKeyDown = (e: KeyboardEvent) => { keys.current[e.code] = true; };
    const handleKeyUp = (e: KeyboardEvent) => { keys.current[e.code] = false; };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Send input loop @ 60fps
    const sendInputInterval = setInterval(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        const left = keys.current['ArrowLeft'] || keys.current['KeyA'] || false;
        const right = keys.current['ArrowRight'] || keys.current['KeyD'] || false;
        const jump = keys.current['ArrowUp'] || keys.current['KeyW'] || keys.current['Space'] || false;
        
        ws.send(JSON.stringify({ type: 'race_input', left, right, jump }));
      }
    }, 1000 / 60);

    // Render loop
    let animationFrameId: number;
    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const parent = canvas.parentElement;
      if (parent) {
        const width = Math.max(1, parent.clientWidth);
        const height = Math.max(1, parent.clientHeight);

        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
      }

      // Clear Screen
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Camera logic (center on local player)
      const myPlayer = playersRef.current[username];
      let cameraX = 0;
      let cameraY = 300 - canvas.height / 2; // Default vertical anchoring
      
      if (myPlayer && !myPlayer.dead) {
        cameraX = myPlayer.x - canvas.width / 4; // Keep player towards left of screen
        
        // Smooth camera Y tracking
        const targetCamY = myPlayer.y - canvas.height / 2;
        cameraY += (targetCamY - cameraY) * 0.1;
      }

      ctx.save();
      ctx.translate(-cameraX, -cameraY);

      // Draw Grid (background)
      ctx.strokeStyle = '#18181b'; 
      ctx.lineWidth = 1;
      const gridSize = 100;
      const startX = Math.floor(cameraX / gridSize) * gridSize;
      const startY = Math.floor(cameraY / gridSize) * gridSize;
      for (let x = startX; x < cameraX + canvas.width; x += gridSize) {
        ctx.beginPath(); ctx.moveTo(x, cameraY); ctx.lineTo(x, cameraY + canvas.height); ctx.stroke();
      }
      for (let y = startY; y < cameraY + canvas.height; y += gridSize) {
        ctx.beginPath(); ctx.moveTo(cameraX, y); ctx.lineTo(cameraX + canvas.width, y); ctx.stroke();
      }

      // Draw Map Blocks
      for (const block of mapRef.current) {
        ctx.fillStyle = block.color;
        ctx.fillRect(block.x, block.y, block.width, block.height);
        
        ctx.strokeStyle = '#27272a';
        ctx.lineWidth = 2;
        ctx.strokeRect(block.x, block.y, block.width, block.height);

        // Lava effect
        if (block.is_lava) {
          ctx.fillStyle = `rgba(239, 68, 68, ${0.5 + Math.sin(Date.now() / 200) * 0.3})`;
          ctx.fillRect(block.x, block.y, block.width, 10);
        }
      }

      // Draw Finish Line
      ctx.fillStyle = '#10b981';
      ctx.globalAlpha = 0.5;
      ctx.fillRect(finishXRef.current, -1000, 100, 3000);
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = '#ffffff';
      ctx.font = '24px font-extrabold sans-serif';
      ctx.fillText("FINISH LINE", finishXRef.current + 20, cameraY + 100);

      // Draw Players
      const pSize = 30;
      for (const id in playersRef.current) {
        const p = playersRef.current[id];
        if (p.dead) continue;

        ctx.fillStyle = p.color;
        
        // Slight squish effect based on vertical velocity
        const squishX = p.isGrounded ? 1.1 : 0.9;
        const squishY = p.isGrounded ? 0.9 : 1.1;

        ctx.save();
        ctx.translate(p.x + pSize/2, p.y + pSize); // bottom center 
        ctx.scale(squishX, squishY);
        
        // Drop shadow
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.fillRect(-pSize/2, -pSize, pSize, pSize);
        ctx.shadowBlur = 0;

        // Eyes
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fillRect(-pSize/2 + 5 + (p.vx > 0 ? 5 : p.vx < 0 ? -5 : 0), -pSize + 5, 6, 8);
        ctx.fillRect(pSize/2 - 11 + (p.vx > 0 ? 5 : p.vx < 0 ? -5 : 0), -pSize + 5, 6, 8);
        
        ctx.restore();

        // Player Name Tag
        ctx.fillStyle = '#ffffff';
        ctx.font = '12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.username, p.x + pSize/2, p.y - 12);
        
        if (p.winner) {
          ctx.fillText("👑", p.x + pSize/2, p.y - 25);
        }
      }

      ctx.restore();

      animationFrameId = requestAnimationFrame(render);
    };
    render();

    return () => {
      cancelled = true;
      if (reconnectRef.current !== null) {
        window.clearTimeout(reconnectRef.current);
        reconnectRef.current = null;
      }
      wsRef.current?.close();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      clearInterval(sendInputInterval);
      cancelAnimationFrame(animationFrameId);
    };
  }, [username]);

  return (
    <div className="absolute inset-0 overflow-hidden cursor-crosshair">
      <div className="absolute top-4 left-0 right-0 flex justify-center z-10 pointer-events-none">
        <div className="bg-zinc-950/80 backdrop-blur-xl border border-zinc-800 px-6 py-2 rounded-full shadow-[0_0_20px_rgba(0,0,0,0.5)]">
          <h2 className="text-xl font-bold text-white tracking-widest uppercase">
            Realm <span className="text-blue-400">{level}</span> <span className="text-zinc-600 mx-1">/</span> 10
          </h2>
        </div>
      </div>
      <div className="absolute top-4 left-4 z-10 bg-zinc-900/80 backdrop-blur px-3 py-1.5 rounded-md border border-zinc-800 text-xs font-mono text-zinc-300 flex items-center gap-2">
        <div className={`w-2 h-2 rounded-full ${status === 'Connected' ? 'bg-green-500' : 'bg-red-500'}`}></div>
        {status}
      </div>
      <div className="absolute bottom-4 left-4 z-10 text-zinc-500 text-sm font-mono flex items-center gap-4">
        <span>Arrow Keys or WASD to run</span>
        <span className="w-1 h-1 bg-zinc-700 rounded-full"></span>
        <span>UP/W/SPACE to jump</span>
        <span className="w-1 h-1 bg-zinc-700 rounded-full"></span>
        <span className="text-rose-500/80">Avoid lava blocks</span>
      </div>
      
      {playersRef.current[username]?.dead && !gameOverRef.current && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-red-950/80 backdrop-blur-sm pointer-events-auto">
          <div className="text-center">
            <h1 className="text-5xl font-black text-rose-500 mb-6 drop-shadow-[0_0_15px_rgba(244,63,94,0.5)] tracking-tight">INCINERATED IN LAVA</h1>
            <button 
              onClick={sendRestart}
              className="bg-white text-rose-600 hover:bg-rose-100 font-bold px-8 py-3 rounded-xl transition-all shadow-[0_0_20px_rgba(244,63,94,0.3)] hover:scale-105 active:scale-95"
            >
              RESPAWN
            </button>
          </div>
        </div>
      )}

      {gameOverRef.current && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/80 backdrop-blur-md pointer-events-none">
          <h1 className="text-7xl font-black text-transparent bg-clip-text bg-gradient-to-br from-yellow-300 via-amber-400 to-orange-500 mb-6 drop-shadow-[0_0_30px_rgba(251,191,36,0.5)] tracking-tighter uppercase animate-bounce">
            CROWNED CHAMPION
          </h1>
          <p className="text-3xl text-white font-bold bg-white/10 px-8 py-3 rounded-2xl border border-white/20">
            {champion} conquered all 10 realms!
          </p>
        </div>
      )}
      
      <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />
    </div>
  );
}
