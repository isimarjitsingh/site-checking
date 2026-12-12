import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, type } from '../theme';
import { AuthImage, isPdf } from './AuthImage';

/**
 * Photo attachments. The picker yields local `file://` URIs; `src/api/http.ts` uploads them
 * to `/v1/uploads` when the record is submitted, so payloads carry server URLs.
 */
export function PhotoPicker({
  photos,
  onChange,
  max = 4,
  label = 'Photos',
  hint,
}: {
  photos: string[];
  onChange: (next: string[]) => void;
  max?: number;
  label?: string;
  hint?: string;
}) {
  const [busy, setBusy] = React.useState(false);

  const takeDocument = async () => {
    try {
      setBusy(true);
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (!result.canceled && result.assets[0]) {
        onChange([...photos, result.assets[0].uri].slice(0, max));
      }
    } catch {
      Alert.alert('Could not attach document', 'Try again, or photograph the document instead.');
    } finally {
      setBusy(false);
    }
  };

  const take = async (mode: 'camera' | 'library') => {
    try {
      setBusy(true);
      if (mode === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Camera permission needed', 'Allow camera access to attach site photos.');
          return;
        }
        const result = await ImagePicker.launchCameraAsync({
          quality: 0.6,
          mediaTypes: ['images'],
        });
        if (!result.canceled && result.assets[0]) {
          onChange([...photos, result.assets[0].uri].slice(0, max));
        }
      } else {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Photo access needed', 'Allow photo access to attach images from the gallery.');
          return;
        }
        const result = await ImagePicker.launchImageLibraryAsync({
          quality: 0.6,
          mediaTypes: ['images'],
          allowsMultipleSelection: true,
          selectionLimit: Math.max(1, max - photos.length),
        });
        if (!result.canceled) {
          const added = result.assets.map((asset) => asset.uri);
          onChange([...photos, ...added].slice(0, max));
        }
      }
    } catch {
      Alert.alert('Could not attach photo', 'Try again, or attach it from the gallery.');
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    Alert.alert('Add photo or document', 'Compressed before upload to save mobile data.', [
      { text: 'Take photo', onPress: () => void take('camera') },
      { text: 'Choose from gallery', onPress: () => void take('library') },
      { text: 'Attach PDF document', onPress: () => void takeDocument() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {photos.map((uri) => (
          <View key={uri} style={styles.thumbWrap}>
            {isPdf(uri) ? (
              <View style={[styles.thumb, styles.pdfTile]}>
                <MaterialCommunityIcons name="file-pdf-box" size={30} color={colors.danger} />
                <Text style={[type.caption, { color: colors.ink3, marginTop: 2 }]} numberOfLines={1}>
                  PDF
                </Text>
              </View>
            ) : (
              <AuthImage uri={uri} style={styles.thumb} />
            )}
            <Pressable
              onPress={() => onChange(photos.filter((p) => p !== uri))}
              style={styles.remove}
              hitSlop={8}
              accessibilityLabel="Remove photo"
            >
              <MaterialCommunityIcons name="close" size={12} color={colors.inkInverse} />
            </Pressable>
          </View>
        ))}
        {photos.length < max ? (
          <Pressable
            onPress={add}
            disabled={busy}
            style={({ pressed }) => [styles.addTile, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel="Add photo"
          >
            <MaterialCommunityIcons
              name={busy ? 'progress-upload' : 'camera-plus-outline'}
              size={22}
              color={colors.ink3}
            />
            <Text style={[type.caption, { color: colors.ink3, marginTop: 4 }]}>
              {photos.length}/{max}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {hint ? (
        <Text style={[type.small, { color: colors.ink3, marginTop: 6 }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    ...type.smallStrong,
    color: colors.ink2,
    marginBottom: 8,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumbWrap: { width: 76, height: 76 },
  thumb: {
    width: 76,
    height: 76,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
  },
  pdfTile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  remove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTile: {
    width: 76,
    height: 76,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
