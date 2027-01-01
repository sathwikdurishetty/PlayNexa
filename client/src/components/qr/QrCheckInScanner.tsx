import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  Keyboard,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  SwitchCamera,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/formatters';
import { useToast } from '@/components/ui/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

export interface VerifiedCheckInPayload {
  bookingReference: string;
  bookingId: string;
  checkedInAt: string;
  customerName?: string;
  customerEmail?: string | null;
  facilityName?: string;
  resourceName?: string;
  startAt?: string;
  endAt?: string;
  verificationMethod?: string;
}

interface QrCheckInScannerProps {
  endpoint: '/api/checkins/verify' | '/api/owner/checkins/verify';
  title: string;
  subtitle: string;
  allowEarlyOverride?: boolean;
  onVerified?: (result: VerifiedCheckInPayload) => void;
}

type ScanMode = 'camera' | 'image' | 'manual';

export function QrCheckInScanner({
  endpoint,
  title,
  subtitle,
  allowEarlyOverride = true,
  onVerified,
}: QrCheckInScannerProps) {
  const { showToast } = useToast();

  const [mode, setMode] = useState<ScanMode>('camera');
  const [ignoreTimeWindow, setIgnoreTimeWindow] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');

  const [manualPayload, setManualPayload] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [verificationResult, setVerificationResult] = useState<
    | { ok: true; data: VerifiedCheckInPayload }
    | { ok: false; message: string; code?: string }
    | null
  >(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanMsRef = useRef(0);
  const verifyingRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const submitQrPayload = useCallback(
    async (payload: string, method: 'qr_scan' | 'manual_code') => {
      const trimmed = payload.trim();
      if (!trimmed || verifyingRef.current) return;

      verifyingRef.current = true;
      setVerifying(true);
      setVerificationResult(null);

      try {
        const res = await apiRequest<VerifiedCheckInPayload>(endpoint, {
          method: 'POST',
          body: {
            qrPayload: trimmed,
            verificationMethod: method,
            ...(allowEarlyOverride && ignoreTimeWindow ? { ignoreTimeWindow: true } : {}),
          },
        });
        setVerificationResult({ ok: true, data: res.data });
        setManualPayload('');
        showToast(`Check-in verified · ${res.data.bookingReference}`, 'success');
        onVerified?.(res.data);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to verify QR credential';
        const code = (err as { code?: string })?.code;
        setVerificationResult({ ok: false, message: msg, code });
        showToast(msg, 'error');
      } finally {
        verifyingRef.current = false;
        setVerifying(false);
      }
    },
    [allowEarlyOverride, endpoint, ignoreTimeWindow, onVerified, showToast]
  );

  const scanVideoFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    const now = performance.now();
    if (now - lastScanMsRef.current >= 160 && video.readyState === video.HAVE_ENOUGH_DATA) {
      lastScanMsRef.current = now;
      const width = video.videoWidth;
      const height = video.videoHeight;

      if (width > 0 && height > 0) {
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, width, height);
          const imageData = ctx.getImageData(0, 0, width, height);
          const decoded = jsQR(imageData.data, width, height, {
            inversionAttempts: 'attemptBoth',
          });

          if (decoded?.data) {
            stopCamera();
            void submitQrPayload(decoded.data, 'qr_scan');
            return;
          }
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanVideoFrame);
  }, [stopCamera, submitQrPayload]);

  const startCamera = useCallback(
    async (deviceIdOverride?: string) => {
      setCameraError(null);
      setVerificationResult(null);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Camera access requires a modern HTTPS browser. Use "Scan QR Image" or "Manual Token" below.'
        );
        return;
      }

      stopCamera();

      try {
        const targetId = deviceIdOverride ?? selectedDeviceId;
        const constraints: MediaStreamConstraints = {
          video: targetId
            ? { deviceId: { exact: targetId } }
            : { facingMode: { ideal: 'environment' } },
          audio: false,
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;

        if (navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput');
          setCameras(videoInputs);
          if (!targetId && videoInputs.length > 0) {
            const activeTrack = stream.getVideoTracks()[0];
            const activeId = activeTrack?.getSettings?.().deviceId;
            if (activeId) setSelectedDeviceId(activeId);
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        setCameraActive(true);
        rafRef.current = requestAnimationFrame(scanVideoFrame);
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access or switch to "Scan QR Image".'
            : err instanceof Error && err.name === 'NotFoundError'
            ? 'No camera hardware detected on this device. Use "Scan QR Image" or "Manual Token".'
            : err instanceof Error
            ? err.message
            : 'Unable to start camera scanner';
        setCameraError(msg);
      }
    },
    [scanVideoFrame, selectedDeviceId, stopCamera]
  );

  const handleSwitchCamera = () => {
    if (cameras.length < 2) return;
    const currentIndex = cameras.findIndex((c) => c.deviceId === selectedDeviceId);
    const nextCamera = cameras[(currentIndex + 1) % cameras.length];
    if (nextCamera) {
      setSelectedDeviceId(nextCamera.deviceId);
      void startCamera(nextCamera.deviceId);
    }
  };

  const decodeQrFromImageFile = async (file: File) => {
    setUploadedFileName(file.name);
    setVerificationResult(null);

    try {
      const bitmapUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = canvasRef.current || document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            setVerificationResult({ ok: false, message: 'Canvas unavailable for QR image decoding.' });
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, canvas.width, canvas.height, {
            inversionAttempts: 'attemptBoth',
          });

          if (!decoded?.data) {
            setVerificationResult({
              ok: false,
              message:
                'No QR code found in this image. Ensure the full QR pass square is clear and uncropped.',
            });
            return;
          }
          void submitQrPayload(decoded.data, 'qr_scan');
        } finally {
          URL.revokeObjectURL(bitmapUrl);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(bitmapUrl);
        setVerificationResult({ ok: false, message: 'Could not read the selected image file.' });
      };
      img.src = bitmapUrl;
    } catch {
      setVerificationResult({ ok: false, message: 'Failed processing uploaded QR image.' });
    }
  };

  const switchMode = (nextMode: ScanMode) => {
    if (nextMode !== 'camera') {
      stopCamera();
    }
    setMode(nextMode);
  };

  return (
    <section className="rounded-2xl border border-[#A88962]/45 bg-[#FFFFFF] p-5 shadow-[0_18px_48px_rgba(34,35,33,0.05)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[rgba(34,35,33,0.09)] pb-4">
        <div>
          <div className="flex items-center gap-2 text-[#A88962]">
            <QrCode className="h-4 w-4" aria-hidden="true" />
            <span className="eyebrow">Live QR Entry Scanner</span>
          </div>
          <h2 className="font-display mt-1 text-2xl font-medium text-[#222321]">{title}</h2>
          <p className="mt-1 text-xs text-[#6F6A62]">{subtitle}</p>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#F5F1E9] p-1">
          {[
            { id: 'camera' as const, label: 'Camera Scan', icon: Camera },
            { id: 'image' as const, label: 'Scan QR Image', icon: ImageUp },
            { id: 'manual' as const, label: 'Manual Token', icon: Keyboard },
          ].map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => switchMode(tabItem.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                mode === tabItem.id
                  ? 'bg-[#222321] text-[#FFFFFF] shadow-sm'
                  : 'text-[#6F6A62] hover:text-[#222321]'
              }`}
            >
              <tabItem.icon className="h-3.5 w-3.5" aria-hidden="true" />
              {tabItem.label}
            </button>
          ))}
        </div>
      </div>

      {/* Hidden Canvas for Camera Frame & Uploaded File Decoding */}
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      {/* Camera Scanner Panel */}
      {mode === 'camera' && (
        <div className="mt-5 space-y-4">
          <div className="relative overflow-hidden rounded-2xl border border-[rgba(34,35,33,0.14)] bg-[#222321]">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-64 w-full object-cover sm:h-72 ${cameraActive ? 'block' : 'hidden'}`}
            />

            {cameraActive && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-44 w-44 rounded-2xl border-2 border-[#D6BA93] shadow-[0_0_0_9999px_rgba(34,35,33,0.38)]" />
              </div>
            )}

            {!cameraActive && (
              <div className="flex h-52 flex-col items-center justify-center px-6 text-center text-[#F5F1E9]">
                <Camera className="h-9 w-9 text-[#A88962]" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium">
                  Point your device camera at the player&apos;s PlayNexa QR pass
                </p>
                <p className="mt-1 text-xs text-[#A7A198]">
                  Decodes both light and dark QR passes automatically and marks check-in once.
                </p>
              </div>
            )}
          </div>

          {cameraError && (
            <div role="alert" className="rounded-xl border border-amber-600/30 bg-amber-50 p-3.5 text-xs text-amber-900">
              {cameraError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {!cameraActive ? (
              <Button type="button" onClick={() => void startCamera()}>
                <Camera className="h-4 w-4" aria-hidden="true" />
                Start Camera Scanner
              </Button>
            ) : (
              <Button type="button" variant="outline" onClick={stopCamera}>
                <CameraOff className="h-4 w-4" aria-hidden="true" />
                Stop Camera
              </Button>
            )}

            {cameraActive && cameras.length > 1 && (
              <Button type="button" variant="outline" size="sm" onClick={handleSwitchCamera}>
                <SwitchCamera className="h-3.5 w-3.5" aria-hidden="true" />
                Switch Camera
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Upload QR Image Panel */}
      {mode === 'image' && (
        <div className="mt-5">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#A88962]/55 bg-[#F5F1E9]/65 px-6 py-8 text-center transition-colors hover:bg-[#F5F1E9]">
            <ImageUp className="h-8 w-8 text-[#A88962]" aria-hidden="true" />
            <span className="mt-2.5 text-sm font-medium text-[#222321]">
              {uploadedFileName ? `Selected: ${uploadedFileName}` : 'Choose a QR Pass PNG / JPG / Screenshot'}
            </span>
            <span className="mt-1 text-xs text-[#6F6A62]">
              Works directly with downloaded QR passes from My Bookings or confirmation emails.
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void decodeQrFromImageFile(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      )}

      {/* Manual Token Fallback Panel */}
      {mode === 'manual' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQrPayload(manualPayload, 'manual_code');
          }}
          className="mt-5 flex flex-col gap-3 sm:flex-row"
        >
          <input
            required
            value={manualPayload}
            onChange={(e) => setManualPayload(e.target.value)}
            placeholder="Paste QR payload token JSON..."
            className="font-mono-tabular flex-1 rounded-xl border border-[rgba(34,35,33,0.18)] bg-[#F5F1E9] px-4 py-2.5 text-sm"
          />
          <Button type="submit" isLoading={verifying}>
            Verify Check-In
          </Button>
        </form>
      )}

      {/* Optional Gate Check-In Time Window Override */}
      {allowEarlyOverride && (
        <label className="mt-4 inline-flex items-center gap-2 text-xs text-[#6F6A62] cursor-pointer">
          <input
            type="checkbox"
            checked={ignoreTimeWindow}
            onChange={(e) => setIgnoreTimeWindow(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#A88962]"
          />
          Allow early check-in (override standard 60-minute pre-slot gate window)
        </label>
      )}

      {/* Verifying Spinner */}
      {verifying && (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-[#F5F1E9] p-3.5 text-xs font-medium text-[#222321]">
          <Loader2 className="h-4 w-4 animate-spin text-[#A88962]" aria-hidden="true" />
          Validating cryptographic QR signature with server...
        </div>
      )}

      {/* Rich Verification Result Card */}
      {verificationResult && (
        <div
          className={`mt-5 rounded-2xl border p-4 sm:p-5 ${
            verificationResult.ok
              ? 'border-emerald-700/25 bg-emerald-50/75'
              : 'border-red-600/25 bg-red-50/80'
          }`}
        >
          {verificationResult.ok ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-800">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <span className="font-display text-lg font-medium">Check-In Verified &amp; Recorded</span>
                </div>
                <Badge tone="emerald">{verificationResult.data.bookingReference}</Badge>
              </div>
              <div className="grid gap-2 text-xs text-emerald-950 sm:grid-cols-2">
                <div>
                  <span className="text-emerald-800/80">Player:</span>{' '}
                  <strong>{verificationResult.data.customerName || 'Player'}</strong>
                </div>
                <div>
                  <span className="text-emerald-800/80">Venue · Court:</span>{' '}
                  <strong>
                    {[verificationResult.data.facilityName, verificationResult.data.resourceName]
                      .filter(Boolean)
                      .join(' · ') || 'Booked Court'}
                  </strong>
                </div>
                {verificationResult.data.startAt && (
                  <div>
                    <span className="text-emerald-800/80">Slot Start:</span>{' '}
                    <span className="font-mono-tabular">{formatDateTime(verificationResult.data.startAt)}</span>
                  </div>
                )}
                <div>
                  <span className="text-emerald-800/80">Checked In At:</span>{' '}
                  <span className="font-mono-tabular">{formatDateTime(verificationResult.data.checkedInAt)}</span>
                </div>
              </div>
              {mode === 'camera' && (
                <Button type="button" size="sm" variant="outline" onClick={() => void startCamera()}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Scan Next Player
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-red-800">
                <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="font-medium text-sm">{verificationResult.message}</span>
              </div>
              {verificationResult.code === 'QR_OUTSIDE_WINDOW' && allowEarlyOverride && !ignoreTimeWindow && (
                <p className="text-xs text-red-700">
                  Tip: For testing a future-dated booking early, enable &ldquo;Allow early check-in&rdquo; above and scan again.
                </p>
              )}
              {mode === 'camera' && (
                <Button type="button" size="sm" variant="outline" onClick={() => void startCamera()}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry Camera Scan
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
