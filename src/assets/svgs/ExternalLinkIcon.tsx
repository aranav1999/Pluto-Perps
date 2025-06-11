import React from 'react';
import { Svg, Path, G } from 'react-native-svg';

interface SvgProps {
    width?: number;
    height?: number;
    color?: string;
}

const ExternalLinkIcon: React.FC<SvgProps> = ({ width = 16, height = 16, color = '#ffffff' }) => (
    <Svg width={width} height={height} viewBox="0 0 24 24" fill="none">
        <Path
            d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <Path
            d="m15 3 6 6"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
        <Path
            d="M21 3h-6v6"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
    </Svg>
);

export default ExternalLinkIcon; 