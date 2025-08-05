import React from 'react';
import { Svg, Path } from 'react-native-svg';

interface BackspaceIconProps {
    size?: number;
    color?: string;
    width?: number;
    height?: number;
}

const BackspaceIcon: React.FC<BackspaceIconProps> = ({
    size = 24,
    color = '#000000',
    width,
    height,
}) => {
    const iconWidth = width || size;
    const iconHeight = height || size;

    return (
        <Svg width={iconWidth} height={iconHeight} viewBox="0 0 24 24" fill="none">
            <Path
                d="M22 3H7C6.31 3 5.77 3.35 5.41 3.88L0.21 12L5.41 20.12C5.77 20.65 6.31 21 7 21H22C23.1 21 24 20.1 24 19V5C24 3.9 23.1 3 22 3ZM19 15.59L17.59 17L14 13.41L10.41 17L9 15.59L12.59 12L9 8.41L10.41 7L14 10.59L17.59 7L19 8.41L15.41 12L19 15.59Z"
                fill={color}
            />
        </Svg>
    );
};

export default BackspaceIcon;