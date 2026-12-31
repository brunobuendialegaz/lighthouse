import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HostCard } from '../components/HostCard';
import { ThreadCard } from '../components/ThreadCard';
import { mockHosts, mockThreads } from '../data/mock';
import { getThreadState, getVisibleThreads } from '../logic/sortThreads';
import { colors } from '../theme';

function formatClock(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function waitingText(count: number): string {
  if (count === 0) {
    return 'Nada te espera';
  }
  if (count === 1) {
    return '1 te espera';
  }
  return `${count} te esperan`;
}

export function PanelScreen() {
  const [seenIds, setSeenIds] = useState<ReadonlySet<string>>(new Set());
  const [clock, setClock] = useState(() => new Date());

  // Cada 30 s refresca la hora y, de paso, los "hace N min" de las tarjetas.
  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const visibleThreads = useMemo(() => getVisibleThreads(mockThreads, seenIds), [seenIds]);
  const waitingCount = visibleThreads.filter(
    (thread) => getThreadState(thread, seenIds) === 'asks'
  ).length;

  function markSeen(id: string) {
    setSeenIds((previous) => {
      if (previous.has(id)) {
        return previous;
      }
      const next = new Set(previous);
      next.add(id);
      return next;
    });
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'right', 'bottom', 'left']}>
      <View style={styles.columns}>
        {/* Mitad izquierda: hilos de T3 */}
        <View style={styles.column}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Hilos de T3</Text>
            <View style={[styles.counter, waitingCount > 0 && styles.counterActive]}>
              <Text style={[styles.counterText, waitingCount > 0 && styles.counterTextActive]}>
                {waitingText(waitingCount)}
              </Text>
            </View>
          </View>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator
          >
            {visibleThreads.map((thread) => (
              <ThreadCard
                key={thread.id}
                thread={thread}
                state={getThreadState(thread, seenIds)}
                onPress={() => markSeen(thread.id)}
              />
            ))}
          </ScrollView>
        </View>

        {/* Mitad derecha: recursos de los equipos */}
        <View style={[styles.column, styles.rightColumn]}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Recursos</Text>
            <Text style={styles.clock}>{formatClock(clock)}</Text>
          </View>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {mockHosts.map((host) => (
              <HostCard key={host.name} host={host} />
            ))}
          </ScrollView>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  columns: {
    flex: 1,
    flexDirection: 'row',
  },
  column: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    minWidth: 0,
  },
  rightColumn: {
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    minHeight: 28,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  counter: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    backgroundColor: colors.surfaceAlt,
  },
  counterActive: {
    backgroundColor: colors.amber,
  },
  counterText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  counterTextActive: {
    color: '#1f1502',
  },
  clock: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  list: {
    flex: 1,
  },
  listContent: {
    gap: 8,
    paddingBottom: 8,
  },
});
