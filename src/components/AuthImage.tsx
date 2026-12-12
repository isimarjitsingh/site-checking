import React from 'react';
import { Image, ImageStyle, StyleProp } from 'react-native';
import { currentToken, mediaUrl } from '../api/http';

/**
 * Image that can load private server media (/v1/media/...) which requires the bearer token.
 * Relative paths are fetched with the Authorization header and shown from a blob URL;
 * anything else (local file://, legacy absolute URLs) renders directly.
 */
export function AuthImage({
  uri,
  style,
}: {
  uri: string;
  style?: StyleProp<ImageStyle>;
}) {
  const [resolved, setResolved] = React.useState<string | null>(
    uri.startsWith('/') ? null : mediaUrl(uri),
  );

  React.useEffect(() => {
    if (!uri.startsWith('/')) {
      setResolved(mediaUrl(uri));
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const token = await currentToken();
        const res = await fetch(mediaUrl(uri), {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setResolved(objectUrl);
      } catch {
        if (!cancelled) setResolved(mediaUrl(uri)); // last resort: plain load (will 401)
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [uri]);

  if (!resolved) return null;
  return <Image source={{ uri: resolved }} style={style} />;
}

export function isPdf(uri: string): boolean {
  return /\.pdf($|\?)/i.test(uri);
}
