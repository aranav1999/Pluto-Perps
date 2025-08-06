import React from 'react';
import Svg, { Path } from 'react-native-svg';

interface ShareIdleIconProps {
    width?: number;
    height?: number;
    color?: string;
}

const ShareIdleIcon: React.FC<ShareIdleIconProps> = ({
    width = 24,
    height = 25,
    color = '#B8B8B8',
}) => {
    return (
        <Svg width={width} height={height} viewBox="0 0 24 25" fill="none">
            <Path
                d="M12 5.5L9 8M12 5.5L15 8M12 5.5V15.5"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <Path
                d="M4 13.5V16.5C4 18.1569 5.34315 19.5 7 19.5H17C18.6569 19.5 20 18.1569 20 16.5V13.5"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </Svg>
    );
};

export default ShareIdleIcon;