export interface PickedDriveFile {
  id: string;
  name: string;
  mimeType: string;
  url: string;
  iconUrl?: string;
  sizeBytes?: number;
  lastEditedUtc?: number;
}

interface GooglePickerDoc {
  id: string;
  name: string;
  mimeType: string;
  url?: string;
  iconUrl?: string;
  sizeBytes?: number;
  lastEditedUtc?: number;
}

interface GooglePickerResponse {
  action: string;
  docs?: GooglePickerDoc[];
}

interface GooglePickerInstance {
  setVisible: (visible: boolean) => void;
}

interface GooglePickerBuilder {
  addView: (view: unknown) => GooglePickerBuilder;
  setOAuthToken: (token: string) => GooglePickerBuilder;
  setCallback: (cb: (data: GooglePickerResponse) => void) => GooglePickerBuilder;
  setOrigin: (origin: string) => GooglePickerBuilder;
  setTitle: (title: string) => GooglePickerBuilder;
  enableFeature: (feature: unknown) => GooglePickerBuilder;
  build: () => GooglePickerInstance;
}

interface GoogleDocsView {
  setIncludeFolders: (include: boolean) => GoogleDocsView;
  setSelectFolderEnabled: (select: boolean) => GoogleDocsView;
  setMimeTypes: (mimes: string) => GoogleDocsView;
}

declare global {
  interface Window {
    gapi?: {
      load: (api: string, options: { callback: () => void; onerror?: () => void }) => void;
    };
    google?: {
      picker?: {
        PickerBuilder: new () => GooglePickerBuilder;
        DocsView: new (viewId?: unknown) => GoogleDocsView;
        DocsUploadView: new () => unknown;
        ViewId: {
          DOCS: unknown;
          DOCS_IMAGES: unknown;
        };
        Action: {
          PICKED: string;
          CANCEL: string;
        };
        Feature: {
          NAV_HIDDEN: unknown;
          MULTISELECT_ENABLED: unknown;
        };
      };
    };
  }
}

let pickerLoadedPromise: Promise<void> | null = null;

function ensureGapiScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker requires a browser environment.'));
  }
  if (window.gapi) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://apis.google.com/js/api.js"]'
    );
    if (existing) {
      const checkInterval = window.setInterval(() => {
        if (window.gapi) {
          window.clearInterval(checkInterval);
          resolve();
        }
      }, 60);
      window.setTimeout(() => {
        window.clearInterval(checkInterval);
        if (window.gapi) resolve();
        else reject(new Error('Timed out waiting for Google API script to load.'));
      }, 8000);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google API script.'));
    document.head.appendChild(script);
  });
}

export async function loadGooglePicker(): Promise<void> {
  if (typeof window !== 'undefined' && window.google?.picker) return;
  if (pickerLoadedPromise) return pickerLoadedPromise;

  pickerLoadedPromise = ensureGapiScript().then(
    () =>
      new Promise<void>((resolve, reject) => {
        if (!window.gapi) {
          reject(new Error('Google API client did not initialize.'));
          return;
        }
        window.gapi.load('picker', {
          callback: () => resolve(),
          onerror: () => {
            pickerLoadedPromise = null;
            reject(new Error('Failed to load Google Picker library.'));
          },
        });
      })
  );

  return pickerLoadedPromise;
}

export function getPickerOrigin(): string {
  if (
    window.location.ancestorOrigins &&
    window.location.ancestorOrigins.length > 0
  ) {
    return window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1];
  }
  return window.location.origin;
}

export interface OpenGooglePickerOptions {
  accessToken: string;
  title?: string;
  mimeTypes?: string;
  allowMultiSelect?: boolean;
  includeUploadView?: boolean;
}

export async function openGooglePicker({
  accessToken,
  title = 'Select a file from Google Drive',
  mimeTypes,
  allowMultiSelect = false,
  includeUploadView = false,
}: OpenGooglePickerOptions): Promise<PickedDriveFile[]> {
  await loadGooglePicker();

  const pickerNs = window.google?.picker;
  if (!pickerNs) {
    throw new Error('Google Picker library is unavailable.');
  }

  return new Promise<PickedDriveFile[]>((resolve) => {
    const view = new pickerNs.DocsView(pickerNs.ViewId.DOCS);
    view.setIncludeFolders(true);
    if (mimeTypes) {
      view.setMimeTypes(mimeTypes);
    }

    const builder = new pickerNs.PickerBuilder()
      .addView(view)
      .setOAuthToken(accessToken)
      .setOrigin(getPickerOrigin())
      .setTitle(title);

    if (includeUploadView && pickerNs.DocsUploadView) {
      builder.addView(new pickerNs.DocsUploadView());
    }

    if (allowMultiSelect && pickerNs.Feature?.MULTISELECT_ENABLED) {
      builder.enableFeature(pickerNs.Feature.MULTISELECT_ENABLED);
    }

    builder.setCallback((data: GooglePickerResponse) => {
      if (data.action === pickerNs.Action.PICKED && Array.isArray(data.docs)) {
        resolve(
          data.docs.map((d) => ({
            id: d.id,
            name: d.name,
            mimeType: d.mimeType,
            url: d.url || `https://drive.google.com/file/d/${d.id}/view`,
            iconUrl: d.iconUrl,
            sizeBytes: d.sizeBytes,
            lastEditedUtc: d.lastEditedUtc,
          }))
        );
      } else if (data.action === pickerNs.Action.CANCEL) {
        resolve([]);
      }
    });

    const picker = builder.build();
    picker.setVisible(true);
  });
}

export async function downloadDriveFileAsBlob(
  fileId: string,
  accessToken: string
): Promise<Blob> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      res.status === 401
        ? 'Google session expired. Please sign in again.'
        : `Failed to download Drive file (${res.status}): ${errText.slice(0, 120)}`
    );
  }
  return res.blob();
}

export async function uploadJsonBackupToDrive(
  filename: string,
  jsonContent: string,
  accessToken: string
): Promise<PickedDriveFile> {
  const metadata = {
    name: filename,
    mimeType: 'application/json',
  };
  const boundary = `hecate_boundary_${Date.now()}`;
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,size',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      res.status === 401
        ? 'Google session expired. Please sign in again.'
        : `Drive upload failed (${res.status}): ${errText.slice(0, 140)}`
    );
  }
  const created = (await res.json()) as {
    id: string;
    name: string;
    mimeType: string;
    webViewLink?: string;
    size?: string;
  };
  return {
    id: created.id,
    name: created.name,
    mimeType: created.mimeType,
    url: created.webViewLink || `https://drive.google.com/file/d/${created.id}/view`,
    sizeBytes: created.size ? Number(created.size) : undefined,
  };
}
