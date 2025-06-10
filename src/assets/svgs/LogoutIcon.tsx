import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

interface LogoutIconProps {
  width?: number;
  height?: number;
  color?: string;
}

const LogoutIcon: React.FC<LogoutIconProps> = ({ 
  width = 20, 
  height = 20, 
  color = '#ffffff' 
}) => {
  return (
    <Svg width={width} height={height} viewBox="0 0 24 24" fill="none">
      {/* Door frame - more defined */}
      <Rect
        x="3"
        y="3"
        width="8"
        height="18"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      {/* Door handle */}
      <Path
        d="M8 12H8.01"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Exit arrow - clearer design */}
      <Path
        d="M15 8L19 12L15 16"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Arrow shaft */}
      <Path
        d="M19 12H11"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};

export default LogoutIcon; 