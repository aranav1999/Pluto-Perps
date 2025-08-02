import React from 'react';
import Svg, { Path, Ellipse, Circle } from 'react-native-svg';

interface FaceIdIconProps {
  width?: number;
  height?: number;
  color?: string;
}

const FaceIdIcon: React.FC<FaceIdIconProps> = ({ 
  width = 32, 
  height = 32, 
  color = '#FFFFFF' 
}) => {
  return (
    <Svg width={width} height={height} viewBox="0 0 32 32" fill="none">
      {/* Corner brackets */}
      <Path 
        d="M8 4H4V8" 
        stroke={color} 
        strokeWidth="2" 
        strokeLinecap="round" 
        strokeLinejoin="round"
      />
      <Path 
        d="M24 4H28V8" 
        stroke={color} 
        strokeWidth="2" 
        strokeLinecap="round" 
        strokeLinejoin="round"
      />
      <Path 
        d="M28 24V28H24" 
        stroke={color} 
        strokeWidth="2" 
        strokeLinecap="round" 
        strokeLinejoin="round"
      />
      <Path 
        d="M4 24V28H8" 
        stroke={color} 
        strokeWidth="2" 
        strokeLinecap="round" 
        strokeLinejoin="round"
      />
      
      {/* Face outline */}
      <Ellipse 
        cx="16" 
        cy="16" 
        rx="6" 
        ry="8" 
        stroke={color} 
        strokeWidth="1.5" 
        fill="none"
      />
      
      {/* Eyes */}
      <Circle cx="13" cy="13" r="1" fill={color} />
      <Circle cx="19" cy="13" r="1" fill={color} />
      
      {/* Nose */}
      <Path 
        d="M16 15.5V17" 
        stroke={color} 
        strokeWidth="1" 
        strokeLinecap="round"
      />
      
      {/* Mouth */}
      <Path 
        d="M13.5 19C14.5 20 17.5 20 18.5 19" 
        stroke={color} 
        strokeWidth="1" 
        strokeLinecap="round"
      />
      
      {/* Face ID scanning lines */}
      <Path 
        d="M10 11H12" 
        stroke={color} 
        strokeWidth="1" 
        strokeLinecap="round" 
        opacity="0.6"
      />
      <Path 
        d="M20 11H22" 
        stroke={color} 
        strokeWidth="1" 
        strokeLinecap="round" 
        opacity="0.6"
      />
      <Path 
        d="M10 16H12" 
        stroke={color} 
        strokeWidth="1" 
        strokeLinecap="round" 
        opacity="0.6"
      />
      <Path 
        d="M20 16H22" 
        stroke={color} 
        strokeWidth="1" 
        strokeLinecap="round" 
        opacity="0.6"
      />
      <Path 
        d="M10 21H12" 
        stroke={color} 
        strokeWidth="1" 
        strokeLinecap="round" 
        opacity="0.6"
      />
      <Path 
        d="M20 21H22" 
        stroke={color} 
        strokeWidth="1" 
        strokeLinecap="round" 
        opacity="0.6"
      />
    </Svg>
  );
};

export default FaceIdIcon;