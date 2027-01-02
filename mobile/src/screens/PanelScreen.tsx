import { useEffect, useMemo, useReducer, useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Background } from '../components/Background';
import { HeroCard } from '../components/HeroCard';
import { HostPanel } from '../components/HostPanel';
import { QuotaStrip } from '../components/QuotaStrip';
import { ThreadRow } from '../components/ThreadRow';
import { buildScene, SCENE_COUNT } from '../data/mock';
import {
  beatReducer,
  colorForHeroState,
  hasUnmutedQuestion,
  initialBeatState,
  QUESTION_BEAT_INTERVAL_MS,
  type BeatEvent,
} from '../logic/beat';
import { getThreadLayout, getThreadState } from '../logic/sortThreads';
import { useBurnInGuard } from '../screen/useBurnInGuard';
import { colors } from '../theme';

export function PanelScreen() {
  const insets = useSafeAreaInsets();
  const { offsetX, offsetY } = useBurnInGuard();

  const [initial] = useState(() => {
    const timestamp = Date.now();
    return { now: timestamp, scene: buildScene(0, timestamp) };
  });
  const [now, setNow] = useState(initial.now);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [scene, setScene] = useState(initial.scene);
  const [seenIds, setSeenIds] = useState<ReadonlySet<string>>(
    () => new Set(initial.scene.seenIds)
  );
  const [mutedIds, setMutedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [beatState, beatDispatch] = useReducer(
    beatReducer,
    undefined,
    () => initialBeatState()
  );

  // Un tic de 30 s refresca los textos de tiempo.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // Reducir movimiento se consulta al arrancar y se escucha si cambia.
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (alive) {
          beatDispatch({ type: 'reduceMotion', value });
        }
      })
      .catch(() => {
        if (alive) {
          beatDispatch({ type: 'reduceMotion', value: false });
        }
      });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      beatDispatch({ type: 'reduceMotion', value });
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    beatDispatch({
      type: 'sync',
      nowMs: now,
      threads: scene.threads,
      seenIds,
      mutedIds,
    });
  }, [now, scene, seenIds, mutedIds]);

  const hasQuestion = useMemo(
    () => hasUnmutedQuestion(scene.threads, seenIds, mutedIds),
    [scene.threads, seenIds, mutedIds]
  );

  // Latido ámbar cada 60 s mientras haya una pregunta sin silenciar.
  useEffect(() => {
    if (!hasQuestion) {
      return;
    }
    const anchor = beatState.questionAnchorMs;
    const delay =
      anchor === null ? 0 : Math.max(0, anchor + QUESTION_BEAT_INTERVAL_MS - Date.now());
    const timer = setTimeout(() => {
      beatDispatch({
        type: 'sync',
        // Android puede disparar 1 ms antes; sin esto el latido se retrasaría.
        nowMs: Math.max(Date.now(), anchor === null ? 0 : anchor + QUESTION_BEAT_INTERVAL_MS),
        threads: scene.threads,
        seenIds,
        mutedIds,
      });
    }, delay);
    return () => clearTimeout(timer);
  }, [hasQuestion, beatState.questionAnchorMs, scene.threads, seenIds, mutedIds]);

  const layout = useMemo(
    () => getThreadLayout(scene.threads, seenIds, mutedIds),
    [scene.threads, seenIds, mutedIds]
  );
  const restColor = colorForHeroState(layout.heroState);

  function muteThread(id: string) {
    if (mutedIds.has(id)) {
      return;
    }
    const next = new Set(mutedIds);
    next.add(id);
    setMutedIds(next);
    beatDispatch({
      type: 'mute',
      threadId: id,
      nowMs: Date.now(),
      threads: scene.threads,
      seenIds,
      mutedIds: next,
    });
  }

  function markSeen(id: string) {
    if (seenIds.has(id)) {
      return;
    }
    const next = new Set(seenIds);
    next.add(id);
    setSeenIds(next);
    beatDispatch({
      type: 'markSeen',
      threadId: id,
      nowMs: Date.now(),
      threads: scene.threads,
      seenIds: next,
      mutedIds,
    });
  }

  function goToNextScene() {
    const nextIndex = (sceneIndex + 1) % SCENE_COUNT;
    const nextNow = Date.now();
    const nextScene = buildScene(nextIndex, nextNow);
    const nextSeen = new Set(nextScene.seenIds);
    const nextMuted = new Set<string>();
    setSceneIndex(nextIndex);
    setNow(nextNow);
    setScene(nextScene);
    setSeenIds(nextSeen);
    setMutedIds(nextMuted);
    beatDispatch({
      type: 'scene',
      nowMs: nextNow,
      threads: nextScene.threads,
      seenIds: nextSeen,
      mutedIds: nextMuted,
    });
  }

  function handleHeroAction() {
    if (!layout.hero || !layout.heroState) {
      return;
    }
    if (layout.heroState === 'asks') {
      muteThread(layout.hero.id);
    } else if (layout.heroState === 'failed' || layout.heroState === 'done') {
      markSeen(layout.hero.id);
    }
  }

  function handleBeatEnd(beat: BeatEvent) {
    beatDispatch({ type: 'end', beat });
  }

  return (
    <View style={styles.root}>
      <Background
        restColor={restColor}
        beat={beatState.active}
        onBeatEnd={handleBeatEnd}
      />

      <View
        style={[
          styles.content,
          {
            paddingLeft: Math.max(28, insets.left + 2),
            paddingRight: Math.max(28, insets.right + 2),
            paddingTop: Math.max(14, insets.top + 2),
            // La barra de gestos está oculta, pero el Redmi sigue informando 16 de margen:
            // usarlo recortaría la tercera fila.
            paddingBottom: 12,
            transform: [{ translateX: offsetX }, { translateY: offsetY }],
          },
        ]}
      >
        <View style={styles.topRow}>
          <View style={styles.leftColumn}>
            {layout.hero && layout.heroState && (
              <HeroCard
                thread={layout.hero}
                state={layout.heroState}
                now={now}
                onAction={handleHeroAction}
              />
            )}
            <ScrollView
              style={[styles.list, layout.hero && styles.listWithHero]}
              contentContainerStyle={{ gap: layout.hero ? 7 : 4 }}
              showsVerticalScrollIndicator={false}
            >
              {layout.rows.map((thread) => {
                const state = getThreadState(thread, seenIds, mutedIds);
                const onPress =
                  state === 'asks'
                    ? () => muteThread(thread.id)
                    : state === 'failed' || state === 'done'
                      ? () => markSeen(thread.id)
                      : undefined;
                return (
                  <ThreadRow
                    key={thread.id}
                    thread={thread}
                    state={state}
                    now={now}
                    height={layout.hero ? 46 : 62}
                    onPress={onPress}
                  />
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.rightColumn}>
            {scene.hosts.map((host) => (
              <HostPanel key={host.name} host={host} onNamePress={goToNextScene} />
            ))}
          </View>
        </View>

        <QuotaStrip quotas={scene.quotas} now={now} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    gap: 10,
  },
  topRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
    minHeight: 0,
  },
  leftColumn: {
    flex: 540,
    minWidth: 0,
    minHeight: 0,
  },
  rightColumn: {
    flex: 265,
    minWidth: 0,
    minHeight: 0,
    gap: 6,
  },
  list: {
    flex: 1,
  },
  listWithHero: {
    marginTop: 8,
  },
});
