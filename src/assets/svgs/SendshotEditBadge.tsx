import React from 'react';
import { SvgXml } from 'react-native-svg';

type Props = { width?: number; height?: number };

const SendshotEditBadge: React.FC<Props> = ({ width = 37, height = 37 }) => {
  const xml = `
  <svg width="${width}" height="${height}" viewBox="0 0 37 37" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="0.535156" y="0.460938" width="36" height="36" rx="18" fill="#00B3FF" fill-opacity="0.5"/>
    <rect x="1.01727" y="0.943054" width="35.0358" height="35.0358" rx="17.5179" stroke="white" stroke-opacity="0.4" stroke-width="0.964233" stroke-dasharray="2 2"/>
    <path d="M23.6499 17.8242L16.4155 25.0586C16.3449 25.1292 16.2563 25.1798 16.1597 25.2051L11.853 26.3301C11.6599 26.3805 11.4542 26.3246 11.313 26.1836C11.1718 26.0424 11.1161 25.8367 11.1665 25.6436L12.2915 21.3359C12.3168 21.2394 12.3675 21.1516 12.438 21.0811L19.6724 13.8467L23.6499 17.8242ZM23.1772 10.5742C23.3263 10.5742 23.4692 10.6339 23.5747 10.7393L26.7573 13.9209C26.9769 14.1405 26.9768 14.4971 26.7573 14.7168L24.4448 17.0283L20.4673 13.0508L22.7798 10.7393C22.8853 10.6339 23.0282 10.5742 23.1772 10.5742ZM20.4673 13.0508L19.6724 13.8467L19.6694 13.8438L20.4644 13.0479L20.4673 13.0508Z" fill="white"/>
  </svg>`;
  return <SvgXml xml={xml} width={width} height={height} />;
};

export default SendshotEditBadge;

