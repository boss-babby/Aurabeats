import React from 'react';
import { ThemeSelector } from '../components/ThemeSelector';
import { CustomSelect } from '../components/CustomSelect';
import { VISUALIZER_OPTIONS } from '../constants';
import { VisualizerStyle } from '../types';
import { BarChart3, Eye, EyeOff } from 'lucide-react';
import { ToggleSwitch } from '../components/ToggleSwitch';

interface SettingsViewProps {
    visualizerStyle: VisualizerStyle;
    setVisualizerStyle: (style: VisualizerStyle) => void;
    showVisualizer: boolean;
    setShowVisualizer: (show: boolean) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
    visualizerStyle,
    setVisualizerStyle,
    showVisualizer,
    setShowVisualizer,
}) => {
    return (
        <div className="p-4 md:p-8">
            <h1 className="text-3xl md:text-4xl font-bold mb-8" style={{ textShadow: 'var(--c-primary-glow)' }}>Settings</h1>
            
            <div className="max-w-md mx-auto space-y-8">
                <section>
                    <h2 className="text-xl font-semibold text-[var(--c-primary)] mb-4">Appearance</h2>
                    <div className="space-y-4">
                        <div>
                             <label className="block text-sm font-medium text-[var(--c-text-secondary)] mb-2">Theme</label>
                             <ThemeSelector />
                        </div>
                    </div>
                </section>

                <section>
                    <h2 className="text-xl font-semibold text-[var(--c-primary)] mb-4">Playback</h2>
                    <div className="space-y-4">
                         <div className="flex items-center justify-between bg-black/20 p-4 rounded-lg border border-[var(--c-glass-border)]">
                            <div className="flex items-center gap-3">
                                {showVisualizer ? <Eye size={20} /> : <EyeOff size={20} className="text-[var(--c-text-secondary)]"/>}
                                <div>
                                    <label htmlFor="show-visualizer" className="font-semibold block cursor-pointer">Audio Visualizer</label>
                                    <p className="text-xs text-[var(--c-text-secondary)]">Show visual effects during playback.</p>
                                </div>
                            </div>
                            <ToggleSwitch
                                id="show-visualizer"
                                checked={showVisualizer}
                                onChange={setShowVisualizer}
                            />
                        </div>
                        
                        {showVisualizer && (
                             <div>
                                 <label className="block text-sm font-medium text-[var(--c-text-secondary)] mb-2">Visualizer Style</label>
                                 <CustomSelect
                                    options={VISUALIZER_OPTIONS}
                                    value={visualizerStyle}
                                    onChange={(val) => setVisualizerStyle(val as VisualizerStyle)}
                                    labelIcon={<BarChart3 size={16} />}
                                />
                             </div>
                        )}
                    </div>
                </section>
            </div>
        </div>
    );
};
