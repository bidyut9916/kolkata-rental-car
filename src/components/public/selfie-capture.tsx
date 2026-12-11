"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, Camera, Check, RotateCcw } from "lucide-react";
import { uploadPrivateCustomerDocument } from "@/lib/uploads/customer-document-client";
import type { VerifiedCustomerDocument } from "@/lib/uploads/customer-document-policy";

type Props = {
  uploaded: VerifiedCustomerDocument | null;
  onUploadStarted: () => void;
  onUploaded: (document: VerifiedCustomerDocument) => void;
  onBack: () => void;
  onContinue: () => void;
};

export function SelfieCapture({ uploaded, onUploadStarted, onUploaded, onBack, onContinue }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (cameraActive && video && stream) {
      video.srcObject = stream;
      void video.play().catch(() => setCameraError("Camera preview could not start. Try the camera capture option below."));
    }
  }, [cameraActive]);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraActive(false);
  }

  async function startCamera() {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Live camera access is not available in this browser. Use the camera capture control below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } },
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      setCameraError("Camera access was unavailable or denied. Use the camera capture control below.");
    }
  }

  async function uploadSelfie(file: File) {
    setUploadError("");
    setUploading(true);
    onUploadStarted();
    const nextPreviewUrl = URL.createObjectURL(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(nextPreviewUrl);
    try {
      const result = await uploadPrivateCustomerDocument("selfie", file);
      onUploaded(result);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Unable to upload the selfie.");
    } finally {
      setUploading(false);
    }
  }

  async function captureFrame() {
    const video = videoRef.current;
    if (!video || video.videoWidth < 1 || video.videoHeight < 1) {
      setCameraError("Camera is not ready yet. Try again in a moment.");
      return;
    }
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      setCameraError("Camera capture is unavailable in this browser.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    if (!blob) {
      setCameraError("The selfie could not be captured. Try again.");
      return;
    }
    stopCamera();
    await uploadSelfie(new File([blob], "selfie.jpg", { type: "image/jpeg" }));
  }

  const canContinue = Boolean(uploaded) && !uploading;

  return (
    <section className="mt-5 rounded-2xl border border-border bg-bg p-4 shadow-sm sm:p-6" aria-labelledby="selfie-title">
      <p className="text-sm font-semibold text-accent">Step 3 · Identity verification</p>
      <h2 id="selfie-title" className="mt-1 text-xl font-bold">Take a live selfie</h2>
      <p className="mt-1 text-sm leading-6 text-text-muted">Use your camera to take a clear, current photo of yourself. The selfie is uploaded to private storage.</p>

      {cameraError && <p role="alert" className="mt-4 rounded-xl border border-accent bg-bg-alt px-3 py-2 text-sm text-accent">{cameraError}</p>}
      {uploadError && <p role="alert" className="mt-4 rounded-xl border border-accent bg-bg-alt px-3 py-2 text-sm text-accent">{uploadError}</p>}

      <div className="mt-5 grid gap-5 sm:grid-cols-2 sm:items-start">
        <div className="overflow-hidden rounded-2xl border border-border bg-bg-alt">
          {cameraActive
            ? <video ref={videoRef} autoPlay playsInline muted aria-label="Live front camera preview" className="aspect-[4/3] w-full scale-x-[-1] object-cover" />
            : previewUrl
              ? <Image src={previewUrl} alt="Selfie selected for private upload" width={800} height={600} unoptimized className="aspect-[4/3] w-full object-cover" />
              : <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-text-muted"><Camera size={30} aria-hidden="true" className="text-accent" />Your camera preview will appear here.</div>}
        </div>

        <div className="space-y-3">
          {cameraActive ? (
            <>
              <button type="button" onClick={() => void captureFrame()} disabled={uploading} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-bold text-btn-text hover:opacity-90 disabled:opacity-60"><Camera size={17} aria-hidden="true" /> Capture selfie</button>
              <button type="button" onClick={stopCamera} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-bg-alt">Cancel camera</button>
            </>
          ) : (
            <button type="button" onClick={() => void startCamera()} disabled={uploading} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-bold text-btn-text hover:opacity-90 disabled:opacity-60"><Camera size={17} aria-hidden="true" /> Open front camera</button>
          )}

          <div className="rounded-xl border border-border p-3">
            <label htmlFor="selfie-camera-upload" className="mb-2 block text-sm font-semibold">Camera capture alternative</label>
            <input id="selfie-camera-upload" type="file" accept="image/jpeg,image/png,image/webp" capture="user" disabled={uploading} className="block min-h-11 w-full cursor-pointer rounded-lg border border-border bg-bg px-2 py-2 text-xs file:mr-2 file:min-h-8 file:rounded-md file:border-0 file:bg-bg-alt file:px-2 file:font-semibold file:text-text" onChange={(event) => {
              const file = event.target.files?.[0];
              stopCamera();
              if (file) void uploadSelfie(file);
              event.target.value = "";
            }} />
            <p className="mt-2 text-xs leading-5 text-text-muted">For browsers without live preview, this asks the device camera to capture a selfie.</p>
          </div>

          <p role="status" aria-live="polite" className="flex min-h-6 items-center gap-2 text-sm text-text-muted">
            {uploading ? "Uploading and verifying selfie…" : uploaded ? <><Check size={16} aria-hidden="true" className="text-accent" /> Selfie uploaded and verified</> : "No selfie uploaded"}
          </p>
          {uploaded && !uploading && <button type="button" onClick={() => void startCamera()} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-accent hover:underline"><RotateCcw size={15} aria-hidden="true" /> Retake selfie</button>}
        </div>
      </div>

      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <button type="button" onClick={() => { stopCamera(); onBack(); }} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border px-5 text-sm font-semibold hover:bg-bg-alt"><ArrowLeft size={16} aria-hidden="true" /> Back to documents</button>
        <button type="button" onClick={onContinue} disabled={!canContinue} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-5 text-sm font-bold text-btn-text hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">Continue to email verification</button>
      </div>
    </section>
  );
}
