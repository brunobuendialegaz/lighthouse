import { StyleSheet, Text, View } from 'react-native';
import type { Host } from '../types';
import { colors } from '../theme';
import { MeterBar } from './MeterBar';

interface Props {
  host: Host;
}

// Verde hasta 60 %, ámbar hasta 85 %, rojo por encima.
function usageColor(percent: number): string {
  if (percent >= 85) {
    return colors.red;
  }
  if (percent >= 60) {
    return colors.amber;
  }
  return colors.green;
}

export function HostCard({ host }: Props) {
  const ramPercent = host.ramTotalGb > 0 ? (host.ramUsedGb / host.ramTotalGb) * 100 : 0;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.nameRow}>
          <View style={[styles.dot, { backgroundColor: host.online ? colors.green : colors.gray }]} />
          <Text style={styles.name}>{host.name}</Text>
        </View>
        {host.online ? <Text style={styles.online}>en línea</Text> : null}
      </View>

      {host.online ? (
        <View style={styles.meters}>
          <MeterBar label="CPU" valueText={`${host.cpuPercent}%`} percent={host.cpuPercent} color={usageColor(host.cpuPercent)} />
          <MeterBar
            label="RAM"
            valueText={`${host.ramUsedGb.toFixed(1)} / ${host.ramTotalGb.toFixed(1)} GB`}
            percent={ramPercent}
            color={usageColor(ramPercent)}
          />
          <MeterBar label="Disco" valueText={`${host.diskPercent}%`} percent={host.diskPercent} color={usageColor(host.diskPercent)} />
          <MeterBar label="Temp." valueText={`${host.tempC} °C`} percent={host.tempC} color={usageColor(host.tempC)} />
        </View>
      ) : (
        <Text style={styles.offline}>Sin conexión</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  name: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  online: {
    color: colors.green,
    fontSize: 11,
    fontWeight: '600',
  },
  meters: {
    gap: 6,
  },
  offline: {
    color: colors.textMuted,
    fontSize: 13,
    paddingVertical: 6,
  },
});
