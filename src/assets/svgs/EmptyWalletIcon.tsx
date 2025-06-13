import React from 'react';
import { SvgXml } from 'react-native-svg';

interface EmptyWalletIconProps {
    width?: number;
    height?: number;
    color?: string;
}

const EmptyWalletIcon: React.FC<EmptyWalletIconProps> = ({
    width = 100,
    height = 100,
    color
}) => {
    const svgXml = `
    <svg width="${width}" height="${height}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <!-- Background Circle with Gradient -->
      <defs>
        <linearGradient id="bgGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#14303E;stop-opacity:0.6" />
          <stop offset="100%" style="stop-color:#0D1F2C;stop-opacity:0.8" />
        </linearGradient>
        <linearGradient id="walletGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#3AC1E1;stop-opacity:0.9" />
          <stop offset="100%" style="stop-color:#89EAF6;stop-opacity:0.7" />
        </linearGradient>
        <linearGradient id="cardGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#89EAF6;stop-opacity:0.4" />
          <stop offset="100%" style="stop-color:#3AC1E1;stop-opacity:0.6" />
        </linearGradient>
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
          <feMerge> 
            <feMergeNode in="coloredBlur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>
      
      <!-- Background Circle -->
      <circle cx="50" cy="50" r="48" fill="url(#bgGradient)" stroke="rgba(58, 193, 225, 0.15)" stroke-width="1.5"/>
      
      <!-- Main Wallet Body -->
      <rect x="22" y="32" width="56" height="36" rx="6" fill="url(#walletGradient)" filter="url(#glow)" opacity="0.9"/>
      
      <!-- Wallet Flap/Top -->
      <path d="M22 38C22 34.6863 24.6863 32 28 32H74C77.3137 32 80 34.6863 80 38V42H22V38Z" fill="url(#walletGradient)" opacity="0.7"/>
      
      <!-- Card Slots (Empty) -->
      <rect x="30" y="46" width="40" height="2.5" rx="1.25" fill="rgba(255, 255, 255, 0.12)"/>
      <rect x="30" y="51" width="28" height="2.5" rx="1.25" fill="rgba(255, 255, 255, 0.08)"/>
      <rect x="30" y="56" width="20" height="2.5" rx="1.25" fill="rgba(255, 255, 255, 0.06)"/>
      
      <!-- Floating Cards (Representing Empty State) -->
      <g opacity="0.5">
        <!-- Card 1 -->
        <rect x="12" y="18" width="20" height="12" rx="2.5" fill="url(#cardGradient)" transform="rotate(-12 22 24)"/>
        <rect x="14" y="21" width="6" height="1.2" rx="0.6" fill="rgba(255, 255, 255, 0.4)" transform="rotate(-12 17 21.6)"/>
        <rect x="14" y="23.5" width="9" height="1.2" rx="0.6" fill="rgba(255, 255, 255, 0.25)" transform="rotate(-12 18.5 24.1)"/>
        
        <!-- Card 2 -->
        <rect x="68" y="22" width="20" height="12" rx="2.5" fill="url(#cardGradient)" transform="rotate(10 78 28)"/>
        <rect x="70" y="25" width="6" height="1.2" rx="0.6" fill="rgba(255, 255, 255, 0.4)" transform="rotate(10 73 25.6)"/>
        <rect x="70" y="27.5" width="9" height="1.2" rx="0.6" fill="rgba(255, 255, 255, 0.25)" transform="rotate(10 74.5 28.1)"/>
      </g>
      
      <!-- Subtle Sparkles/Stars -->
      <g opacity="0.7">
        <circle cx="18" cy="42" r="1.2" fill="#89EAF6"/>
        <circle cx="82" cy="46" r="0.8" fill="#3AC1E1"/>
        <circle cx="15" cy="62" r="0.8" fill="#89EAF6"/>
        <circle cx="85" cy="62" r="1.2" fill="#3AC1E1"/>
        
        <!-- Plus symbols for sparkle effect -->
        <g stroke="#89EAF6" stroke-width="1.2" opacity="0.6">
          <path d="M22 58 L22 61 M20.5 59.5 L23.5 59.5"/>
          <path d="M78 38 L78 41 M76.5 39.5 L79.5 39.5"/>
        </g>
      </g>
      
      <!-- Central Glow Effect -->
      <circle cx="50" cy="50" r="28" fill="none" stroke="url(#walletGradient)" stroke-width="0.8" opacity="0.15"/>
    </svg>
  `;

    return <SvgXml xml={svgXml} width={width} height={height} />;
};

export default EmptyWalletIcon; 