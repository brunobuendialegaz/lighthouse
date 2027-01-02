import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import type { Host } from '../types';
import {
  getColumnFillHeight,
  getRamPercent,
  getTempLevel,
  getUsageLevel,
} from '../logic/levels';
import { colors, useFontFamilies, withAlpha } from '../theme';

interface Props {
  host: Host;
  onNamePress: () => void;
}

const BAR_LABELS = ['CPU', 'RAM', 'Disco'] as const;

export function HostPanel({ host, onNamePress }: Props) {
  const fonts = useFontFamilies();
  const [cardHeight, setCardHeight] = useState(160);
  const trackHeight = Math.max(0, cardHeight - 56);
  const offline = !host.online;

  const tempLevel = getTempLevel(host.tempC);
  const tempColor =
    tempLevel === 'warn' ? colors.ask : tempLevel === 'crit' ? colors.fail : colors.white;
  const tempText = host.tempC === null ? '—' : `${host.tempC}°`;
  const tempFont = tempLevel === 'normal' ? fonts.light : fonts.medium;

  const values = [host.cpuPercent, getRamPercent(host), host.diskPercent];

  function handleLayout(event: LayoutChangeEvent) {
    setCardHeight(event.nativeEvent.layout.height);
  }

  return (
    <View style={[styles.card, offline && styles.offlineCard]} onLayout={handleLayout}>
      <View style={styles.left}>
        <Pressable
          onPress={onNamePress}
          hitSlop={{ top: 24, bottom: 24, left: 24, right: 24 }}
          accessibilityRole="button"
          accessibilityLabel={`Cambiar de escena desde ${host.name}`}
          style={styles.nameButton}
        >
          <Text allowFontScaling={false} style={[styles.name, { fontFamily: fonts.semibold }]}>
            {host.name}
          </Text>
        </Pressable>

        {offline ? (
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[styles.offlineText, { fontFamily: fonts.medium }]}
          >
            Sin conexión
          </Text>
        ) : (
          <>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.temp, { fontFamily: tempFont, color: tempColor }]}
            >
              {tempText}
            </Text>
            <Text allowFontScaling={false} style={[styles.tempLabel, { fontFamily: fonts.regular }]}>
              temperatura
            </Text>
          </>
        )}
      </View>

      <View style={styles.bars}>
        {BAR_LABELS.map((label, index) => {
          const value = values[index];
          const level = getUsageLevel(value);
          const fillHeight = getColumnFillHeight(value, trackHeight);
          const fillColor =
            level === 'warn' ? colors.ask : level === 'crit' ? colors.fail : colors.grey;

          return (
            <View key={label} style={styles.barColumn}>
              <View style={[styles.track, { height: trackHeight }]}>
                {!offline && fillHeight !== null && (
                  <View style={[styles.fill, { height: fillHeight, backgroundColor: fillColor }]} />
                )}
              </View>
              <Text allowFontScaling={false} style={[styles.barLabel, { fontFamily: fonts.regular }]}>
                {label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: withAlpha(colors.white, 0.14),
    borderRadius: 22,
    backgroundColor: withAlpha(colors.white, 0.07),
    paddingLeft: 16,
    paddingRight: 24,
    paddingTop: 14,
    paddingBottom: 12,
  },
  offlineCard: {
    opacity: 0.45,
  },
  left: {
    flex: 1,
    minWidth: 0,
  },
  nameButton: {
    alignSelf: 'flex-start',
    marginLeft: 2,
  },
  name: {
    color: colors.white,
    fontSize: 16,
    lineHeight: 20,
  },
  temp: {
    marginTop: 8,
    fontSize: 48,
    lineHeight: 56,
    letterSpacing: -1.44,
  },
  tempLabel: {
    marginTop: 8,
    marginLeft: 2,
    color: colors.white,
    opacity: 0.65,
    fontSize: 13,
    lineHeight: 16,
  },
  offlineText: {
    marginTop: 8,
    color: colors.white,
    fontSize: 18,
    lineHeight: 24,
  },
  bars: {
    width: 98,
    flexDirection: 'row',
    gap: 16,
    marginTop: 4,
  },
  barColumn: {
    width: 22,
    alignItems: 'center',
  },
  track: {
    width: 22,
    borderRadius: 11,
    backgroundColor: withAlpha(colors.white, 0.1),
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    borderRadius: 11,
  },
  barLabel: {
    marginTop: 8,
    width: 36,
    color: colors.white,
    opacity: 0.7,
    fontSize: 13,
    lineHeight: 16,
    textAlign: 'center',
  },
});
