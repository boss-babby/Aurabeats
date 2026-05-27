interface ColorPalette {
    bgStart: string;
    bgEnd: string;
    primary: string;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }
    return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
    let r, g, b;
    if (s === 0) {
        r = g = b = l;
    } else {
        const hue2rgb = (p: number, q: number, t: number) => {
            if (t < 0) t += 1;
            if (t > 1) t -= 1;
            if (t < 1 / 6) return p + (q - p) * 6 * t;
            if (t < 1 / 2) return q;
            if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
            return p;
        };
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        r = hue2rgb(p, q, h + 1 / 3);
        g = hue2rgb(p, q, h);
        b = hue2rgb(p, q, h - 1 / 3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

export const extractColorsFromImage = (imageUrl: string): Promise<ColorPalette | null> => {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'Anonymous';
        img.src = imageUrl;

        img.onload = () => {
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d', { willReadFrequently: true });
            if (!context) return resolve(null);
            
            canvas.width = img.width;
            canvas.height = img.height;
            context.drawImage(img, 0, 0, img.width, img.height);
            
            try {
                const imageData = context.getImageData(0, 0, canvas.width, canvas.height).data;
                const colors: { [key: string]: number } = {};
                
                for (let i = 0; i < imageData.length; i += 4 * 10) { // Sample every 10th pixel
                    const [r, g, b] = [imageData[i], imageData[i + 1], imageData[i + 2]];
                    const [h, s, l] = rgbToHsl(r, g, b);
                    if (s > 0.1 && l > 0.1 && l < 0.9) { // Ignore black, white, and grays
                        const key = `${Math.round(h * 360)},${Math.round(s * 100)},${Math.round(l * 100)}`;
                        colors[key] = (colors[key] || 0) + 1;
                    }
                }

                if (Object.keys(colors).length === 0) return resolve(null);

                const sortedColors = Object.entries(colors).sort(([, a], [, b]) => b - a);

                // Find a vibrant primary color
                let primaryColorHsl: [number, number, number] | null = null;
                for (const [key] of sortedColors) {
                    const [h, s, l] = key.split(',').map(Number);
                    if (s > 40 && l > 30 && l < 70) {
                        primaryColorHsl = [h / 360, s / 100, l / 100];
                        break;
                    }
                }
                
                if (!primaryColorHsl) {
                     const [h, s, l] = sortedColors[0][0].split(',').map(Number);
                     primaryColorHsl = [h / 360, s / 100, l / 100];
                }

                const [h, s, l] = primaryColorHsl;
                
                // Primary color (make it more vibrant)
                const primaryRgb = hslToRgb(h, Math.min(1, s * 1.2), Math.min(0.7, l * 1.1));
                
                // Background start (darker, less saturated)
                const bgStartRgb = hslToRgb(h, s * 0.5, 0.1);

                // Background end (slightly lighter, different hue)
                const bgEndRgb = hslToRgb((h + 0.1) % 1, s * 0.6, 0.15);

                resolve({
                    primary: `rgb(${primaryRgb.join(',')})`,
                    bgStart: `rgb(${bgStartRgb.join(',')})`,
                    bgEnd: `rgb(${bgEndRgb.join(',')})`,
                });

            } catch (e) {
                console.error("Color extraction failed:", e);
                resolve(null);
            }
        };

        img.onerror = () => resolve(null);
    });
};
