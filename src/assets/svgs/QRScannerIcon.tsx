import React from 'react';
import Svg, { Path, G } from 'react-native-svg';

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

                {/* Scanning line - horizontal line across the center */}
                <Path d="M6 12h12" strokeWidth="2" opacity="1" />

                {/* Optional: Add small dots at the ends of the scanning line for better visual */}
                <Path d="M6 12h0" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
                <Path d="M18 12h0" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
            </G>
        </Svg>
    );
};

export default QRScannerIcon; 