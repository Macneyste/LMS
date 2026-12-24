import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import type { FilePurpose } from "@learnova/constants";
import type { FileRef } from "@learnova/shared-types";
import { api } from "./api";

export interface PickedFile {
  uri: string;
  name: string;
  type: string;
  size?: number;
}

/** Let the user choose documents (PDF, Office, images, archives). */
export async function pickDocuments(multiple = true): Promise<PickedFile[]> {
  const result = await DocumentPicker.getDocumentAsync({ multiple, copyToCacheDirectory: true });
  if (result.canceled) return [];
  return result.assets.map((a) => ({ uri: a.uri, name: a.name, type: a.mimeType ?? "application/octet-stream", size: a.size ?? undefined }));
}

/** Let the user choose a photo from the library. */
export async function pickImage(): Promise<PickedFile | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, allowsEditing: true, aspect: [1, 1] });
  if (result.canceled) return null;
  const a = result.assets[0];
  return { uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? "image/jpeg", size: a.fileSize ?? undefined };
}

/**
 * Take a photo with the camera. Throws with a readable message when camera
 * access is refused, so the screen can tell the user how to allow it.
 */
export async function takePhoto(options: { square?: boolean } = {}): Promise<PickedFile | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) throw new Error("Allow camera access for Learnova in your device settings to take a photo.");
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8, allowsEditing: Boolean(options.square), aspect: options.square ? [1, 1] : undefined });
  if (result.canceled) return null;
  const a = result.assets[0];
  return { uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? "image/jpeg", size: a.fileSize ?? undefined };
}

/** Upload to the API, which scans, stores and returns a file reference. The app never sees storage keys. */
export function uploadFile(file: PickedFile, purpose: FilePurpose, courseId?: string, onProgress?: (pct: number) => void): Promise<FileRef> {
  return api.files.upload({ uri: file.uri, name: file.name, type: file.type }, purpose, courseId, onProgress);
}
