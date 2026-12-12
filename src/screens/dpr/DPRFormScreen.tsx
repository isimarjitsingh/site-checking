import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { MANPOWER_TRADES, WEATHER_OPTIONS } from '../../api/backend';
import { AuthImage, isPdf } from '../../components/AuthImage';
import { PhotoPicker } from '../../components/PhotoPicker';
import {
  AppBar,
  Badge,
  Button,
  Card,
  Chip,
  Input,
  Screen,
  SectionHeader,
} from '../../components/ui';
import { dprStatusMeta } from '../../lib/status';
import { formatDate, formatTime, sum } from '../../lib/utils';
import type { RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, radius, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'DPRForm'>;

const emptyManpower = () =>
  MANPOWER_TRADES.reduce<Record<string, number>>((acc, trade) => {
    acc[trade] = 0;
    return acc;
  }, {});

export default function DPRFormScreen({ navigation, route }: Props) {
  const { snapshot, submitDpr, user, reviewDpr } = useApp();
  const existing = snapshot?.dprs.find((d) => d.id === route.params?.dprId);

  const [workDone, setWorkDone] = React.useState('');
  const [manpower, setManpower] = React.useState<Record<string, number>>(emptyManpower);
  const [materialUsed, setMaterialUsed] = React.useState('');
  const [issues, setIssues] = React.useState('');
  const [weather, setWeather] = React.useState(WEATHER_OPTIONS[0]);
  const [photos, setPhotos] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  if (existing) {
    const reporter = snapshot?.users.find((u) => u.id === existing.userId);
    const meta = dprStatusMeta[existing.status];
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <AppBar
          title={`DPR · ${formatDate(`${existing.workDate}T12:00:00`)}`}
          subtitle={reporter ? reporter.name : 'Report'}
          onBack={() => navigation.goBack()}
          right={<View style={{ width: 8 }} />}
        />
        <Screen edges={[]}>
          <View style={styles.lockedStrip}>
            <MaterialCommunityIcons name="lock-check-outline" size={16} color={colors.ink2} />
            <Text style={[type.small, { color: colors.ink2, flex: 1, marginLeft: 8 }]}>
              Submitted reports are locked. A correction updates this report as a new revision.
            </Text>
            <Badge label={meta.label} tone={meta.tone} />
          </View>

          <Card style={{ marginTop: spacing.lg }}>
            <Text style={[type.caption, { color: colors.ink3 }]}>WORK COMPLETED</Text>
            <Text style={[type.body, { color: colors.ink, marginTop: 8 }]}>
              {existing.workDone}
            </Text>
            <View style={styles.metaGrid}>
              <MetaPair label="Submitted" value={`${formatDate(existing.submittedAt)} · ${formatTime(existing.submittedAt)}`} />
              <MetaPair label="Weather" value={existing.weather} />
              <MetaPair
                label="Manpower"
                value={`${sum(Object.values(existing.manpower))} workers`}
              />
              <MetaPair label="Revision" value={`#${existing.revisionNo}`} />
            </View>
          </Card>

          {existing.materialUsed ? (
            <Card style={{ marginTop: spacing.md }}>
              <Text style={[type.caption, { color: colors.ink3 }]}>MATERIAL USED</Text>
              <Text style={[type.body, { color: colors.ink, marginTop: 8 }]}>
                {existing.materialUsed}
              </Text>
            </Card>
          ) : null}

          {existing.issues ? (
            <Card style={{ marginTop: spacing.md, backgroundColor: colors.warningSoft }}>
              <Text style={[type.caption, { color: colors.warning }]}>ISSUES RAISED</Text>
              <Text style={[type.body, { color: colors.ink, marginTop: 8 }]}>
                {existing.issues}
              </Text>
            </Card>
          ) : null}

          <Card style={{ marginTop: spacing.md }}>
            <Text style={[type.caption, { color: colors.ink3 }]}>MANPOWER BREAKDOWN</Text>
            <View style={{ marginTop: 8, gap: 6 }}>
              {Object.entries(existing.manpower)
                .filter(([, count]) => count > 0)
                .map(([trade, count]) => (
                  <View key={trade} style={styles.manpowerReadRow}>
                    <Text style={[type.body, { color: colors.ink2 }]}>{trade}</Text>
                    <Text style={[type.bodyStrong, { color: colors.ink }]}>{count}</Text>
                  </View>
                ))}
            </View>
          </Card>

          {existing.photos.length > 0 ? (
            <Card style={{ marginTop: spacing.md }}>
              <Text style={[type.caption, { color: colors.ink3 }]}>ATTACHMENTS</Text>
              <View style={styles.photoGrid}>
                {existing.photos.map((uri) =>
                  isPdf(uri) ? (
                    <View key={uri} style={styles.pdfTile}>
                      <MaterialCommunityIcons name="file-pdf-box" size={26} color={colors.danger} />
                      <Text style={[type.caption, { color: colors.ink3 }]}>PDF</Text>
                    </View>
                  ) : (
                    <AuthImage key={uri} uri={uri} style={styles.photo} />
                  ),
                )}
              </View>
            </Card>
          ) : null}

          {user?.role === 'admin' && existing.status === 'submitted' ? (
            <View style={{ marginTop: spacing.lg, gap: 10 }}>
              <Button
                label="Approve DPR"
                icon="check-decagram-outline"
                onPress={async () => {
                  try {
                    await reviewDpr(existing.id, 'approved');
                  } catch (e) {
                    Alert.alert('Could not approve', e instanceof Error ? e.message : 'Try again.');
                  }
                }}
              />
              <Button
                label="Send back for revision"
                variant="outline"
                icon="clipboard-edit-outline"
                onPress={async () => {
                  try {
                    await reviewDpr(existing.id, 'needs_revision');
                    Alert.alert(
                      'Sent back',
                      'Check-out stays locked for this user until a corrected DPR is submitted.',
                    );
                  } catch (e) {
                    Alert.alert('Could not send back', e instanceof Error ? e.message : 'Try again.');
                  }
                }}
              />
            </View>
          ) : null}

          {existing.userId === user?.id ? (
            <View style={{ marginTop: spacing.lg }}>
              <Button
                label="Submit correction (new revision)"
                variant="secondary"
                icon="clipboard-plus-outline"
                onPress={() => navigation.navigate('DPRForm')}
              />
            </View>
          ) : null}
        </Screen>
      </View>
    );
  }

  const totalWorkers = sum(Object.values(manpower));

  const adjust = (trade: string, delta: number) => {
    setManpower((prev) => ({ ...prev, [trade]: Math.max(0, (prev[trade] ?? 0) + delta) }));
  };

  const submit = async () => {
    setError(null);
    if (workDone.trim().length < 15) {
      setError('Describe the work completed today (at least a sentence).');
      return;
    }
    if (totalWorkers === 0) {
      setError('Add today’s manpower — at least one worker.');
      return;
    }
    setSaving(true);
    try {
      await submitDpr({ workDone, manpower, materialUsed, issues, weather, photos });
      Alert.alert(
        'DPR submitted',
        'The report has been sent to the project owner and your check-out is now unlocked.',
        [{ text: 'Done', onPress: () => navigation.goBack() }],
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit the report.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar
        title="Daily progress report"
        subtitle={`${snapshot?.site.name ?? ''} · ${formatDate(new Date().toISOString())}`}
        onBack={() => navigation.goBack()}
        right={<View style={{ width: 8 }} />}
      />
      <Screen edges={[]}>
        <Text style={[type.h3, { color: colors.ink, marginTop: spacing.lg }]}>
          Work completed today
        </Text>
        <Text style={[type.small, { color: colors.ink3, marginTop: 2, marginBottom: spacing.md }]}>
          Be specific: block, level, grid and quantity. This is what the owner reads each evening.
        </Text>

        <Input
          label="Progress description"
          required
          value={workDone}
          onChangeText={setWorkDone}
          placeholder="e.g. Column shuttering completed for grid C1–C6, steel tied for 8 columns…"
          multiline
          maxLength={1200}
        />
        <Input
          label="Material used"
          value={materialUsed}
          onChangeText={setMaterialUsed}
          placeholder="e.g. TMT 1.6 MT, cement 40 bags"
          multiline
        />

        <SectionHeader title={`Manpower · ${totalWorkers} workers`} style={{ marginTop: spacing.sm }} />
        <Card padded={false} style={{ overflow: 'hidden' }}>
          {MANPOWER_TRADES.map((trade, index) => (
            <View
              key={trade}
              style={[
                styles.manpowerRow,
                index < MANPOWER_TRADES.length - 1 && styles.manpowerBorder,
              ]}
            >
              <Text style={[type.body, { color: colors.ink, flex: 1 }]}>{trade}</Text>
              <Stepper
                value={manpower[trade] ?? 0}
                onMinus={() => adjust(trade, -1)}
                onPlus={() => adjust(trade, 1)}
              />
            </View>
          ))}
        </Card>

        <SectionHeader title="Weather" style={{ marginTop: spacing.xl }} />
        <View style={styles.chipWrap}>
          {WEATHER_OPTIONS.map((option) => (
            <Chip
              key={option}
              label={option}
              selected={weather === option}
              onPress={() => setWeather(option)}
            />
          ))}
        </View>

        <SectionHeader title="Issues on site" style={{ marginTop: spacing.xl }} />
        <Input
          value={issues}
          onChangeText={setIssues}
          placeholder="Delays, shortages, safety or quality concerns. Leave blank if none."
          multiline
        />

        <PhotoPicker
          photos={photos}
          onChange={setPhotos}
          label="Site photos"
          hint="Progress photos help the owner verify quantities without a visit."
        />

        {error ? (
          <View style={styles.errorBox}>
            <MaterialCommunityIcons name="alert-circle-outline" size={16} color={colors.danger} />
            <Text style={[type.small, { color: colors.danger, flex: 1, marginLeft: 6, fontWeight: '600' }]}>
              {error}
            </Text>
          </View>
        ) : null}

        <View style={{ marginTop: spacing.lg }}>
          <Button
            label="Submit DPR"
            onPress={submit}
            loading={saving}
            icon="send-check-outline"
          />
        </View>
        <Text style={[type.small, { color: colors.ink3, textAlign: 'center', marginTop: 10 }]}>
          Reported by {user?.name}. Submitting unlocks your check-out for today.
        </Text>
      </Screen>
    </View>
  );
}

function Stepper({
  value,
  onPlus,
  onMinus,
}: {
  value: number;
  onPlus: () => void;
  onMinus: () => void;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={onMinus}
        hitSlop={6}
        style={({ pressed }) => [styles.stepButton, pressed && { opacity: 0.6 }]}
        accessibilityLabel="Decrease"
      >
        <MaterialCommunityIcons name="minus" size={16} color={colors.ink2} />
      </Pressable>
      <Text style={[type.bodyStrong, { width: 34, textAlign: 'center', color: colors.ink }]}>
        {value}
      </Text>
      <Pressable
        onPress={onPlus}
        hitSlop={6}
        style={({ pressed }) => [styles.stepButton, pressed && { opacity: 0.6 }]}
        accessibilityLabel="Increase"
      >
        <MaterialCommunityIcons name="plus" size={16} color={colors.ink2} />
      </Pressable>
    </View>
  );
}

function MetaPair({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ width: '48%' }}>
      <Text style={[type.caption, { color: colors.ink3 }]}>{label.toUpperCase()}</Text>
      <Text style={[type.smallStrong, { color: colors.ink, marginTop: 2 }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.md },
  photo: { width: 104, height: 104, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt },
  pdfTile: {
    width: 104,
    height: 104,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  lockedStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  manpowerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    height: 54,
  },
  manpowerBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  manpowerReadRow: { flexDirection: 'row', justifyContent: 'space-between' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    paddingHorizontal: 4,
    height: 34,
  },
  stepButton: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginTop: spacing.md,
  },
});
