import React, { useEffect, useRef, useState } from 'react';

interface Player {
  id: string;
  username: string;
  pos: { x: number; y: number };
  color: string;
}

interface GameCanvasProps {
  username: string;
}

export default function GameCanvas({ username }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<number | null>(null);
  const playersRef = useRef<Record<string, Player>>({});
  const localPlayerRef = useRef<Player | null>(null);
  const [status, setStatus] = useState('Connecting...');

  // Input state
  const keys = useRef<{ [key: string]: boolean }>({});

  useEffect(() => {
    let cancelled = false;

    const ensureLocalPlayer = () => {
      if (localPlayerRef.current) {
        return localPlayerRef.current;
      }

      const canvas = canvasRef.current;
      const width = canvas?.parentElement?.clientWidth ?? window.innerWidth;
      const height = canvas?.parentElement?.clientHeight ?? window.innerHeight;

      localPlayerRef.current = {
        id: username,
        username,
        pos: { x: width / 2, y: height / 2 },
        color: '#3b82f6',
      };

      return localPlayerRef.current;
    };

    const connect = () => {
      if (cancelled) {
        return;
      }

      // Connect WebSocket
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const defaultWsUrl = `${wsProtocol}//${window.location.host}/ws?id=${encodeURIComponent(username)}`;
      const wsUrl = import.meta.env.VITE_WS_URL || defaultWsUrl;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setStatus('Connected');
        ensureLocalPlayer();
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'state_update') {
            // Interpolation could be added here, but for simplicity we snap
            playersRef.current = data.players;

            const serverPlayer = data.players?.[username];
            if (serverPlayer) {
              localPlayerRef.current = {
                id: serverPlayer.id,
                username: serverPlayer.username,
                pos: { x: serverPlayer.pos.x, y: serverPlayer.pos.y },
                color: serverPlayer.color || '#3b82f6',
              };
            }
          }
        } catch (e) {
          console.error(e);
        }
      };

      ws.onclose = () => {
        if (cancelled) {
          return;
        }

        setStatus('Disconnected');
        reconnectRef.current = window.setTimeout(connect, 1000);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    // Input handling
    const handleKeyDown = (e: KeyboardEvent) => { keys.current[e.key] = true; };
    const handleKeyUp = (e: KeyboardEvent) => { keys.current[e.key] = false; };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Game Loop (Client side prediction / input sending)
    const speed = 5;
    const sendInputInterval = setInterval(() => {
      const ws = wsRef.current;
      const localPlayer = ensureLocalPlayer();
      if (ws && ws.readyState === WebSocket.OPEN) {
        let dx = 0;
        let dy = 0;
        if (keys.current['ArrowUp'] || keys.current['w']) dy -= speed;
        if (keys.current['ArrowDown'] || keys.current['s']) dy += speed;
        if (keys.current['ArrowLeft'] || keys.current['a']) dx -= speed;
        if (keys.current['ArrowRight'] || keys.current['d']) dx += speed;

        if (dx !== 0 || dy !== 0) {
          ws.send(JSON.stringify({ type: 'move', dx, dy }));

          localPlayer.pos.x += dx;
          localPlayer.pos.y += dy;
          
          // Client-side prediction
          if (playersRef.current[username]) {
            playersRef.current[username].pos.x += dx;
            playersRef.current[username].pos.y += dy;
          }
        }
      }
    }, 1000 / 60); // 60 FPS input polling

    // Render Loop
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

      // Draw grid
      ctx.strokeStyle = '#27272a'; // zinc-800
      ctx.lineWidth = 1;
      const gridSize = 50;
      for (let x = 0; x < canvas.width; x += gridSize) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += gridSize) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
      }

      // Draw players
      const players = { ...playersRef.current };
      if (!players[username] && localPlayerRef.current) {
        players[username] = localPlayerRef.current;
      }

      for (const id in players) {
        const p = players[id];
        
        // Draw shadow
        ctx.beginPath();
        ctx.arc(p.pos.x, p.pos.y + 5, 15, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fill();

        // Draw player circle
        ctx.beginPath();
        ctx.arc(p.pos.x, p.pos.y, 15, 0, Math.PI * 2);
        ctx.fillStyle = p.color || '#3b82f6';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Draw username
        ctx.fillStyle = '#ffffff';
        ctx.font = '12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.username, p.pos.x, p.pos.y - 25);
      }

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
    <div className="absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.12),_transparent_40%),linear-gradient(to_bottom,#0f172a_0%,#09090b_30%,#09090b_100%)]" />
      <div className="absolute top-4 left-4 z-10 bg-zinc-900/80 backdrop-blur px-3 py-1.5 rounded-md border border-zinc-800 text-xs font-mono text-zinc-300 flex items-center gap-2">
        <div className={`w-2 h-2 rounded-full ${status === 'Connected' ? 'bg-green-500' : 'bg-red-500'}`}></div>
        {status}
      </div>
      <div className="absolute bottom-4 left-4 z-10 text-zinc-500 text-sm font-mono">
        WASD or Arrows to move
      </div>
      <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />
    </div>
  );
}
