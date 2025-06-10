import React from 'react';
import {Svg, Path} from 'react-native-svg';

interface SvgProps {
  width?: number;
  height?: number;
  color?: string;
}

const TelegramIcon: React.FC<SvgProps> = ({
  width = 32,
  height = 32,
  color = '#0088cc',
}) => (
  <Svg width={width} height={height} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 0C5.374 0 0 5.374 0 12s5.374 12 12 12 12-5.374 12-12S18.626 0 12 0zm6.312 7.6l-2.016 9.504c-.151.686-.55.855-1.116.532L12.096 16.2l-1.491 1.44c-.168.168-.307.307-.629.307l.215-3.096 5.752-5.196c.245-.23-.061-.353-.399-.123L8.458 13.36l-3.062-.96c-.66-.215-.674-.66.154-.98L17.988 6.88c.551-.2 1.027.123.812.996zm-6.336 8.488l.912-2.88 1.872 1.38-2.784 1.5z"
      fill={color}
    />
  </Svg>
);

export default TelegramIcon;
