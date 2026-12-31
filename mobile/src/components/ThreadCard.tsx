import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Thread } from '../types';
import type { ThreadState } from '../logic/sortThreads';
import { colors, stateColors } from '../theme';

interface Props {
  thread: Thread;
  state: ThreadState;
  onPress: () => void;
}

const stateLabels: Record<ThreadState, string> = {
  asks: 'Pregunta',
  failed: 'Falló',
  done: 'Terminado',
  running: 'Trabajando',
  background: 'Segundo plano',
  seen: 'Visto',
};

function formatRelative(updatedAt: number): string {
  const minutes = Math.max(0, Math.floor((Date.now() - updatedAt) / 60_000));
  if (minutes < 1) {
    return 'hace un momento';
  }
  if (minutes < 60) {
    return `hace ${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `hace ${hours} h`;
  }
  return `hace ${Math.floor(hours / 24)} d`;
}

export function ThreadCard({ thread, state, onPress }: Props) {
  const palette = stateColors[state];
  // Solo los hilos terminados o fallidos se pueden marcar como vistos.
  const canMarkSeen = state === 'done' || state === 'failed';

  return (
    <Pressable
      onPress={onPress}
      disabled={!canMarkSeen}
      accessibilityRole={canMarkSeen ? 'button' : undefined}
      accessibilityHint={canMarkSeen ? 'Marca el hilo como visto' : undefined}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: palette.background,
          borderColor: palette.border,
          borderLeftColor: palette.accent,
        },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.topRow}>
        <Text style={[styles.title, { color: palette.title }]} numberOfLines={1}>
          {thread.title}
        </Text>
        <View style={[styles.badge, { backgroundColor: palette.badgeBackground }]}>
          <Text style={[styles.badgeText, { color: palette.badgeText }]}>{stateLabels[state]}</Text>
        </View>
      </View>

      <Text style={[styles.detail, { color: palette.detail }]} numberOfLines={1}>
        {thread.detail}
      </Text>

      <View style={styles.metaRow}>
        <Text style={styles.meta}>{thread.host}</Text>
        <Text style={styles.meta}>· {formatRelative(thread.updatedAt)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderLeftWidth: 4,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 3,
  },
  pressed: {
    opacity: 0.7,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  badge: {
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  detail: {
    fontSize: 12,
    lineHeight: 16,
  },
  metaRow: {
    flexDirection: 'row',
    gap: 5,
  },
  meta: {
    color: colors.textFaint,
    fontSize: 11,
  },
});
