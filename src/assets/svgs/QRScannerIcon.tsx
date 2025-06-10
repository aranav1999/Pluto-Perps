import React from 'react';
import Svg, { Path, Rect, G } from 'react-native-svg';

interface QRScannerIconProps {
    width?: number;
    height?: number;
    color?: string;
}

const QRScannerIcon: React.FC<QRScannerIconProps> = ({
    width = 24,
    height = 24,
    color = '#FFFFFF',
}) => {
    return (
        <Svg width={width} height={height} viewBox="0 0 24 24" fill="none">
            {/* Corner frames */}
            <G stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {/* Top-left corner */}
                <Path d="M7 3H4a1 1 0 0 0-1 1v3" />

                {/* Top-right corner */}
                <Path d="M17 3h3a1 1 0 0 1 1 1v3" />

                {/* Bottom-left corner */}
                <Path d="M7 21H4a1 1 0 0 1-1-1v-3" />

                {/* Bottom-right corner */}
                <Path d="M17 21h3a1 1 0 0 0 1-1v-3" />

                {/* Scanning line */}
                <Path d="M8 12h8" strokeWidth="1.5" opacity="0.8" />

                {/* QR code dots pattern */}
                <Rect x="8" y="8" width="1.5" height="1.5" fill={color} rx="0.25" />
                <Rect x="10.5" y="8" width="1.5" height="1.5" fill={color} rx="0.25" />
                <Rect x="13" y="8" width="1.5" height="1.5" fill={color} rx="0.25" />
                <Rect x="15.5" y="8" width="1.5" height="1.5" fill={color} rx="0.25" />

                <Rect x="8" y="10.25" width="1.5" height="1.5" fill={color} rx="0.25" />
                <Rect x="13" y="10.25" width="1.5" height="1.5" fill={color} rx="0.25" />
                <Rect x="15.5" y="10.25" width="1.5" height="1.5" fill={color} rx="0.25" />

                <Rect x="8" y="14" width="1.5" height="1.5" fill={color} rx="0.25" />
                <Rect x="10.5" y="14" width="1.5" height="1.5" fill={color} rx="0.25" />
                <Rect x="13" y="14" width="1.5" height="1.5" fill={color} rx="0.25" />
                <Rect x="15.5" y="14" width="1.5" height="1.5" fill={color} rx="0.25" />
            </G>
        </Svg>
    );
};

export default QRScannerIcon; 