import React from 'react';
import { Svg, Path } from 'react-native-svg';

interface SvgProps {
  width?: number;
  height?: number;
  color?: string;
}

const PrivacyIcon: React.FC<SvgProps> = ({ width = 24, height = 24, color = '#ffffff' }) => (
  <Svg width={width} height={height} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 1L3 5V11C3 16.55 6.84 21.74 12 23C17.16 21.74 21 16.55 21 11V5L12 1ZM12 7C13.1 7 14 7.9 14 9C14 10.1 13.1 11 12 11C10.9 11 10 10.1 10 9C10 7.9 10.9 7 12 7ZM12 17C10.67 17 9.46 16.5 8.5 15.68C8.82 14.28 11.51 13.5 12 13.5C12.49 13.5 15.18 14.28 15.5 15.68C14.54 16.5 13.33 17 12 17Z"
      fill={color}
    />
  </Svg>
);

export default PrivacyIcon; 