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

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={COLORS.brandPrimary} />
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

    // Get risk label based on score
    const getRiskLabel = (score: number): string => {
        if (score < 30) return t('tokenDetails.riskAnalysis.lowRisk');
        if (score < 60) return t('tokenDetails.riskAnalysis.mediumRisk');
        if (score < 80) return t('tokenDetails.riskAnalysis.highRisk');
        return t('tokenDetails.riskAnalysis.criticalRisk');
    };

    return (
        <View style={styles.container}>
            {/* Risk Score */}
            <View style={styles.scoreSection}>
                <View style={styles.scoreContainer}>
                    <View style={[styles.scoreBadge, { backgroundColor: scoreColor }]}>
                        <Text style={styles.scoreValue}>{normalizedScore}</Text>
                    </View>
                    <Text style={[styles.riskLabel, { color: scoreColor }]}>
                        {riskReport.rugged ? t('tokenDetails.riskAnalysis.rugged') : getRiskLabel(normalizedScore)}
                    </Text>
                </View>

                {riskReport.rugged && (
                    <View style={styles.ruggedBadge}>
                        <Text style={styles.ruggedText}>{t('tokenDetails.riskAnalysis.rugged')}</Text>
                    </View>
                )}
            </View>

            {/* Risk Explanation */}
            <View style={styles.explanationContainer}>
                <Text style={styles.explanationTitle}>{t('tokenDetails.securityAnalysis')}</Text>
                <Text style={styles.explanationText}>
                    {getRiskExplanation(normalizedScore, riskReport.rugged, t)}
                </Text>
            </View>

            {/* Risk Factors */}
            {riskReport.risks && riskReport.risks.length > 0 && (
                <View style={styles.riskFactorsContainer}>
                    <Text style={styles.factorsTitle}>{t('tokenDetails.riskAnalysis.riskFactors')}</Text>

                    {riskReport.risks.map((risk, index) => (
                        <View key={index} style={styles.riskItem}>
                            <View style={styles.riskItemHeader}>
                                <Text style={styles.riskName}>{risk.name}</Text>
                                <View style={[
                                    styles.riskLevelBadge,
                                    { backgroundColor: getRiskLevelColor(risk.level.toLowerCase() as RiskLevel) }
                                ]}>
                                    <Text style={styles.riskLevelText}>{risk.level.toUpperCase()}</Text>
                                </View>
                            </View>
                            <Text style={styles.riskDescription}>{risk.description}</Text>
                        </View>
                    ))}
                </View>
            )}

            {/* Distribution Section */}
            {riskReport.topHolders && riskReport.topHolders.length > 0 && (
                <View style={styles.holdersContainer}>
                    <Text style={styles.holdersTitle}>{t('tokenDetails.riskAnalysis.topHolders')}</Text>
                    <Text style={styles.holdersSubtitle}>
                        {t('tokenDetails.riskAnalysis.totalHolders')}: {riskReport.totalHolders?.toLocaleString() || t('common.na')}
                    </Text>

                    {riskReport.topHolders.slice(0, 5).map((holder, index) => (
                        <View key={index} style={styles.holderItem}>
                            <Text style={styles.holderAddress} numberOfLines={1}>
                                {holder.address.substring(0, 4)}...{holder.address.substring(holder.address.length - 4)}
                            </Text>
                            <View style={styles.holderBarContainer}>
                                <View
                                    style={[
                                        styles.holderBar,
                                        { width: `${Math.min(100, holder.pct)}%` },
                                        holder.insider && styles.insiderBar
                                    ]}
                                />
                            </View>
                            <Text style={styles.holderPercentage}>
                                {holder.pct.toFixed(2)}%
                            </Text>
                            {holder.insider && (
                                <View style={styles.insiderBadge}>
                                    <Text style={styles.insiderText}>{t('tokenDetails.riskAnalysis.insider')}</Text>
                                </View>
                            )}
                        </View>
                    ))}
                </View>
            )}
        </View>
    );
};

// Helper function to generate risk explanations
function getRiskExplanation(score: number, isRugged: boolean, t: any): string {
    if (isRugged) {
        return t('tokenDetails.riskAnalysis.explanations.rugged');
    }

    if (score < 30) {
        return t('tokenDetails.riskAnalysis.explanations.lowRisk');
    } else if (score < 60) {
        return t('tokenDetails.riskAnalysis.explanations.mediumRisk');
    } else if (score < 80) {
        return t('tokenDetails.riskAnalysis.explanations.highRisk');
    } else {
        return t('tokenDetails.riskAnalysis.explanations.criticalRisk');
    }
}

export default RiskAnalysisSection; 