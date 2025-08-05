import React from 'react';
import { Svg, Path } from 'react-native-svg';

interface ArrowDownIconProps {
    width?: number;
    height?: number;
    color?: string;
}

const ArrowDownIcon: React.FC<ArrowDownIconProps> = ({
    width = 16,
    height = 17,
    color = '#000000'
}) => {
    return (
        <Svg width={width} height={height} viewBox="0 0 16 17" fill="none">
            <Path
                d="M3.33337 6.36667L7.20421 11.4541C7.60441 11.98 8.39567 11.98 8.79587 11.4541L12.6667 6.36667"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </Svg>
    );
};

export default ArrowDownIcon;