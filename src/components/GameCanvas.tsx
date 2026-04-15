import React, { useEffect, useRef, useState } from 'react';

interface Position {
  x: number;
  y: number;
}

interface Player {
  id: string;
  username: string;
  segments: Position[];
  color: string;
  score: number;
}

interface FoodItem {
  id: string;
  pos: Position;
  color: string;
  value: number;
}

interface GameCanvasProps {
  username: string;
}

export default function GameCanvas({ username }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<number | null>(null);
  const playersRef = useRef<Record<string, Player>>({});
  const foodRef = useRef<FoodItem[]>([]);
  const targetAngle = useRef<number>(0);
  const [status, setStatus] = useState('Connecting...');
  const [score, setScore] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;

      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const defaultWsUrl = `${wsProtocol}//${window.location.hostname}:8080/ws/slither?id=${encodeURIComponent(username)}`;
      const wsUrl = import.meta.env.VITE_WS_URL || defaultWsUrl;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setStatus('Connected');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'state_update') {
            playersRef.current = data.players || {};
            foodRef.current = data.food || [];
            
            const me = data.players?.[username];
            if (me) {
              setScore(me.score);
            }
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
    const handleMouseMove = (e: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      targetAngle.current = Math.atan2(mouseY - centerY, mouseX - centerX);
    };

    window.addEventListener('mousemove', handleMouseMove);

    // Send input loop (30 FPS to match server)
    const sendInputInterval = setInterval(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'steer', angle: targetAngle.current }));
      }
    }, 1000 / 30);

    // Render loop
    let animationFrameId: number;
    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Resize canvas to match container
      const parent = canvas.parentElement;
      if (parent) {
        const width = Math.max(1, parent.clientWidth);
        const height = Math.max(1, parent.clientHeight);

        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
      }

      // Clear
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Camera logic (center on local player)
      const myPlayer = playersRef.current[username];
      let cameraX = 0;
      let cameraY = 0;
      if (myPlayer && myPlayer.segments && myPlayer.segments.length > 0) {
        cameraX = myPlayer.segments[0].x - canvas.width / 2;
        cameraY = myPlayer.segments[0].y - canvas.height / 2;
      }

      ctx.save();
      ctx.translate(-cameraX, -cameraY);

      // Draw grid
      ctx.strokeStyle = '#27272a'; // zinc-800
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

      // Draw map bounds
      ctx.strokeStyle = '#ef4444'; // Red bounds
      ctx.lineWidth = 5;
      ctx.strokeRect(0, 0, 2000, 2000); 

      // Draw food
      const food = foodRef.current;
      for (const f of food) {
        ctx.beginPath();
        ctx.arc(f.pos.x, f.pos.y, 6 + (f.value * 2), 0, Math.PI * 2);
        ctx.fillStyle = f.color;
        ctx.fill();
        ctx.shadowBlur = 10;
        ctx.shadowColor = f.color;
      }
      ctx.shadowBlur = 0;

      // Draw players
      const players = { ...playersRef.current };

      for (const id in players) {
        const p = players[id];
        if (!p.segments || p.segments.length === 0) continue;

        // Draw segments from tail to head
        for (let i = p.segments.length - 1; i >= 0; i--) {
          const seg = p.segments[i];
          const isHead = i === 0;
          
          // Draw shadow
          ctx.beginPath();
          ctx.arc(seg.x, seg.y + 5, 15, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          ctx.fill();

          // Draw circle
          ctx.beginPath();
          ctx.arc(seg.x, seg.y, 15, 0, Math.PI * 2);
          ctx.fillStyle = p.color || '#3b82f6';
          ctx.fill();
          
          if (isHead) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Draw username above head
            ctx.fillStyle = '#ffffff';
            ctx.font = '12px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(p.username, seg.x, seg.y - 25);
          }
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
      window.removeEventListener('mousemove', handleMouseMove);
      clearInterval(sendInputInterval);
      cancelAnimationFrame(animationFrameId);
    };
  }, [username]);

  return (
    <div className="absolute inset-0 overflow-hidden cursor-crosshair">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.12),_transparent_40%),linear-gradient(to_bottom,#0f172a_0%,#09090b_30%,#09090b_100%)]" />
      <div className="absolute top-4 left-4 z-10 bg-zinc-900/80 backdrop-blur px-3 py-1.5 rounded-md border border-zinc-800 text-xs font-mono text-zinc-300 flex items-center gap-2">
        <div className={`w-2 h-2 rounded-full ${status === 'Connected' ? 'bg-green-500' : 'bg-red-500'}`}></div>
        {status}
        <div className="ml-2 pl-2 border-l border-zinc-700">Score: {score}</div>
      </div>
      <div className="absolute bottom-4 left-4 z-10 text-zinc-500 text-sm font-mono">
        Move mouse to steer your snake
      </div>
      <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />
    </div>
  );
}
