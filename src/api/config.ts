import { Platform } from 'react-native';

/**
 * Where the FastAPI service lives.
 *
 * Set `EXPO_PUBLIC_API_BASE_URL` (e.g. `http://192.168.1.20:8000`) when running on a physical
 * device or against a deployed API. Without it we fall back to the host machine as seen from a
 * simulator/emulator.
 */
const fromEnv = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();

const fallback = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';

export const API_BASE_URL = (fromEnv || fallback).replace(/\/+$/, '');
