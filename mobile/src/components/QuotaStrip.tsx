import { StyleSheet, Text, View } from 'react-native';
import type { Quota, QuotaProvider } from '../types';
import { getQuotaView } from '../logic/quota';
import { colors, useFontFamilies, withAlpha } from '../theme';

interface Props {
  quotas: readonly Quota[];
  now: number;
}

const PROVIDER_META: Record<QuotaProvider, { name: string; color: string }> = {
  claude: { name: 'Claude', color: colors.claude },
  opencode: { name: 'OpenCode', color: colors.opencode },
  antigravity: { name: 'Antigravity', color: colors.antigravity },
};

export function QuotaStrip({ quotas, now }: Props) {
  const fonts = useFontFamilies();

  return (
    <View style={styles.row}>
      {quotas.map((quota) => {
        const meta = PROVIDER_META[quota.provider];
        const view = getQuotaView(quota, now);
        const fillWidth = view.fillPercent === null ? '0%' : `${view.fillPercent}%`;
        const markerLeft = view.markerPercent === null ? '0%' : `${view.markerPercent}%`;

        return (
          <View key={quota.provider} style={styles.quota}>
            <View style={styles.labels}>
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                style={[styles.name, { fontFamily: fonts.semibold }]}
              >
                {meta.name}
              </Text>
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                style={[styles.value, { fontFamily: fonts.regular }]}
              >
                {view.valueText}
              </Text>
            </View>

            <View style={styles.track}>
              {view.fillPercent !== null && view.fillPercent > 0 && (
                <View
                  style={[styles.fill, { width: fillWidth, backgroundColor: meta.color }]}
                />
              )}
              {view.markerPercent !== null && (
                <View style={[styles.marker, { left: markerLeft }]} />
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: 31,
    flexDirection: 'row',
    gap: 24,
  },
  quota: {
    flex: 1,
    minWidth: 0,
  },
  labels: {
    height: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  name: {
    color: colors.white,
    fontSize: 13,
    lineHeight: 16,
  },
  value: {
    color: colors.white,
    opacity: 0.7,
    fontSize: 13,
    lineHeight: 16,
  },
  track: {
    marginTop: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: withAlpha(colors.white, 0.14),
  },
  fill: {
    height: 6,
    borderRadius: 3,
  },
  marker: {
    position: 'absolute',
    top: -3,
    width: 2,
    height: 12,
    marginLeft: -1,
    borderRadius: 1,
    backgroundColor: colors.white,
  },
});
