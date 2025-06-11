import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import COLORS from '@/assets/colors';

interface SmallTokenGraphProps {
    data: number[];
    width?: number | string;
    height?: number;
    strokeWidth?: number;
    isPositive?: boolean;
}

const SmallTokenGraph: React.FC<SmallTokenGraphProps> = ({
    data,
    width = 60,
    height = 30,
    strokeWidth = 1.5,
    isPositive = true,
}) => {
    // Convert width to number for calculations, default to 60 if percentage
    const numericWidth = typeof width === 'string' ? 60 : width;

    const pathData = useMemo(() => {
        if (!data || data.length < 2) return '';

        const minValue = Math.min(...data);
        const maxValue = Math.max(...data);
        const range = maxValue - minValue;

        if (range === 0) {
            // If all values are the same, draw a flat line in the middle
            const y = height / 2;
            return `M0,${y} L${numericWidth},${y}`;
        }

        const step = numericWidth / (data.length - 1);

        let path = '';

        data.forEach((value, index) => {
            const x = index * step;
            const y = height - ((value - minValue) / range) * height;

            if (index === 0) {
                path += `M${x},${y}`;
            } else {
                path += ` L${x},${y}`;
            }
        });

        return path;
    }, [data, numericWidth, height]);

    const strokeColor = isPositive ? COLORS.brandPrimary : '#FF6B6B';
    const gradientId = `gradient-${isPositive ? 'positive' : 'negative'}`;

    if (!data || data.length < 2 || !pathData) {
        // Return a flat line for no data
        return (
            <View style={[styles.container, { width, height }]}>
                <Svg width="100%" height={height}>
                    <Path
                        d={`M0,${height / 2} L${numericWidth},${height / 2}`}
                        stroke={COLORS.greyMid}
                        strokeWidth={strokeWidth}
                        fill="none"
                    />
                </Svg>
            </View>
        );
    }

    return (
        <View style={[styles.container, { width, height }]}>
            <Svg width="100%" height={height}>
                <Defs>
                    <SvgLinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                        <Stop offset="0%" stopColor={strokeColor} stopOpacity="0.8" />
                        <Stop offset="100%" stopColor={strokeColor} stopOpacity="1" />
                    </SvgLinearGradient>
                </Defs>
                <Path
                    d={pathData}
                    stroke={`url(#${gradientId})`}
                    strokeWidth={strokeWidth}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </Svg>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        justifyContent: 'center',
        alignItems: 'center',
    },
});

export default React.memo(SmallTokenGraph); 