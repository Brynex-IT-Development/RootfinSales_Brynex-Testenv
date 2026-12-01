/* eslint-disable react/prop-types */
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, RefreshCw, X } from "lucide-react";
import { processImageFiles } from "../utils/imageUpload";

// Must stay in line with the backend limits in TransactionController (CreatePayment).
const ATTACHMENT_LIMITS = {
  MAX_FILES: 5,
  MAX_FILE_BYTES: 4 * 1024 * 1024, // per photo, after compression
  MAX_TOTAL_BYTES: 12 * 1024 * 1024, // all photos together, after compression
};

const formatSize = (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const newId = () =>
  (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/* ───────────────────────── Camera ───────────────────────── */

const cameraErrorMessage = (error) => {
  if (typeof window !== "undefined" && window.isSecureContext === false) {
    return "The camera only works on a secure (https) connection.";
  }
  switch (error?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera permission was denied. Allow camera access in your browser settings, or choose a photo instead.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No camera was found on this device.";
    case "NotReadableError":
      return "The camera is being used by another app. Close it and try again.";
    default:
      return "The camera could not be started.";
  }
};

const CameraModal = ({ onClose, onCapture, onFallback }) => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState("starting"); // starting | live | preview | error
  const [error, setError] = useState("");
  const [facing, setFacing] = useState("environment");
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [preview, setPreview] = useState(null); // { url, blob }

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const startStream = useCallback(async (facingMode) => {
    stopStream();
    setStatus("starting");
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(window.isSecureContext === false
        ? "The camera only works on a secure (https) connection."
        : "This browser does not support the camera.");
      setStatus("error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setStatus("live");
      navigator.mediaDevices.enumerateDevices?.()
        .then((devices) => setHasMultipleCameras(devices.filter((d) => d.kind === "videoinput").length > 1))
        .catch(() => {});
    } catch (err) {
      setError(cameraErrorMessage(err));
      setStatus("error");
    }
  }, [stopStream]);

  useEffect(() => {
    startStream(facing);
    return stopStream;
  }, [facing, startStream, stopStream]);

  useEffect(() => () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
  }, [preview]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      setPreview({ url: URL.createObjectURL(blob), blob });
      setStatus("preview");
      stopStream();
    }, "image/jpeg", 0.92);
  };

  const retake = () => {
    setPreview(null);
    startStream(facing);
  };

  const usePhoto = () => {
    if (!preview?.blob) return;
    const file = new File([preview.blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" });
    onCapture(file);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/60 px-4" role="dialog" aria-modal="true" aria-label="Take a photo">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#F0F0F0] px-5 py-3.5">
          <h2 className="text-[14px] font-semibold text-[#212121]">Take a photo</h2>
          <button type="button" onClick={onClose} aria-label="Close camera"
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#7A7A7A] hover:bg-[#F5F5F5] cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <div className="relative bg-black aspect-[4/3]">
          <video ref={videoRef} playsInline muted
            className={`h-full w-full object-contain ${status === "live" ? "" : "hidden"}`} />
          {status === "preview" && preview && (
            <img src={preview.url} alt="Captured receipt" className="h-full w-full object-contain" />
          )}
          {status === "starting" && (
            <div className="absolute inset-0 flex items-center justify-center text-[13px] text-white/80">Starting camera…</div>
          )}
          {status === "error" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-[13px] text-white/90 leading-relaxed">{error}</p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-4">
          <div>
            {status === "live" && hasMultipleCameras && (
              <button type="button" onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
                className="inline-flex items-center gap-1.5 h-[38px] px-3.5 rounded-[10px] border border-[#E5E5E5] bg-white text-[13px] font-medium text-[#212121] hover:bg-[#FAFAFA] cursor-pointer">
                <RefreshCw size={14} /> Switch camera
              </button>
            )}
            {status === "error" && (
              <button type="button" onClick={() => { onFallback(); onClose(); }}
                className="inline-flex items-center gap-1.5 h-[38px] px-3.5 rounded-[10px] border border-[#E5E5E5] bg-white text-[13px] font-medium text-[#212121] hover:bg-[#FAFAFA] cursor-pointer">
                <ImagePlus size={14} /> Choose photo instead
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            {status === "preview" ? (
              <>
                <button type="button" onClick={retake}
                  className="h-[38px] px-4 rounded-[10px] border border-[#E5E5E5] bg-white text-[13px] font-medium text-[#212121] hover:bg-[#FAFAFA] cursor-pointer">
                  Retake
                </button>
                <button type="button" onClick={usePhoto}
                  className="h-[38px] px-5 rounded-[10px] bg-[#F2572B] hover:bg-[#D9431A] text-[13px] font-semibold text-white cursor-pointer">
                  Use photo
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={onClose}
                  className="h-[38px] px-4 rounded-[10px] border border-[#E5E5E5] bg-white text-[13px] font-medium text-[#212121] hover:bg-[#FAFAFA] cursor-pointer">
                  Cancel
                </button>
                <button type="button" onClick={capture} disabled={status !== "live"}
                  className="inline-flex items-center gap-1.5 h-[38px] px-5 rounded-[10px] bg-[#F2572B] hover:bg-[#D9431A] text-[13px] font-semibold text-white cursor-pointer disabled:!bg-[#E9E9E9] disabled:!text-[#6A6A6A] disabled:!opacity-100 disabled:cursor-not-allowed">
                  <Camera size={15} /> Capture
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ───────────────────────── Uploader ───────────────────────── */

/**
 * Several receipt photos for an income/expense entry: browse, drag & drop, or take a
 * photo with the camera. Photos are compressed in the browser before upload.
 *
 * @param {Array}    files     processed photos ({ id, base64, name, size, originalSize, compressed })
 * @param {Function} onChange  React state setter for `files` (called with an updater function)
 */
const AttachmentUploader = ({ files = [], onChange, maxFiles = ATTACHMENT_LIMITS.MAX_FILES, disabled = false }) => {
  const fileInputRef = useRef(null);
  const captureInputRef = useRef(null);
  const [processing, setProcessing] = useState(false);
  const [errors, setErrors] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const remaining = Math.max(0, maxFiles - files.length);
  const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);

  const addFiles = async (incoming) => {
    const list = Array.from(incoming || []).filter(Boolean);
    if (list.length === 0) return;
    const nextErrors = [];
    if (remaining === 0) {
      setErrors([`You can attach up to ${maxFiles} photos. Remove one to add another.`]);
      return;
    }
    if (list.length > remaining) {
      nextErrors.push(`Only ${remaining} more photo${remaining === 1 ? "" : "s"} can be added (max ${maxFiles}).`);
    }
    setProcessing(true);
    try {
      const { images, errors: processErrors } = await processImageFiles(list.slice(0, remaining));
      nextErrors.push(...processErrors);
      let runningTotal = totalBytes;
      const accepted = [];
      images.forEach((img) => {
        if (img.size > ATTACHMENT_LIMITS.MAX_FILE_BYTES) {
          nextErrors.push(`${img.name}: still ${formatSize(img.size)} after compression (max ${formatSize(ATTACHMENT_LIMITS.MAX_FILE_BYTES)}). Use a JPG/PNG photo or take one with the camera.`);
          return;
        }
        if (runningTotal + img.size > ATTACHMENT_LIMITS.MAX_TOTAL_BYTES) {
          nextErrors.push(`${img.name}: the attachments would exceed ${formatSize(ATTACHMENT_LIMITS.MAX_TOTAL_BYTES)} in total.`);
          return;
        }
        runningTotal += img.size;
        accepted.push({ ...img, id: newId() });
      });
      if (accepted.length > 0) onChange((prev) => [...(prev || []), ...accepted].slice(0, maxFiles));
    } catch (error) {
      console.error("Attachment processing failed:", error);
      nextErrors.push("Failed to process the photo. Please try again.");
    } finally {
      setErrors(nextErrors);
      setProcessing(false);
    }
  };

  const handleInput = (e) => {
    addFiles(e.target.files);
    e.target.value = "";
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (!disabled) addFiles(e.dataTransfer?.files);
  };

  const removeFile = (id) => {
    setErrors([]);
    onChange((prev) => (prev || []).filter((f) => f.id !== id));
  };

  const busy = disabled || processing;

  return (
    <div className="space-y-3">
      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed px-5 py-5 text-center transition-colors ${
          dragActive ? "border-[#F2572B] bg-[#FEF3EE]" : "border-[#E5E5E5] bg-[#FAFAFA]"
        }`}
      >
        <p className="text-[13px] font-medium text-[#525252]">
          {remaining > 0 ? "Drag photos here, or" : `Maximum of ${maxFiles} photos attached`}
        </p>
        {remaining > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
            <button type="button" onClick={() => fileInputRef.current?.click()} disabled={busy}
              className="inline-flex items-center gap-1.5 h-[36px] px-3.5 rounded-[10px] border border-[#E5E5E5] bg-white text-[13px] font-medium text-[#212121] hover:bg-[#F5F5F5] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
              <ImagePlus size={15} className="text-[#F2572B]" /> Browse files
            </button>
            <button type="button" onClick={() => setCameraOpen(true)} disabled={busy}
              className="inline-flex items-center gap-1.5 h-[36px] px-3.5 rounded-[10px] border border-[#E5E5E5] bg-white text-[13px] font-medium text-[#212121] hover:bg-[#F5F5F5] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
              <Camera size={15} className="text-[#F2572B]" /> Take photo
            </button>
          </div>
        )}
        <p className="mt-2.5 text-[11.5px] text-[#8A8A8A]">
          {processing
            ? "Compressing photo…"
            : `Up to ${maxFiles} photos · large photos are compressed automatically`}
        </p>
        <input ref={fileInputRef} type="file" multiple onChange={handleInput} className="hidden"
          accept="image/jpeg,image/png,image/gif,image/webp,image/heic,image/heif" />
        {/* Native camera picker: used on phones when the in-page camera is not available */}
        <input ref={captureInputRef} type="file" accept="image/*" capture="environment" onChange={handleInput} className="hidden" />
      </div>

      {files.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between text-[11.5px] text-[#7A7A7A]">
            <span>{files.length} of {maxFiles} attached</span>
            <span>{formatSize(totalBytes)} total</span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
            {files.map((file, index) => (
              <div key={file.id || index} className="relative aspect-square overflow-hidden rounded-[10px] border border-[#EAEAEA] bg-[#FAFAFA]">
                <img src={file.base64} alt={file.name || `Receipt ${index + 1}`} className="h-full w-full object-cover" />
                <button type="button" onClick={() => removeFile(file.id)} disabled={disabled} aria-label={`Remove ${file.name || `photo ${index + 1}`}`}
                  className="absolute right-1.5 top-1.5 h-6 w-6 inline-flex items-center justify-center rounded-full bg-black/60 text-white hover:bg-[#DC2626] cursor-pointer">
                  <X size={13} />
                </button>
                <span className="absolute bottom-0 inset-x-0 bg-black/55 px-1.5 py-0.5 text-[10.5px] text-white truncate">
                  {formatSize(file.size || 0)}{file.compressed ? " · compressed" : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {errors.length > 0 && (
        <div className="space-y-1.5">
          {errors.map((message, idx) => (
            <div key={idx} className="rounded-[8px] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[12px] text-[#B91C1C]">
              {message}
            </div>
          ))}
        </div>
      )}

      {cameraOpen && (
        <CameraModal
          onClose={() => setCameraOpen(false)}
          onCapture={(file) => addFiles([file])}
          onFallback={() => captureInputRef.current?.click()}
        />
      )}
    </div>
  );
};

export default AttachmentUploader;
