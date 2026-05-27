import React, { useRef, useEffect } from 'react';
import { usePlayer } from '../contexts/PlayerContext';
import { VisualizerStyle } from '../types';

export const AudioVisualizer: React.FC<{ visualizerStyle: VisualizerStyle }> = ({ visualizerStyle }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const { analyser, isPlaying } = usePlayer();
    const animationFrameId = useRef<number>(0);
    const primaryColorRef = useRef<string>('#00A9FF');

    // State for Plexus visualizer
    const particlesRef = useRef<any[]>([]);
    const mousePosRef = useRef<{ x: number | null, y: number | null }>({ x: null, y: null });
    const lastBassValueRef = useRef<number>(0);
    const beatCooldownRef = useRef<number>(0);
    const shockwaveRef = useRef<number>(0);
    
    // State for Circle visualizer
    const circlesRef = useRef<any[]>([]);


    // Effect for mouse tracking
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const handleMouseMove = (event: MouseEvent) => {
            const rect = canvas.getBoundingClientRect();
            mousePosRef.current = {
                x: event.clientX - rect.left,
                y: event.clientY - rect.top
            };
        };

        const handleMouseLeave = () => {
            mousePosRef.current = { x: null, y: null };
        };

        canvas.addEventListener('mousemove', handleMouseMove);
        canvas.addEventListener('mouseleave', handleMouseLeave);

        return () => {
            canvas.removeEventListener('mousemove', handleMouseMove);
            canvas.removeEventListener('mouseleave', handleMouseLeave);
        };
    }, []);
    
    useEffect(() => {
        const canvas = canvasRef.current;
        const canvasCtx = canvas?.getContext('2d');
        if (!canvas || !canvasCtx || !analyser) return;

        // Ensure we pick up the latest theme color when the effect runs
        const computedStyle = getComputedStyle(document.documentElement);
        primaryColorRef.current = computedStyle.getPropertyValue('--c-primary').trim() || '#00A9FF';

        analyser.fftSize = 512;
        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        
        const draw = () => {
            animationFrameId.current = requestAnimationFrame(draw);
            
            const width = canvas.width;
            const height = canvas.height;
            canvasCtx.clearRect(0, 0, width, height);

            canvasCtx.shadowBlur = 10;
            canvasCtx.shadowColor = primaryColorRef.current;
            
            switch (visualizerStyle) {
                case VisualizerStyle.BARS:
                    analyser.getByteFrequencyData(dataArray);
                    drawBars(canvasCtx, dataArray, bufferLength, width, height);
                    break;
                case VisualizerStyle.WAVEFORM:
                    analyser.getByteTimeDomainData(dataArray);
                    drawWaveform(canvasCtx, dataArray, bufferLength, width, height);
                    break;
                case VisualizerStyle.CIRCLE:
                    analyser.getByteFrequencyData(dataArray);
                    drawCircle(canvasCtx, dataArray, bufferLength, width, height);
                    break;
                case VisualizerStyle.RADIAL:
                    analyser.getByteFrequencyData(dataArray);
                    drawRadial(canvasCtx, dataArray, bufferLength, width, height);
                    break;
                case VisualizerStyle.PLEXUS:
                    analyser.getByteFrequencyData(dataArray);
                     drawPlexus(canvasCtx, dataArray, bufferLength, width, height);
                    break;
            }
        };
        
        const resizeObserver = new ResizeObserver(() => {
            if (canvas) {
                canvas.width = canvas.parentElement!.clientWidth;
                // For desktop, use a fixed height. For mobile, fill parent.
                if (window.innerWidth >= 1024) { // lg breakpoint
                    canvas.height = 384; // Corresponds to h-96
                } else {
                    canvas.height = canvas.parentElement!.clientHeight;
                }
                
                if (visualizerStyle === VisualizerStyle.PLEXUS) {
                    particlesRef.current = []; // Reset for plexus on resize
                }
            }
        });
        if(canvas.parentElement) resizeObserver.observe(canvas.parentElement);
        
        if (isPlaying) {
             draw();
        } else {
            canvasCtx.clearRect(0, 0, canvas.width, canvas.height);
            cancelAnimationFrame(animationFrameId.current);
        }

        return () => {
            cancelAnimationFrame(animationFrameId.current);
            if(canvas.parentElement) resizeObserver.unobserve(canvas.parentElement);
        };

    }, [analyser, isPlaying, visualizerStyle]);

    const drawBars = (ctx: CanvasRenderingContext2D, data: Uint8Array, bufferLength: number, width: number, height: number) => {
        ctx.fillStyle = primaryColorRef.current;
        const barWidth = (width / bufferLength) * 2;
        let x = 0;
        for (let i = 0; i < bufferLength; i++) {
            const barHeight = (data[i] / 255) * height * 0.8;
            ctx.fillRect(x, height - barHeight, barWidth, barHeight);
            x += barWidth + 2;
        }
    };

    const drawWaveform = (ctx: CanvasRenderingContext2D, data: Uint8Array, bufferLength: number, width: number, height: number) => {
        ctx.lineWidth = 3;
        ctx.strokeStyle = primaryColorRef.current;
        ctx.beginPath();
        const sliceWidth = width / bufferLength;
        let x = 0;
        for(let i = 0; i < bufferLength; i++) {
            const v = data[i] / 128.0;
            const y = v * (height/2);
            if(i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
            x += sliceWidth;
        }
        ctx.lineTo(width, height/2);
        ctx.stroke();
    };

    const drawCircle = (ctx: CanvasRenderingContext2D, data: Uint8Array, bufferLength: number, width: number, height: number) => {
        const centerX = width / 2;
        const centerY = height / 2;
        const bass = data.slice(0, 10).reduce((a, b) => a + b, 0) / 10;
        const now = Date.now();

        // Add a new circle on beat
        if (bass > 140 && now > beatCooldownRef.current) {
            circlesRef.current.push({
                x: centerX,
                y: centerY,
                radius: 30,
                opacity: 1,
                lineWidth: 5,
                createdAt: now,
            });
            beatCooldownRef.current = now + 150; // Cooldown
        }

        // Update and draw circles
        circlesRef.current.forEach((circle, index) => {
            const age = now - circle.createdAt;
            const maxRadius = Math.min(width, height) / 2;
            
            circle.radius += maxRadius / 120; // Grow speed
            circle.opacity -= 0.015; // Fade speed

            if (circle.opacity <= 0) {
                circlesRef.current.splice(index, 1);
            } else {
                ctx.strokeStyle = `rgba(from var(--c-primary) r g b / ${circle.opacity})`;
                ctx.lineWidth = Math.max(0.1, circle.lineWidth * circle.opacity);
                ctx.beginPath();
                ctx.arc(circle.x, circle.y, circle.radius, 0, 2 * Math.PI);
                ctx.stroke();
            }
        });
    };
    
    const drawRadial = (ctx: CanvasRenderingContext2D, data: Uint8Array, bufferLength: number, width: number, height: number) => {
        const centerX = width / 2;
        const centerY = height / 2;
        const radius = Math.min(width, height) / 5;
        const bars = bufferLength / 2;

        for (let i = 0; i < bars; i++) {
            const rads = (Math.PI * 2) / bars;
            const barHeight = (data[i] / 255) * (radius * 0.8);
            const x = centerX + Math.cos(rads * i) * radius;
            const y = centerY + Math.sin(rads * i) * radius;
            const x_end = centerX + Math.cos(rads * i) * (radius + barHeight);
            const y_end = centerY + Math.sin(rads * i) * (radius + barHeight);

            ctx.strokeStyle = primaryColorRef.current;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x_end, y_end);
            ctx.stroke();
        }
    };

    const drawPlexus = (ctx: CanvasRenderingContext2D, data: Uint8Array, bufferLength: number, width: number, height: number) => {
        const particles = particlesRef.current;
        const mousePos = mousePosRef.current;

        if (particles.length === 0 && width > 0 && height > 0) {
            const particleCount = Math.floor((width * height) / 20000);
            for (let i = 0; i < particleCount; i++) {
                particles.push({
                    x: Math.random() * width, y: Math.random() * height,
                    vx: 0, vy: 0,
                    radius: Math.random() * 1.5 + 1
                });
            }
        }
        if (particles.length === 0) return;
    
        const bass = data.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
        const mids = data.slice(20, 70).reduce((a, b) => a + b, 0) / 50;
        const overallEnergy = data.reduce((a, b) => a + b, 0) / bufferLength;
        const now = Date.now();
        
        // --- Beat Detection for Shockwave ---
        const BEAT_THRESHOLD = 1.25; // 25% increase needed
        const BASS_MIN_VALUE = 120; // Must be at least this loud to trigger
        const COOLDOWN_MS = 150; // Cooldown between beats
        if (bass > BASS_MIN_VALUE && bass > lastBassValueRef.current * BEAT_THRESHOLD && now > beatCooldownRef.current) {
            shockwaveRef.current = 1.0; // Start shockwave
            beatCooldownRef.current = now + COOLDOWN_MS;
        }
        lastBassValueRef.current = bass;
        shockwaveRef.current *= 0.93; // Decay the shockwave effect

        // --- Mouse Interaction Lines ---
        const MOUSE_CONNECT_RADIUS = width / 6;
        if (mousePos.x !== null && mousePos.y !== null) {
            ctx.strokeStyle = primaryColorRef.current;
            ctx.lineWidth = 0.5;
            for (const p of particles) {
                const dxMouse = p.x - mousePos.x;
                const dyMouse = p.y - mousePos.y;
                const distMouse = Math.sqrt(dxMouse ** 2 + dyMouse ** 2);
                
                if (distMouse < MOUSE_CONNECT_RADIUS) {
                    ctx.globalAlpha = 1 - (distMouse / MOUSE_CONNECT_RADIUS);
                    ctx.beginPath();
                    ctx.moveTo(mousePos.x, mousePos.y);
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                }
            }
            ctx.globalAlpha = 1.0;
        }

        // --- Particle Physics & Drawing ---
        const MOUSE_REPEL_RADIUS = width / 10;
        const time = now * 0.0002;

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            
            // 1. Swirling Flow Field (The "Dance")
            const noiseAngle = (Math.sin(p.y * 0.01 + time) + Math.cos(p.x * 0.01 + time)) * 2;
            const flowForce = (overallEnergy / 255) * 0.04;
            p.vx += Math.cos(noiseAngle) * flowForce;
            p.vy += Math.sin(noiseAngle) * flowForce;

            // 2. Beat Shockwave (Synchronized Pulse)
            if (shockwaveRef.current > 0.01) {
                const dxCenter = p.x - width / 2;
                const dyCenter = p.y - height / 2;
                const distCenter = Math.sqrt(dxCenter ** 2 + dyCenter ** 2);
                if (distCenter > 0) {
                    const shockwaveForce = shockwaveRef.current * 1.8;
                    p.vx += (dxCenter / distCenter) * shockwaveForce;
                    p.vy += (dyCenter / distCenter) * shockwaveForce;
                }
            }

            // 3. Mid-range Agitation (Texture)
            const agitation = (mids / 255) * 0.1;
            p.vx += (Math.random() - 0.5) * agitation;
            p.vy += (Math.random() - 0.5) * agitation;

            // 4. Mouse Repulsion
            if (mousePos.x !== null && mousePos.y !== null) {
                 const dxMouse = p.x - mousePos.x;
                 const dyMouse = p.y - mousePos.y;
                 const distMouse = Math.sqrt(dxMouse ** 2 + dyMouse ** 2);
                 if (distMouse < MOUSE_REPEL_RADIUS && distMouse > 0) {
                     const repelForce = (1 - distMouse / MOUSE_REPEL_RADIUS) * 0.6;
                     p.vx += (dxMouse / distMouse) * repelForce;
                     p.vy += (dyMouse / distMouse) * repelForce;
                 }
            }

            // 5. Damping & Position Update
            p.vx *= 0.94; // Friction
            p.vy *= 0.94;
            p.x += p.vx;
            p.y += p.vy;
            
            // 6. Screen Wrap
            if (p.x < 0) { p.x = width; } else if (p.x > width) { p.x = 0; }
            if (p.y < 0) { p.y = height; } else if (p.y > height) { p.y = 0; }
            
            // 7. Draw Particle
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fillStyle = primaryColorRef.current;
            ctx.fill();
            
            // 8. Draw Connections (Now driven by bass)
            const connectDistance = (width / 12) + (bass / 255) * (width / 7);
            for (let j = i + 1; j < particles.length; j++) {
                const p2 = particles[j];
                const distance = Math.sqrt((p.x - p2.x) ** 2 + (p.y - p2.y) ** 2);

                if (distance < connectDistance) {
                    ctx.strokeStyle = primaryColorRef.current;
                    ctx.globalAlpha = (1 - (distance / connectDistance)) * 0.6;
                    ctx.lineWidth = 0.5;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(p2.x, p2.y);
                    ctx.stroke();
                }
            }
        }
        ctx.globalAlpha = 1.0;
    };

    return <canvas 
                ref={canvasRef} 
                className="absolute top-0 left-0 w-full h-96 lg:block hidden opacity-80 pointer-events-none" 
                style={{
                    maskImage: 'linear-gradient(to bottom, black 50%, transparent 100%)',
                    WebkitMaskImage: 'linear-gradient(to bottom, black 50%, transparent 100%)'
                }}
            />;
};