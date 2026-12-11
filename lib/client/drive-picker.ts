"use client";

import { apiFetch } from "./api";

/**
 * Google Picker for one MP4 video (architecture §6.3). Uses the drive.file scope, so the
 * app can only open the file the user picks. The access token comes from the user's linked
 * Drive (Settings → Linked services), so no Google popup. Returns null if the Picker is closed.
 */

export interface PickedDriveFile {
  id: string;
  name: string;
}

// Minimal typings for the parts of gapi / google.picker used here.
interface PickerDoc {
  id: string;
  name: string;
}
interface PickerCallbackData {
  action: string;
  docs?: PickerDoc[];
}
interface PickerApi {
  Action: { PICKED: string; CANCEL: string };
  ViewId: { DOCS_VIDEOS: string };
  Feature: { NAV_HIDDEN: string };
  DocsView: new (viewId: string) => { setMimeTypes(t: string): unknown; setIncludeFolders(v: boolean): unknown; setMode(m: string): unknown };
  DocsViewMode: { LIST: string };
  PickerBuilder: new () => PickerBuilder;
}
interface PickerBuilder {
  addView(view: unknown): PickerBuilder;
  setOAuthToken(token: string): PickerBuilder;
  setDeveloperKey(key: string): PickerBuilder;
  setAppId(appId: string): PickerBuilder;
  setTitle(title: string): PickerBuilder;
  setCallback(cb: (data: PickerCallbackData) => void): PickerBuilder;
  build(): { setVisible(v: boolean): void };
}
declare global {
  interface Window {
    gapi?: { load(api: string, cb: () => void): void };
    google?: { picker?: PickerApi };
  }
}

let pickerLoaded: Promise<PickerApi> | null = null;

function loadPicker(): Promise<PickerApi> {
  pickerLoaded ??= new Promise((resolve, reject) => {
    const done = () => window.gapi!.load("picker", () => resolve(window.google!.picker!));
    if (window.gapi) return done();
    const script = document.createElement("script");
    script.src = "https://apis.google.com/js/api.js";
    script.async = true;
    script.onload = done;
    script.onerror = () => {
      pickerLoaded = null;
      reject(new Error("Không tải được cửa sổ chọn file Google Drive. Hãy kiểm tra kết nối và thử lại."));
    };
    document.head.appendChild(script);
  });
  return pickerLoaded;
}

/** The Cloud project number is the second part of the Firebase web app id ("1:<number>:web:<hash>"). */
const projectNumber = () => process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.split(":")[1] ?? "";
const developerKey = () => process.env.NEXT_PUBLIC_GOOGLE_PICKER_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "";

export async function pickDriveVideo(): Promise<PickedDriveFile | null> {
  const [picker, { accessToken }] = await Promise.all([loadPicker(), apiFetch<{ accessToken: string }>("/api/integrations/google-drive/token", { method: "POST" })]);
  return new Promise((resolve) => {
    const view = new picker.DocsView(picker.ViewId.DOCS_VIDEOS);
    view.setMimeTypes("video/mp4");
    view.setIncludeFolders(true);
    view.setMode(picker.DocsViewMode.LIST);
    new picker.PickerBuilder()
      .addView(view)
      .setTitle("Chọn một video MP4")
      .setOAuthToken(accessToken)
      .setDeveloperKey(developerKey())
      .setAppId(projectNumber())
      .setCallback((data) => {
        if (data.action === picker.Action.PICKED && data.docs?.[0]) resolve({ id: data.docs[0].id, name: data.docs[0].name });
        else if (data.action === picker.Action.CANCEL) resolve(null);
      })
      .build()
      .setVisible(true);
  });
}
