import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { PhotoPicker } from '../../components/PhotoPicker';
import {
  AppBar,
  Badge,
  Button,
  Card,
  Input,
  ProgressBar,
  Screen,
  SectionHeader,
} from '../../components/ui';
import type { RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, radius, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'ChecklistRun'>;

type Result = 'pass' | 'fail' | 'na';

interface ItemState {
  seq: number;
  description: string;
  result: Result | null;
  remark: string;
  photo: string | null;
}

const RESULTS: { value: Result; label: string; tone: string; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'] }[] = [
  { value: 'pass', label: 'Pass', tone: colors.success, icon: 'check' },
  { value: 'fail', label: 'Fail', tone: colors.danger, icon: 'close' },
  { value: 'na', label: 'N/A', tone: colors.ink3, icon: 'minus' },
];

export default function ChecklistRunScreen({ navigation, route }: Props) {
  const { snapshot, submitChecklist } = useApp();
  const template = snapshot?.templates.find((t) => t.id === route.params.templateId);

  const [location, setLocation] = React.useState('');
  const [activity, setActivity] = React.useState('');
  const [items, setItems] = React.useState<ItemState[]>(
    () =>
      template?.items.map((item) => ({
        seq: item.seq,
        description: item.description,
        result: null,
        remark: '',
        photo: null,
      })) ?? [],
  );

  // The template may arrive after mount (snapshot still loading): seed items when it does.
  React.useEffect(() => {
    if (template && items.length === 0) {
      setItems(
        template.items.map((item) => ({
          seq: item.seq,
          description: item.description,
          result: null,
          remark: '',
          photo: null,
        })),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template]);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const answered = items.filter((item) => item.result).length;
  const failed = items.filter((item) => item.result === 'fail').length;

  const patch = (seq: number, change: Partial<ItemState>) => {
    setItems((prev) => prev.map((item) => (item.seq === seq ? { ...item, ...change } : item)));
    setError(null);
  };

  const submit = async () => {
    if (!template) return;
    setError(null);
    if (items.length === 0) {
      setError('The checklist items have not loaded yet. Go back and open it again.');
      return;
    }
    if (!location.trim()) {
      setError('Enter the location this checklist covers (block, level, grid).');
      return;
    }
    if (answered < items.length) {
      setError(`${items.length - answered} item(s) still need a result.`);
      return;
    }
    setSaving(true);
    try {
      await submitChecklist({
        templateId: template.id,
        templateName: template.name,
        location,
        activity,
        items: items.map((item) => ({
          seq: item.seq,
          description: item.description,
          result: item.result as Result,
          remark: item.remark,
          photo: item.photo,
        })),
      });
      Alert.alert(
        'Checklist submitted',
        failed
          ? `${failed} item(s) failed and are visible to the admin for action.`
          : 'All items passed. The checklist is stored for review.',
        [{ text: 'Done', onPress: () => navigation.goBack() }],
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit the checklist.');
    } finally {
      setSaving(false);
    }
  };

  if (!template) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <AppBar title="Checklist" onBack={() => navigation.goBack()} />
        <Screen edges={[]}>
          <Text style={[type.body, { color: colors.ink3, marginTop: spacing.xl }]}>
            This checklist template is no longer available.
          </Text>
        </Screen>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar
        title={template.name}
        subtitle={`${answered}/${items.length} answered · ${failed} failed`}
        onBack={() => navigation.goBack()}
        right={<View style={{ width: 8 }} />}
      />
      <Screen edges={[]}>
        <View style={{ marginTop: spacing.lg }}>
          <ProgressBar ratio={items.length ? answered / items.length : 0} height={5} />
        </View>

        <View style={{ marginTop: spacing.lg }}>
          <Input
            label="Location"
            required
            value={location}
            onChangeText={setLocation}
            placeholder="Block B · Level 3 · Grid C1–C6"
            icon="map-marker-outline"
          />
          <Input
            label="Activity"
            value={activity}
            onChangeText={setActivity}
            placeholder="Column casting"
            icon="hammer-screwdriver"
          />
        </View>

        <SectionHeader title="Checks" />
        {items.map((item) => (
          <Card key={item.seq} style={{ marginBottom: spacing.md }}>
            <Text style={[type.body, { color: colors.ink }]}>
              <Text style={{ color: colors.ink3 }}>{`${item.seq}. `}</Text>
              {item.description}
            </Text>

            <View style={styles.resultRow}>
              {RESULTS.map((option) => {
                const selected = item.result === option.value;
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => patch(item.seq, { result: option.value })}
                    style={[
                      styles.resultButton,
                      {
                        backgroundColor: selected ? option.tone : colors.surfaceAlt,
                        borderColor: selected ? option.tone : 'transparent',
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <MaterialCommunityIcons
                      name={option.icon}
                      size={14}
                      color={selected ? colors.inkInverse : colors.ink3}
                    />
                    <Text
                      style={[
                        type.smallStrong,
                        { color: selected ? colors.inkInverse : colors.ink2, marginLeft: 4 },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {item.result === 'fail' ? (
              <View style={{ marginTop: spacing.md }}>
                <TextInput
                  value={item.remark}
                  onChangeText={(v) => patch(item.seq, { remark: v })}
                  placeholder="What failed and what action was taken?"
                  placeholderTextColor={colors.ink3}
                  multiline
                  style={styles.remarkInput}
                />
                <PhotoPicker
                  photos={item.photo ? [item.photo] : []}
                  onChange={(next) => patch(item.seq, { photo: next[0] ?? null })}
                  max={1}
                  label="Evidence"
                />
              </View>
            ) : null}
          </Card>
        ))}

        {error ? (
          <View style={styles.errorBox}>
            <MaterialCommunityIcons name="alert-circle-outline" size={16} color={colors.danger} />
            <Text style={[type.small, { color: colors.danger, marginLeft: 6, flex: 1, fontWeight: '600' }]}>
              {error}
            </Text>
          </View>
        ) : null}

        <View style={{ marginTop: spacing.lg }}>
          <Button
            label={answered < items.length ? `Answer ${items.length - answered} more` : 'Submit checklist'}
            onPress={submit}
            loading={saving}
            disabled={answered < items.length}
            icon="clipboard-check-outline"
          />
        </View>
        <View style={{ alignItems: 'center', marginTop: 10 }}>
          <Badge label="Saved to the site server on submit" tone="neutral" />
        </View>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  resultRow: { flexDirection: 'row', gap: 8, marginTop: spacing.md },
  resultButton: {
    flex: 1,
    height: 38,
    borderRadius: radius.sm,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  remarkInput: {
    minHeight: 64,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    padding: 10,
    fontSize: 14,
    color: colors.ink,
    textAlignVertical: 'top',
    marginBottom: spacing.md,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginTop: spacing.md,
  },
});
