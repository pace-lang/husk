declare global {
  interface Window {
    husk?: {
      invoke: (method: string, params?: unknown) => Promise<unknown>;
      on: (event: string, fn: (payload: unknown) => void) => () => void;
    };
  }
}

export function isHuskConnected(): boolean {
  return typeof window !== 'undefined' && typeof window.husk?.invoke === 'function';
}

export async function invokeHusk<T = unknown>(
  method: string,
  params?: Record<string, unknown>,
): Promise<T> {
  if (!isHuskConnected()) {
    throw new Error('Husk IPC is not available');
  }
  const raw = await window.husk!.invoke(method, params ?? {});
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return raw as unknown as T;
    }
  }
  return raw as T;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mime = 'text/plain;charset=utf-8',
) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBinaryFile(
  filename: string,
  buffer: ArrayBuffer | Uint8Array,
  mime = 'application/octet-stream',
) {
  const blob = new Blob([buffer as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function arrayBufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function pickLocalFile(
  accept: string,
): Promise<{ name: string; content?: string; arrayBuffer?: ArrayBuffer } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const reader = new FileReader();
      const lower = file.name.toLowerCase();
      const isBinary =
        lower.endsWith('.docx') ||
        lower.endsWith('.xlsx') ||
        lower.endsWith('.xls') ||
        lower.endsWith('.pptx');
      reader.onload = () => {
        if (isBinary) {
          resolve({ name: file.name, arrayBuffer: reader.result as ArrayBuffer });
        } else {
          resolve({ name: file.name, content: String(reader.result ?? '') });
        }
      };
      reader.onerror = () => resolve(null);
      if (isBinary) {
        reader.readAsArrayBuffer(file);
      } else {
        reader.readAsText(file);
      }
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
