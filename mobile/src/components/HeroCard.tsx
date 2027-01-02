import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Thread } from '../types';
import type { HeroState } from '../logic/sortThreads';
import { formatHeroHeadline } from '../logic/timeText';
import { colors, heroPalettes, useFontFamilies, withAlpha } from '../theme';
import { Icon, type IconKind } from './Icon';

interface Props {
  thread: Thread;
  state: HeroState;
  now: number;
  onAction: () => void;
}

const iconByState: Record<HeroState, IconKind> = {
  asks: 'ask',
  asks_muted: 'ask',
  failed: 'fail',
  done: 'done',
};

export function HeroCard({ thread, state, now, onAction }: Props) {
  const fonts = useFontFamilies();
  const palette = heroPalettes[state];
  const actionLabel = state === 'asks' || state === 'asks_muted' ? 'Ver la pregunta' : 'Marcar como visto';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: withAlpha(palette.accent, 0.2),
          borderColor: withAlpha(palette.accent, 0.8),
        },
      ]}
    >
      <View style={styles.header}>
        <Icon kind={iconByState[state]} color={palette.accent} size={18} />
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          style={[styles.headline, { fontFamily: fonts.semibold, color: palette.headline }]}
        >
          {formatHeroHeadline(state, thread.host, thread.updatedAt, now)}
        </Text>
      </View>

      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[styles.title, { fontFamily: fonts.semibold }]}
      >
        {thread.title}
      </Text>

      <Pressable
        onPress={onAction}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <Text allowFontScaling={false} style={[styles.buttonText, { fontFamily: fonts.semibold }]}>
          {actionLabel}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 166,
    borderWidth: 1,
    borderRadius: 22,
    paddingLeft: 22,
    paddingRight: 21,
    paddingTop: 19,
    overflow: 'hidden',
  },
  header: {
    height: 22,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headline: {
    flex: 1,
    marginLeft: 12,
    fontSize: 15,
    lineHeight: 20,
  },
  title: {
    marginTop: 11,
    color: colors.white,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
  },
  button: {
    marginTop: 14,
    width: 200,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: {
    opacity: 0.78,
  },
  buttonText: {
    color: colors.ink,
    fontSize: 16,
    lineHeight: 20,
  },
});
