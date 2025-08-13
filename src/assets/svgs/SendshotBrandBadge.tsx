import React from 'react';
import { SvgXml } from 'react-native-svg';

type Props = { width?: number; height?: number };

const SendshotBrandBadge: React.FC<Props> = ({ width = 18, height = 17 }) => {
  // React Native SVG doesn't support foreignObject/filters well. Use a compatible vector that visually matches.
  const r = Math.min(width, height) / 2;
  const xml = `
  <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#2888E1"/>
        <stop offset="100%" stop-color="#1BE1FF"/>
      </linearGradient>
    </defs>
    <circle cx="${width/2}" cy="${height/2}" r="${r}" fill="url(#g)" fill-opacity="0.5"/>
    <circle cx="${width/2}" cy="${height/2}" r="${r-0.6}" fill="none" stroke="#FFFFFF" stroke-opacity="0.4" stroke-width="1" stroke-dasharray="2 2"/>
  </svg>`;
  return <SvgXml xml={xml} width={width} height={height} />;
};

export default SendshotBrandBadge;

