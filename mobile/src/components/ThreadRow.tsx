import { Pressable, StyleSheet, Text } from 'react-native';
import type { Thread } from '../types';
import type { ThreadState } from '../logic/sortThreads';
import { formatRowMeta } from '../logic/timeText';
import { rowPalettes, useFontFamilies } from '../theme';
import { Icon, type IconKind } from './Icon';

interface Props {
  thread: Thread;
  state: ThreadState;
  now: number;
  height: number;
  onPress?: () => void;
}

const iconByState: Record<ThreadState, IconKind> = {
  asks: 'ask',
  asks_muted: 'ask',
  failed: 'fail',
  done: 'done',
  running: 'run',
  seen: 'seen',
};

export function ThreadRow({ thread, state, now, height, onPress }: Props) {
  const fonts = useFontFamilies();
  const palette = rowPalettes[state];

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [
        styles.row,
        {
          height,
          backgroundColor: palette.background,
          borderColor: palette.border,
        },
        pressed && styles.pressed,
      ]}
    >
      <Icon kind={iconByState[state]} color={palette.icon} size={21} />
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[styles.title, { fontFamily: fonts.medium, opacity: palette.titleOpacity }]}
      >
        {thread.title}
      </Text>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[styles.meta, { fontFamily: fonts.regular, opacity: palette.metaOpacity }]}
      >
        {formatRowMeta(thread.host, thread.updatedAt, now)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    paddingLeft: 16,
    paddingRight: 16,
  },
  pressed: {
    opacity: 0.75,
  },
  title: {
    flex: 1,
    marginLeft: 13,
    marginRight: 12,
    color: '#FFFFFF',
    fontSize: 18,
    lineHeight: 23,
  },
  meta: {
    flexShrink: 0,
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 18,
  },
});
