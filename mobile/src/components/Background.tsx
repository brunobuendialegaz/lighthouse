import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import {
  BEAT_DURATION_MS,
  REST_FADE_MS,
  type BeatColor,
  type BeatEvent,
} from '../logic/beat';

interface Props {
  restColor: BeatColor | null;
  beat: BeatEvent | null;
  onBeatEnd: (beat: BeatEvent) => void;
}

const LIGHT_RGB: Record<BeatColor, string> = {
  ask: '255,178,36',
  fail: '255,92,92',
  done: '61,214,140',
};

const REST_L1 = 0.38;
const REST_L2 = 0.12;

const BEAT_OFFSETS = [0, 0.12, 0.3, 0.45, 0.65, 0.78, 1];
const BEAT_SCALES = [1, 1.35, 0.95, 1.35, 0.95, 1.2, 1];

function lightGradient(color: BeatColor): string {
  const rgb = LIGHT_RGB[color];
  return `radial-gradient(closest-side, rgba(${rgb},0.95), rgba(${rgb},0.45) 45%, rgba(${rgb},0) 100%)`;
}

export function Background({ restColor, beat, onBeatEnd }: Props) {
  const [progress] = useState(() => new Animated.Value(0));
  const [restL1] = useState(() => new Animated.Value(0));
  const [restL2] = useState(() => new Animated.Value(0));
  const restColorRef = useRef(restColor);
  const onBeatEndRef = useRef(onBeatEnd);

  useEffect(() => {
    restColorRef.current = restColor;
    onBeatEndRef.current = onBeatEnd;
  }, [restColor, onBeatEnd]);

  const beatEndL1 = beat && restColor === beat.color ? REST_L1 : 0;
  const beatEndL2 = beat && restColor === beat.color ? REST_L2 : 0;

  const beatL1Opacity = progress.interpolate({
    inputRange: BEAT_OFFSETS,
    outputRange: [beatEndL1, 0.95, 0.2, 0.95, 0.2, 0.7, beatEndL1],
  });
  const beatL2Opacity = progress.interpolate({
    inputRange: BEAT_OFFSETS,
    outputRange: [beatEndL2, 0.95, 0.2, 0.95, 0.2, 0.7, beatEndL2],
  });
  const beatScale = progress.interpolate({
    inputRange: BEAT_OFFSETS,
    outputRange: BEAT_SCALES,
  });

  useEffect(() => {
    if (!beat) {
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: BEAT_DURATION_MS,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (!finished) {
        return;
      }
      const restNow = restColorRef.current;
      if (restNow === beat.color) {
        restL1.setValue(REST_L1);
        restL2.setValue(REST_L2);
      } else {
        restL1.setValue(0);
        restL2.setValue(0);
      }
      onBeatEndRef.current(beat);
    });
    return () => {
      animation.stop();
    };
  }, [beat, progress, restL1, restL2]);

  useEffect(() => {
    if (beat) {
      restL1.setValue(0);
      restL2.setValue(0);
      return;
    }
    const targetL1 = restColor ? REST_L1 : 0;
    const targetL2 = restColor ? REST_L2 : 0;
    const animation = Animated.parallel([
      Animated.timing(restL1, {
        toValue: targetL1,
        duration: REST_FADE_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(restL2, {
        toValue: targetL2,
        duration: REST_FADE_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => {
      animation.stop();
    };
  }, [beat, restColor, restL1, restL2]);

  return (
    <View pointerEvents="none" style={styles.fill}>
      <View style={[styles.ambient, styles.ambient1]} />
      <View style={[styles.ambient, styles.ambient2]} />

      {!beat && restColor && (
        <>
          <Animated.View
            style={[
              styles.l1,
              { backgroundImage: lightGradient(restColor), opacity: restL1 },
            ]}
          />
          <Animated.View
            style={[
              styles.l2,
              { backgroundImage: lightGradient(restColor), opacity: restL2 },
            ]}
          />
        </>
      )}

      {beat && (
        <>
          <Animated.View
            style={[
              styles.l1,
              {
                backgroundImage: lightGradient(beat.color),
                opacity: beatL1Opacity,
                transform: [{ scale: beatScale }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.l2,
              {
                backgroundImage: lightGradient(beat.color),
                opacity: beatL2Opacity,
                transform: [{ scale: beatScale }],
              },
            ]}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
  ambient: {
    position: 'absolute',
    width: 600,
    height: 500,
    backgroundImage: 'radial-gradient(closest-side, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0) 100%)',
  },
  ambient1: {
    left: -200,
    top: -200,
  },
  ambient2: {
    left: 500,
    top: 120,
  },
  l1: {
    position: 'absolute',
    left: -260,
    top: -250,
    width: 700,
    height: 540,
  },
  l2: {
    position: 'absolute',
    left: 330,
    top: 90,
    width: 640,
    height: 520,
  },
});
