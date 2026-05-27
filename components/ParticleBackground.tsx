import React, { useRef, useEffect } from 'react';

export const ParticleBackground: React.FC = () => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const animationFrameId = useRef<number>(0);
    const particlesRef = useRef<any[]>([]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        
        let width = 0;
        let height = 0;

        const resizeHandler = () => {
            width = canvas.parentElement!.clientWidth;
            height = canvas.parentElement!.clientHeight;
            canvas.width = width;
            canvas.height = height;
            
            particlesRef.current = [];
            const particleCount = Math.floor((width * height) / 20000);
            for (let i = 0; i < particleCount; i++) {
                particlesRef.current.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    vx: (Math.random() - 0.5) * 0.3,
                    vy: (Math.random() - 0.5) * 0.3,
                    radius: Math.random() * 1.5 + 0.5
                });
            }
        };

        const draw = () => {
            animationFrameId.current = requestAnimationFrame(draw);
            ctx.clearRect(0, 0, width, height);
            
            ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
            
            for (const p of particlesRef.current) {
                p.x += p.vx;
                p.y += p.vy;

                if (p.x < 0) p.x = width;
                if (p.x > width) p.x = 0;
                if (p.y < 0) p.y = height;
                if (p.y > height) p.y = 0;
                
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
            }
        };

        const resizeObserver = new ResizeObserver(resizeHandler);
        if (canvas.parentElement) {
            resizeObserver.observe(canvas.parentElement);
        }
        
        resizeHandler();
        draw();

        return () => {
            cancelAnimationFrame(animationFrameId.current);
            if (canvas.parentElement) {
                resizeObserver.unobserve(canvas.parentElement);
            }
        };

    }, []);

    return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full -z-10" />;
};
