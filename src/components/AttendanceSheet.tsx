import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api/backend';
import { Coords } from '../api/types';
import { useApp } from '../store/AppContext';
import { colors, radius, spacing, type } from '../theme';
import { distanceMeters, distanceLabel } from '../lib/utils';
import { Badge, Button, Sheet } from './ui';

const ACCURACY_LIMIT_M = 100;

type Phase = 'locating' | 'ready' | 'error';

export function AttendanceSheet({
  visible,
  mode,
  onClose,
  onDone,
}: {
  visible: boolean;
  mode: 'in' | 'out';
  onClose: () => void;
  onDone: () => void;
}) {
  const { snapshot, checkIn, checkOut, canCheckOut } = useApp();
  const [phase, setPhase] = React.useState<Phase>('locating');
  const [coords, setCoords] = React.useState<Coords | null>(null);

  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const site = snapshot?.site;

  const capture = React.useCallback(async () => {
    setPhase('locating');
    setCoords(null);
    setError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setPhase('error');
        setError(
          'Location permission is off. Enable it in Settings — check-in needs your position to verify you are on site.',
        );
        return;
      }
      const position = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('TIMEOUT')), 12000),
        ),
      ]);
      const next: Coords = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy ?? null,
        mocked: (position.coords as { mocked?: boolean }).mocked === true,
      };
      setCoords(next);
      setPhase('ready');
    } catch (e) {
      setPhase('error');
      setError(
        e instanceof Error && e.message === 'TIMEOUT'
          ? 'Could not get a GPS fix. Step into the open and try again.'
          : 'Could not read your location. Check that GPS is on and try again.',
      );
    }
  }, []);

  React.useEffect(() => {
    if (visible) void capture();
  }, [visible, capture]);

  const distance = site && coords ? distanceMeters(site, coords) : null;
  const accuracyOk = coords?.accuracy == null || coords.accuracy <= ACCURACY_LIMIT_M;
  const insideFence = site && distance != null ? distance <= site.radiusM : false;
  const canSubmit =
    phase === 'ready' && insideFence && accuracyOk && coords != null && !coords.mocked;

  const submit = async () => {
    if (!coords) return;
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'in') await checkIn(coords);
      else await checkOut(coords);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not record attendance. Try again.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={submitting ? () => undefined : onClose}
      title={mode === 'in' ? 'Check in' : 'Check out'}
    >
      <Text style={[type.small, { color: colors.ink3, marginBottom: spacing.lg }]}>
        {site ? site.name : 'Site'} · permitted within {site?.radiusM ?? 0} m of the site centre.
      </Text>

      <View style={styles.locationCard}>
        {phase === 'locating' ? (
          <View style={styles.centerRow}>
            <ActivityIndicator color={colors.navy} />
            <Text style={[type.body, { color: colors.ink2, marginLeft: 10 }]}>
              Getting your position…
            </Text>
          </View>
        ) : phase === 'error' ? (
          <View>
            <View style={styles.centerRow}>
              <MaterialCommunityIcons
                name="crosshairs-gps"
                size={20}
                color={colors.danger}
              />
              <Text style={[type.bodyStrong, { color: colors.ink, marginLeft: 8 }]}>
                Location unavailable
              </Text>
            </View>
            <Text style={[type.small, { color: colors.ink3, marginTop: 8 }]}>{error}</Text>
            <View style={{ marginTop: spacing.md }}>
              <Button label="Try again" variant="secondary" size="md" onPress={capture} icon="refresh" />
            </View>
          </View>
        ) : (
          <>
            <View style={styles.distanceRow}>
              <View style={{ flex: 1 }}>
                <Text style={[type.caption, { color: colors.ink3 }]}>DISTANCE TO SITE</Text>
                <Text style={[type.display, { color: colors.ink, marginTop: 2 }]}>
                  {distance != null ? distanceLabel(distance) : '—'}
                </Text>
              </View>
              <Badge
                label={insideFence ? 'Inside site' : 'Outside site'}
                tone={insideFence ? 'success' : 'danger'}
                dot
              />
            </View>

            <View style={styles.metaRow}>
              <View style={styles.metaItem}>
                <MaterialCommunityIcons
                  name="crosshairs"
                  size={14}
                  color={colors.ink3}
                />
                <Text style={[type.small, { color: colors.ink2, marginLeft: 5 }]}>
                  GPS ±{coords?.accuracy != null ? Math.round(coords.accuracy) : '—'} m
                </Text>
              </View>
              <View style={styles.metaItem}>
                <MaterialCommunityIcons
                  name={coords?.mocked ? 'alert-octagon-outline' : 'check-decagram-outline'}
                  size={14}
                  color={coords?.mocked ? colors.danger : colors.success}
                />
                <Text
                  style={[
                    type.small,
                    { color: coords?.mocked ? colors.danger : colors.ink2, marginLeft: 5 },
                  ]}
                >
                  {coords?.mocked ? 'Mock location' : 'Genuine fix'}
                </Text>
              </View>
            </View>

            {!accuracyOk ? (
              <Text style={[type.small, { color: colors.danger, marginTop: 10 }]}>
                GPS accuracy is too low (±{Math.round(coords?.accuracy ?? 0)} m). Move into the open
                and try again.
              </Text>
            ) : !insideFence ? (
              <Text style={[type.small, { color: colors.danger, marginTop: 10 }]}>
                Move closer to the site to record attendance.
              </Text>
            ) : null}
          </>
        )}
      </View>

      {mode === 'out' && !canCheckOut ? (
        <View style={styles.blocked}>
          <MaterialCommunityIcons name="lock-outline" size={16} color={colors.warning} />
          <Text style={[type.small, { color: colors.warning, flex: 1, fontWeight: '600' }]}>
            Submit today’s DPR before checking out. The server enforces this rule.
          </Text>
        </View>
      ) : null}

      {error && phase === 'ready' ? (
        <Text style={[type.small, { color: colors.danger, marginTop: spacing.md, fontWeight: '600' }]}>
          {error}
        </Text>
      ) : null}

      <View style={{ marginTop: spacing.lg, gap: 10 }}>
        <Button
          label={mode === 'in' ? 'Confirm check-in' : 'Confirm check-out'}
          onPress={submit}
          loading={submitting}
          disabled={!canSubmit || (mode === 'out' && !canCheckOut)}
          variant={mode === 'in' ? 'accent' : 'primary'}
          icon={mode === 'in' ? 'login' : 'logout'}
        />
        <Button label="Cancel" onPress={onClose} variant="ghost" size="md" disabled={submitting} />
      </View>


    </Sheet>
  );
}

const styles = StyleSheet.create({
  locationCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceAlt,
    padding: spacing.lg,
  },
  centerRow: { flexDirection: 'row', alignItems: 'center' },
  distanceRow: { flexDirection: 'row', alignItems: 'center' },
  metaRow: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineStrong,
  },
  metaItem: { flexDirection: 'row', alignItems: 'center' },
  blocked: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.warningSoft,
    padding: spacing.md,
    borderRadius: radius.sm,
    marginTop: spacing.lg,
  },
});
