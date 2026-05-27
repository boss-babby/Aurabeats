


import React, { useEffect } from 'react';
import { motion, Variants } from 'framer-motion';
import { ParticleBackground } from './ParticleBackground';

interface IntroProps {
    onCompleted: () => void;
}

const containerVariants: Variants = {
    hidden: { opacity: 1 },
    exit: { 
        opacity: 0, 
        transition: { duration: 1.2, ease: 'easeInOut' } 
    }
};

const textParentVariants: Variants = {
    hidden: {},
    visible: {},
    exit: {
        filter: 'blur(20px)',
        scale: 0.9,
        transition: { duration: 1.2, ease: 'easeInOut' }
    }
};

const textVariants: Variants = {
    hidden: { opacity: 0, filter: 'blur(20px)' },
    visible: { 
        opacity: 1, 
        filter: 'blur(0px)',
        transition: { duration: 2, ease: [0.16, 1, 0.3, 1] } 
    }
};

const pulseVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
        scale: [1, 1.03, 1],
        opacity: [0, 0.6, 0.3, 0.7, 0.5],
        transition: {
            delay: 1.8,
            duration: 2.5,
            repeat: Infinity,
            repeatType: 'mirror',
            ease: 'easeInOut'
        }
    }
}

export const Intro: React.FC<IntroProps> = ({ onCompleted }) => {
    useEffect(() => {
        const timer = setTimeout(() => {
            onCompleted();
        }, 4000); // Duration before main app transition begins

        return () => clearTimeout(timer);
    }, [onCompleted]);

    return (
        <motion.div
            key="intro-container"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-gradient-to-br from-[#0F0F1C] to-[#1A1A2F] overflow-hidden"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
        >
            <ParticleBackground />

            <motion.div 
                className="relative text-center"
                variants={textParentVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
            >
                <motion.h1
                    className="text-6xl md:text-8xl font-bold text-transparent bg-clip-text
                               bg-gradient-to-r from-cyan-400 via-pink-500 to-blue-500
                               animate-gradient-sweep"
                    variants={textVariants}
                >
                    Welcome to AuraBeat
                </motion.h1>
                
                {/* Pulsing Glow Effect */}
                <motion.div
                    className="absolute inset-0 text-6xl md:text-8xl font-bold text-transparent bg-clip-text
                               bg-gradient-to-r from-cyan-400 via-pink-500 to-blue-500
                               animate-gradient-sweep"
                    style={{ filter: 'blur(40px)', willChange: 'transform, opacity' }}
                    variants={pulseVariants}
                    aria-hidden="true"
                >
                     Welcome to AuraBeat
                </motion.div>
            </motion.div>

            <style>{`
                @keyframes gradient-sweep {
                    0% { background-position: 0% 50%; }
                    50% { background-position: 100% 50%; }
                    100% { background-position: 0% 50%; }
                }
                .animate-gradient-sweep {
                    background-size: 200% 200%;
                    animation: gradient-sweep 3.5s ease-in-out infinite;
                }
            `}</style>
        </motion.div>
    );
};