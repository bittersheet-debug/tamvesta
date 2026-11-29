import { useCallback, useEffect, useState } from 'react';

export type AudioDeviceCategory = 'bluetooth' | 'wired' | 'speaker' | 'default';

export interface DetectedAudioDevice {
  deviceId: string;
  label: string;
  category: AudioDeviceCategory;
  isDefault: boolean;
}

export function classifyAudioDeviceLabel(label: string, deviceId: string): AudioDeviceCategory {
  const lower = (label || '').toLowerCase();
  if (
    lower.includes('bluetooth') ||
    lower.includes('airpods') ||
    lower.includes('buds') ||
    lower.includes('tws') ||
    lower.includes('wireless') ||
    lower.includes('a2dp') ||
    lower.includes('hands-free') ||
    lower.includes('headset')
  ) {
    return 'bluetooth';
  }
  if (
    lower.includes('headphone') ||
    lower.includes('earphone') ||
    lower.includes('wired') ||
    lower.includes('aux') ||
    lower.includes('jack') ||
    lower.includes('usb audio')
  ) {
    return 'wired';
  }
  if (
    lower.includes('speaker') ||
    lower.includes('internal') ||
    lower.includes('built-in') ||
    lower.includes('realtek')
  ) {
    return 'speaker';
  }
  return deviceId === 'default' || deviceId === 'communications' ? 'default' : 'speaker';
}

export function getCategoryFriendlyName(cat: AudioDeviceCategory): string {
  if (cat === 'bluetooth') return 'Bluetooth Headset / Earbuds';
  if (cat === 'wired') return 'Headphone / Earphone Kabel';
  if (cat === 'speaker') return 'Speaker Perangkat';
  return 'Output Audio Default';
}

export function supportsAudioSinkSelection(): boolean {
  if (typeof HTMLMediaElement === 'undefined') return false;
  return typeof (HTMLMediaElement.prototype as any).setSinkId === 'function';
}

export async function enumerateAudioOutputDevices(): Promise<DetectedAudioDevice[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [
      {
        deviceId: 'default',
        label: 'Speaker / Output Sistem Default',
        category: 'default',
        isDefault: true,
      },
    ];
  }

  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    const outputs = all.filter((d) => d.kind === 'audiooutput');
    if (outputs.length === 0) {
      return [
        {
          deviceId: 'default',
          label: 'Speaker / Output Audio Default',
          category: 'default',
          isDefault: true,
        },
      ];
    }

    return outputs.map((d, idx) => {
      const cat = classifyAudioDeviceLabel(d.label, d.deviceId);
      const fallbackLabel =
        d.deviceId === 'default'
          ? 'Output Audio Default Sistem'
          : `${getCategoryFriendlyName(cat)} ${idx + 1}`;
      return {
        deviceId: d.deviceId || `output_${idx}`,
        label: d.label?.trim() || fallbackLabel,
        category: cat,
        isDefault: d.deviceId === 'default' || idx === 0,
      };
    });
  } catch {
    return [
      {
        deviceId: 'default',
        label: 'Output Audio Sistem Default',
        category: 'default',
        isDefault: true,
      },
    ];
  }
}

export async function applyAudioOutputSink(
  audioEl: HTMLAudioElement | null,
  deviceId: string
): Promise<boolean> {
  if (!audioEl || !deviceId) return false;
  const sinkFn = (audioEl as any).setSinkId;
  if (typeof sinkFn !== 'function') return false;
  try {
    await sinkFn.call(audioEl, deviceId);
    return true;
  } catch {
    return false;
  }
}

export function useAudioOutputDevices(onExternalDisconnect?: () => void) {
  const [outputs, setOutputs] = useState<DetectedAudioDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('default');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const refreshDevices = useCallback(async () => {
    const list = await enumerateAudioOutputDevices();
    setOutputs((prev) => {
      // Detect if previously chosen non-default device disappeared (e.g. headset unplugged/disconnected)
      if (
        prev.length > 0 &&
        selectedDeviceId !== 'default' &&
        !list.some((d) => d.deviceId === selectedDeviceId)
      ) {
        setSelectedDeviceId('default');
        setStatusMessage('Perangkat audio eksternal terputus. Dialihkan ke Output Default.');
        onExternalDisconnect?.();
      }
      return list;
    });
    return list;
  }, [selectedDeviceId, onExternalDisconnect]);

  useEffect(() => {
    refreshDevices();
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
    if (!md?.addEventListener) return;
    const handleChange = () => {
      refreshDevices();
    };
    md.addEventListener('devicechange', handleChange);
    return () => {
      md.removeEventListener('devicechange', handleChange);
    };
  }, [refreshDevices]);

  const activeDevice =
    outputs.find((d) => d.deviceId === selectedDeviceId) ||
    outputs[0] || {
      deviceId: 'default',
      label: 'Output Audio Default',
      category: 'default' as AudioDeviceCategory,
      isDefault: true,
    };

  return {
    outputs,
    selectedDeviceId,
    setSelectedDeviceId,
    activeDevice,
    supportsSinkId: supportsAudioSinkSelection(),
    statusMessage,
    clearStatusMessage: () => setStatusMessage(null),
    refreshDevices,
  };
}
