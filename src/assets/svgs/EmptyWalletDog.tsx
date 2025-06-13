import React from 'react';
import { SvgXml } from 'react-native-svg';

interface EmptyWalletDogProps {
    width?: number;
    height?: number;
    color?: string;
}

const EmptyWalletDog: React.FC<EmptyWalletDogProps> = ({
    width = 100,
    height = 100,
    color
}) => {
    const svgXml = `
    <svg width="${width}" height="${height}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <!-- Gradients for the dog -->
        <linearGradient id="dogBodyGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#E8F4FF;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#B8E0FF;stop-opacity:1" />
        </linearGradient>
        <linearGradient id="dogEarGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#3AC1E1;stop-opacity:0.8" />
          <stop offset="100%" style="stop-color:#89EAF6;stop-opacity:0.6" />
        </linearGradient>
        <linearGradient id="spaceHelmetGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#89EAF6;stop-opacity:0.3" />
          <stop offset="50%" style="stop-color:#3AC1E1;stop-opacity:0.1" />
          <stop offset="100%" style="stop-color:#89EAF6;stop-opacity:0.3" />
        </linearGradient>
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
          <feMerge> 
            <feMergeNode in="coloredBlur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>
      
      <!-- Space background circle -->
      <circle cx="50" cy="50" r="48" fill="rgba(20, 48, 62, 0.3)" stroke="rgba(58, 193, 225, 0.2)" stroke-width="1"/>
      
      <!-- Dog body (sitting position) -->
      <ellipse cx="50" cy="65" rx="12" ry="15" fill="url(#dogBodyGradient)" filter="url(#glow)"/>
      
      <!-- Dog head -->
      <circle cx="50" cy="45" r="16" fill="url(#dogBodyGradient)" filter="url(#glow)"/>
      
      <!-- Dog ears -->
      <ellipse cx="42" cy="35" rx="4" ry="8" fill="url(#dogEarGradient)" transform="rotate(-25 42 35)"/>
      <ellipse cx="58" cy="35" rx="4" ry="8" fill="url(#dogEarGradient)" transform="rotate(25 58 35)"/>
      
      <!-- Space helmet/bubble -->
      <circle cx="50" cy="45" r="20" fill="url(#spaceHelmetGradient)" stroke="rgba(58, 193, 225, 0.4)" stroke-width="1.5" opacity="0.8"/>
      
      <!-- Helmet reflection -->
      <ellipse cx="45" cy="38" rx="6" ry="8" fill="rgba(255, 255, 255, 0.3)" opacity="0.6"/>
      
      <!-- Dog eyes (sad/empty expression) -->
      <circle cx="45" cy="42" r="2.5" fill="#2D3748"/>
      <circle cx="55" cy="42" r="2.5" fill="#2D3748"/>
      
      <!-- Eye highlights -->
      <circle cx="46" cy="41" r="0.8" fill="rgba(255, 255, 255, 0.8)"/>
      <circle cx="56" cy="41" r="0.8" fill="rgba(255, 255, 255, 0.8)"/>
      
      <!-- Sad eyebrows -->
      <path d="M42 38 Q45 36 48 38" stroke="#2D3748" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      <path d="M52 38 Q55 36 58 38" stroke="#2D3748" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      
      <!-- Dog nose -->
      <ellipse cx="50" cy="48" rx="1.5" ry="1" fill="#2D3748"/>
      
      <!-- Dog mouth (sad) -->
      <path d="M48 52 Q50 50 52 52" stroke="#2D3748" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      
      <!-- Dog paws -->
      <ellipse cx="44" cy="78" rx="3" ry="4" fill="url(#dogBodyGradient)"/>
      <ellipse cx="56" cy="78" rx="3" ry="4" fill="url(#dogBodyGradient)"/>
      
      <!-- Dog tail (drooping sadly) -->
      <path d="M38 68 Q35 72 38 76" stroke="url(#dogBodyGradient)" stroke-width="4" fill="none" stroke-linecap="round"/>
      
      <!-- Floating stars/sparkles around the dog -->
      <g opacity="0.6">
        <circle cx="25" cy="30" r="1" fill="#89EAF6"/>
        <circle cx="75" cy="35" r="0.8" fill="#3AC1E1"/>
        <circle cx="20" cy="60" r="0.6" fill="#89EAF6"/>
        <circle cx="80" cy="65" r="1" fill="#3AC1E1"/>
        
        <!-- Plus symbols for sparkle effect -->
        <g stroke="#89EAF6" stroke-width="1" opacity="0.5">
          <path d="M30 70 L30 72 M29 71 L31 71"/>
          <path d="M70 25 L70 27 M69 26 L71 26"/>
        </g>
      </g>
      
      <!-- Subtle cosmic glow around the character -->
      <circle cx="50" cy="50" r="35" fill="none" stroke="url(#spaceHelmetGradient)" stroke-width="0.5" opacity="0.3"/>
    </svg>
  `;

    return <SvgXml xml={svgXml} width={width} height={height} />;
};

export default EmptyWalletDog; 