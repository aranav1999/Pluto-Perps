import React, { useState, useEffect } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getTokenRiskReport, TokenRiskReport, getRiskScoreColor, getRiskLevelColor, RiskLevel } from '../../../shared/services/rugCheckService';
import styles from './RiskAnalysisSection.styles';
import COLORS from '@/assets/colors';

interface RiskAnalysisSectionProps {
    tokenAddress: string;
}

const RiskAnalysisSection: React.FC<RiskAnalysisSectionProps> = ({ tokenAddress }) => {
    const { t } = useTranslation();
    const [loading, setLoading] = useState(true);
    const [riskReport, setRiskReport] = useState<TokenRiskReport | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        fetchRiskReport();
    }, [tokenAddress]);

    const fetchRiskReport = async () => {
        setLoading(true);
        setError(null);

        try {
            console.log('[RiskAnalysis] Fetching report for', tokenAddress);
            const report = await getTokenRiskReport(tokenAddress, true);

            if (report) {
                console.log('[RiskAnalysis] Successfully received report');
                setRiskReport(report);
            } else {
                console.log('[RiskAnalysis] No report data received');
                setError(t('tokenDetails.riskAnalysis.unableToRetrieveRiskData'));
            }
        } catch (err) {
            console.error('[RiskAnalysis] Error fetching risk report:', err);
            setError(t('tokenDetails.riskAnalysis.errorLoadingRiskData'));
        } finally {
            setLoading(false);
        }
    };

    // Get risk label based on score
    const getRiskLabel = (score: number): string => {
        if (score < 30) return t('tokenDetails.riskAnalysis.lowRisk');
        if (score < 60) return t('tokenDetails.riskAnalysis.mediumRisk');
        if (score < 80) return t('tokenDetails.riskAnalysis.highRisk');
        return t('tokenDetails.riskAnalysis.criticalRisk');
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color={COLORS.brandPrimary} />
                <Text style={styles.loadingText}>{t('tokenDetails.riskAnalysis.loadingSecurityAnalysis')}</Text>
            </View>
        );
    }

    if (error || !riskReport) {
        return (
            <View style={styles.errorContainer}>
                <Text style={styles.errorText}>{error || t('tokenDetails.riskAnalysis.noRiskDataAvailable')}</Text>
            </View>
        );
    }

    // Format the risk score as a percentage
    const normalizedScore = Math.min(100, Math.max(0, Math.round(riskReport.score_normalised)));
    const scoreColor = getRiskScoreColor(normalizedScore);
    const riskLabel = riskReport.rugged ? t('tokenDetails.riskAnalysis.rugged') : getRiskLabel(normalizedScore);

    return (
        <View style={styles.container}>
            {/* Clean Risk Score Display */}
            <View style={styles.scoreRow}>
                <View style={[styles.scoreBadge, { backgroundColor: scoreColor }]}>
                    <Text style={styles.scoreValue}>{normalizedScore}</Text>
                </View>
                <View style={styles.scoreInfo}>
                    <Text style={[styles.riskLabel, { color: scoreColor }]}>{riskLabel}</Text>
                    <Text style={styles.riskDescription}>
                        {getRiskExplanation(normalizedScore, riskReport.rugged, t)}
                    </Text>
                </View>
            </View>

            {/* Risk Factors - COMMENTED OUT */}
            {/* 
            {riskReport.risks && riskReport.risks.length > 0 && (
                <View style={styles.factorsSection}>
                    <Text style={styles.sectionTitle}>{t('tokenDetails.riskAnalysis.riskFactors')}</Text>
                    {riskReport.risks.slice(0, 3).map((risk, index) => (
                        <View key={index} style={styles.factorRow}>
                            <View style={styles.factorContent}>
                                <Text style={styles.factorName}>{risk.name}</Text>
                                <Text style={styles.factorDescription}>{risk.description}</Text>
                            </View>
                            <View style={[
                                styles.factorBadge,
                                { backgroundColor: getRiskLevelColor(risk.level.toLowerCase() as RiskLevel) }
                            ]}>
                                <Text style={styles.factorLevel}>{risk.level.toUpperCase()}</Text>
                            </View>
                        </View>
                    ))}
                </View>
            )}
            */}

            {/* Top Holders - COMMENTED OUT */}
            {/* 
            {riskReport.topHolders && riskReport.topHolders.length > 0 && (
                <View style={styles.holdersSection}>
                    <Text style={styles.sectionTitle}>
                        {t('tokenDetails.riskAnalysis.topHolders')} ({riskReport.totalHolders?.toLocaleString() || 'N/A'} total)
                    </Text>
                    {riskReport.topHolders.slice(0, 3).map((holder, index) => (
                        <View key={index} style={styles.holderRow}>
                            <Text style={styles.holderAddress}>
                                {holder.address.substring(0, 6)}...{holder.address.substring(holder.address.length - 4)}
                            </Text>
                            <View style={styles.holderInfo}>
                                <View style={styles.holderBarContainer}>
                                    <View
                                        style={[
                                            styles.holderBar,
                                            { 
                                                width: `${Math.min(100, holder.pct)}%`,
                                                backgroundColor: holder.insider ? COLORS.brandPurple : scoreColor
                                            }
                                        ]}
                                    />
                                </View>
                                <Text style={styles.holderPercentage}>{holder.pct.toFixed(1)}%</Text>
                                {holder.insider && <Text style={styles.insiderTag}>INSIDER</Text>}
                            </View>
                        </View>
                    ))}
                </View>
            )}
            */}
        </View>
    );
};

// Helper function to generate risk explanations
function getRiskExplanation(score: number, isRugged: boolean, t: any): string {
    if (isRugged) {
        return 'This token has been flagged as potentially malicious.';
    }

    if (score < 30) {
        return 'Strong security indicators with minimal risk factors detected.';
    } else if (score < 60) {
        return 'Some security concerns present but generally acceptable.';
    } else if (score < 80) {
        return 'Multiple risk factors detected. Exercise caution.';
    } else {
        return 'Critical security issues identified. High risk of loss.';
    }
}

export default RiskAnalysisSection; 