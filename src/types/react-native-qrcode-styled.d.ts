declare module 'react-native-qrcode-styled' {
  import { Component } from 'react';
  import { ViewStyle } from 'react-native';

  interface QRCodeProps {
    data: string;
    style?: ViewStyle;
    pieceSize?: number;
    pieceBorderRadius?: number;
    isPiecesGlued?: boolean;
    color?: string;
  }

  export default class QRCode extends Component<QRCodeProps> {}
} 