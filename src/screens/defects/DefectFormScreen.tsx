import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { DEFECT_CATEGORIES } from '../../api/backend';
import { DefectSeverity } from '../../api/types';
import { PhotoPicker } from '../../components/PhotoPicker';
import {
  AppBar,
  Button,
  Chip,
  Input,
  Screen,
  SectionHeader,
} from '../../components/ui';
import { severityMeta } from '../../lib/status';
import type { RootStackParamList } from '../../navigation/types';
import { useApp } from '../../store/AppContext';
import { colors, radius, spacing, type } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'DefectForm'>;

const SEVERITIES: DefectSeverity[] = ['low', 'medium', 'high', 'blocker'];

export default function DefectFormScreen({ navigation }: Props) {
  const { reportDefect } = useApp();
  const [photos, setPhotos] = React.useState<string[]>([]);
  const [category, setCategory] = React.useState(DEFECT_CATEGORIES[0]);
  const [severity, setSeverity] = React.useState<DefectSeverity>('medium');
  const [material, setMaterial] = React.useState('');
  const [location, setLocation] = React.useState('');
  const [supplier, setSupplier] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const submit = async () => {
    setError(null);
    if (description.trim().length < 15) {
      setError('Describe what is wrong — the admin acts on this description.');
      return;
    }
    if (!location.trim()) {
      setError('Add where on site the defect was found.');
      return;
    }
    setSaving(true);
    try {
      await reportDefect({
        material,
        description,
        severity,
        category,
        location,
        supplier,
        photos,
      });
      Alert.alert(
        'Defect reported',
        'The admin has been notified and can assign it for resolution today.',
        [{ text: 'Done', onPress: () => navigation.goBack() }],
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not report the defect.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <AppBar
        title="Report a defect"
        subtitle="Material mistakes and site issues"
        onBack={() => navigation.goBack()}
        right={<View style={{ width: 8 }} />}
      />
      <Screen edges={[]}>
        <SectionHeader title="Photo evidence" style={{ marginTop: spacing.md }} />
        <PhotoPicker
          photos={photos}
          onChange={setPhotos}
          max={5}
          label=""
          hint="A photo is the fastest way for the admin to judge severity. Photos are compressed before upload."
        />

        <SectionHeader title="Severity" />
        <View style={styles.chipWrap}>
          {SEVERITIES.map((level) => (
            <Chip
              key={level}
              label={severityMeta[level].label}
              selected={severity === level}
              onPress={() => setSeverity(level)}
            />
          ))}
        </View>

        <SectionHeader title="Category" />
        <View style={styles.chipWrap}>
          {DEFECT_CATEGORIES.map((item) => (
            <Chip
              key={item}
              label={item}
              selected={category === item}
              onPress={() => setCategory(item)}
            />
          ))}
        </View>

        <SectionHeader title="Details" />
        <Input
          label="Material"
          value={material}
          onChangeText={setMaterial}
          placeholder="e.g. TMT bars Fe500D 12mm"
          icon="package-variant-closed"
        />
        <Input
          label="Location on site"
          required
          value={location}
          onChangeText={setLocation}
          placeholder="Block B · Level 3 · Grid C4"
          icon="map-marker-outline"
        />
        <Input
          label="Supplier / vendor"
          value={supplier}
          onChangeText={setSupplier}
          placeholder="If the defect came from a delivery"
          icon="truck-outline"
        />
        <Input
          label="What is wrong?"
          required
          value={description}
          onChangeText={setDescription}
          placeholder="Describe the defect, quantity affected and immediate action taken."
          multiline
          maxLength={900}
        />

        {error ? (
          <View style={styles.errorBox}>
            <MaterialCommunityIcons name="alert-circle-outline" size={16} color={colors.danger} />
            <Text style={[type.small, { color: colors.danger, marginLeft: 6, flex: 1, fontWeight: '600' }]}>
              {error}
            </Text>
          </View>
        ) : null}

        <View style={{ marginTop: spacing.md }}>
          <Button
            label="Report defect"
            onPress={submit}
            loading={saving}
            icon="alert-octagon-outline"
          />
        </View>
        <Text style={[type.small, { color: colors.ink3, textAlign: 'center', marginTop: 10 }]}>
          Defects are never deleted. Each status change is logged with who made it and when.
        </Text>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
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
