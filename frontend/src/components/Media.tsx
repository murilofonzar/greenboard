import { useEffect, useRef, useState } from "react";
import { getErrorMessage, mediaUrl, uploadMedia } from "../api";
import type { ActivityMedia, MediaType, MediaUploadResponse } from "../types";

const ACCEPT: Record<MediaType, string> = {
  IMAGE: "image/jpeg,image/png,image/gif,image/webp",
  AUDIO: "audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/webm,audio/mp4,audio/x-m4a,audio/aac,.mp3,.wav,.ogg,.m4a,.aac,.webm",
};

const MAX_SIZE_MB = 10;

interface MediaUploadButtonProps {
  type: MediaType;
  label: string;
  onUploaded: (media: MediaUploadResponse) => void;
  className?: string;
  onPendingChange?: (delta: number) => void;
}

export function MediaUploadButton({
  type,
  label,
  onUploaded,
  className = "bg-purple-700 hover:bg-purple-600",
  onPendingChange,
}: MediaUploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setError(null);

    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setError(`Arquivo maior que ${MAX_SIZE_MB} MB`);
      return;
    }

    try {
      setUploading(true);
      onPendingChange?.(1);
      onUploaded(await uploadMedia(file));
    } catch (err) {
      setError(getErrorMessage(err, "Erro ao enviar arquivo"));
    } finally {
      setUploading(false);
      onPendingChange?.(-1);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="inline-flex flex-col">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT[type]}
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className={`${className} px-4 py-2 rounded-xl disabled:opacity-50`}
      >
        {uploading ? "Enviando..." : label}
      </button>
      {error && <span className="text-red-300 text-sm mt-1">{error}</span>}
    </div>
  );
}

interface AudioRecorderButtonProps {
  onUploaded: (media: MediaUploadResponse) => void;
  className?: string;
  onPendingChange?: (delta: number) => void;
}

function formatRecordingTime(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

type RecordingStatus = "idle" | "requesting" | "recording" | "stopping" | "uploading";

function AudioRecorderButton({
  onUploaded,
  className = "bg-red-700 hover:bg-red-600",
  onPendingChange,
}: AudioRecorderButtonProps) {
  const [status, setStatus] = useState<RecordingStatus>("idle");
  const [seconds, setSeconds] = useState(0);
  const [draft, setDraft] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const startedAt = useRef(0);
  const active = useRef(false);
  const previewUrl = useRef<string | null>(null);
  const onUploadedRef = useRef(onUploaded);

  useEffect(() => {
    onUploadedRef.current = onUploaded;
  }, [onUploaded]);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      const recorder = recorderRef.current;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        if (recorder.state !== "inactive") recorder.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    };
  }, []);

  useEffect(() => {
    if (status !== "recording") return;
    const interval = window.setInterval(() => {
      setSeconds(Math.floor((performance.now() - startedAt.current) / 1000));
    }, 250);
    return () => window.clearInterval(interval);
  }, [status]);

  const releaseMicrophone = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
  };

  const discard = () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    setDraft(null);
    setError(null);
  };

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Este navegador não oferece suporte à gravação de áudio.");
      return;
    }

    setStatus("requesting");
    setSeconds(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const chunks: Blob[] = [];

      const supportedMimeType = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((mimeType) => MediaRecorder.isTypeSupported(mimeType));
      const recorder = new MediaRecorder(
        stream,
        supportedMimeType ? { mimeType: supportedMimeType } : undefined,
      );
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = () => {
        recorder.onstop = null;
        releaseMicrophone();
        setStatus("idle");
        setError("A gravação foi interrompida. Tente novamente.");
      };
      recorder.onstop = () => {
        setSeconds(Math.floor((performance.now() - startedAt.current) / 1000));
        releaseMicrophone();
        setStatus("idle");

        const mimeType = (recorder.mimeType || chunks[0]?.type || "audio/webm").split(";")[0];
        const extension = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg" }[mimeType];
        if (!extension || !chunks.length) {
          setError("Não foi possível preparar o áudio. Tente gravar novamente.");
          return;
        }
        const file = new File(chunks, `gravacao-${Date.now()}.${extension}`, { type: mimeType });
        if (file.size > MAX_SIZE_MB * 1024 * 1024) {
          setError(`Gravação maior que ${MAX_SIZE_MB} MB`);
          return;
        }
        const url = URL.createObjectURL(file);
        previewUrl.current = url;
        setDraft({ file, url });
      };

      recorder.start();
      startedAt.current = performance.now();
      setStatus("recording");
    } catch (error) {
      releaseMicrophone();
      if (!active.current) return;
      setStatus("idle");
      setError(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Permita o acesso ao microfone para gravar."
          : "Não foi possível iniciar a gravação.",
      );
    }
  };

  const uploadRecording = async () => {
    if (!draft) return;
    setStatus("uploading");
    onPendingChange?.(1);
    setError(null);

    try {
      const media = await uploadMedia(draft.file);
      if (active.current) {
        onUploadedRef.current(media);
        discard();
      }
    } catch (error) {
      if (active.current) setError(getErrorMessage(error, "Erro ao enviar gravação"));
    } finally {
      onPendingChange?.(-1);
      if (active.current) setStatus("idle");
    }
  };

  const actionClass = "rounded-xl px-4 py-2 disabled:opacity-50";

  return (
    <div className="min-w-0 space-y-2">
      {!draft && status === "idle" && (
        <button type="button" onClick={() => void startRecording()} className={`${className} ${actionClass}`}>
          Gravar áudio
        </button>
      )}
      {status === "requesting" && <p role="status">Aguardando permissão do microfone…</p>}
      {(status === "recording" || status === "stopping") && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-red-950 p-2">
          <span role="status" className="flex items-center gap-2 text-red-100">
            <span aria-hidden="true" className="h-3 w-3 rounded-full bg-red-400 motion-safe:animate-pulse" />
            {status === "recording" ? "Gravando" : "Finalizando"}
          </span>
          <span aria-label="Tempo de gravação" className="font-mono tabular-nums">{formatRecordingTime(seconds)}</span>
          <button
            type="button"
            disabled={status === "stopping"}
            onClick={() => {
              const recorder = recorderRef.current;
              if (recorder?.state !== "recording") return;
              setStatus("stopping");
              recorder.stop();
            }}
            className={`${className} ${actionClass}`}
          >
            Parar gravação
          </button>
        </div>
      )}
      {draft && (
        <div className="space-y-2 rounded-xl bg-black/40 p-3">
          <p className="text-sm">Prévia da gravação · {formatRecordingTime(seconds)}</p>
          <audio aria-label="Prévia da gravação" controls src={draft.url} className="w-full max-w-full" />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={status === "uploading"} onClick={() => void uploadRecording()} className={`bg-green-700 hover:bg-green-600 ${actionClass}`}>
              {status === "uploading" ? "Enviando…" : "Usar gravação"}
            </button>
            <button type="button" disabled={status === "uploading"} onClick={discard} className={`bg-white/10 ${actionClass}`}>
              Descartar
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    </div>
  );
}

interface MediaViewProps {
  type: MediaType;
  url: string;
  caption?: string | null;
  alt?: string;
}

export function MediaView({ type, url, caption, alt }: MediaViewProps) {
  return (
    <figure className="bg-black/20 rounded-xl p-3">
      {type === "IMAGE" ? (
        <img
          src={mediaUrl(url)}
          alt={alt || caption || "Imagem da atividade"}
          className="max-h-80 w-auto mx-auto rounded-lg object-contain"
          loading="lazy"
        />
      ) : (
        <audio controls preload="none" src={mediaUrl(url)} aria-label={alt} className="w-full">
          Seu navegador não suporta áudio.
        </audio>
      )}
      {caption && (
        <figcaption className="text-sm text-gray-300 mt-2 text-center">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

export function MediaGallery({ media }: { media?: ActivityMedia[] }) {
  if (!media?.length) return null;

  return (
    <div className="grid gap-4 md:grid-cols-2 mb-8">
      {media.map((m, i) => (
        <MediaView key={m.id ?? i} type={m.type} url={m.url} caption={m.caption} />
      ))}
    </div>
  );
}

interface ActivityMediaEditorProps {
  value: ActivityMedia[];
  onChange: (media: ActivityMedia[]) => void;
}

export function ActivityMediaEditor({ value, onChange }: ActivityMediaEditorProps) {
  const add = (uploaded: MediaUploadResponse) =>
    onChange([
      ...value,
      { type: uploaded.type, url: uploaded.url, mimeType: uploaded.mimeType, caption: "" },
    ]);

  const updateCaption = (index: number, caption: string) =>
    onChange(value.map((m, i) => (i === index ? { ...m, caption } : m)));

  const remove = (index: number) => onChange(value.filter((_, i) => i !== index));

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Imagens e áudios da atividade</h2>
      <p className="text-sm text-gray-300">
        Os alunos verão as imagens e poderão ouvir os áudios antes de responder.
        Formatos: JPG, PNG, GIF, WEBP, MP3, WAV, OGG, M4A (até {MAX_SIZE_MB} MB).
      </p>

      {value.map((m, i) => (
        <div key={`${m.url}-${i}`} className="bg-white/10 rounded-xl p-3 space-y-2">
          <MediaView type={m.type} url={m.url} />
          <div className="flex gap-2">
            <input
              placeholder="Legenda (opcional)"
              className="flex-1 p-2 rounded-lg bg-white text-black"
              value={m.caption ?? ""}
              maxLength={255}
              onChange={(e) => updateCaption(i, e.target.value)}
            />
            <button
              type="button"
              onClick={() => remove(i)}
              className="bg-red-700 hover:bg-red-600 px-4 rounded-lg"
            >
              Remover
            </button>
          </div>
        </div>
      ))}

      <div className="flex flex-wrap gap-3">
        <MediaUploadButton type="IMAGE" label="+ Adicionar imagem" onUploaded={add} />
        <MediaUploadButton type="AUDIO" label="+ Adicionar áudio" onUploaded={add} />
        <AudioRecorderButton
          onUploaded={add}
          className="bg-red-700 hover:bg-red-600"
        />
      </div>
    </div>
  );
}

interface QuestionMediaEditorProps {
  imageUrl?: string | null;
  audioUrl?: string | null;
  onChange: (field: "imageUrl" | "audioUrl", value: string | null) => void;
  onPendingChange?: (delta: number) => void;
}

export function QuestionMediaEditor({ imageUrl, audioUrl, onChange, onPendingChange }: QuestionMediaEditorProps) {
  return (
    <div className="space-y-3">
      {imageUrl && (
        <div className="space-y-2">
          <MediaView type="IMAGE" url={imageUrl} />
          <button
            type="button"
            onClick={() => onChange("imageUrl", null)}
            className="text-red-300 text-sm underline"
          >
            Remover imagem
          </button>
        </div>
      )}

      {audioUrl && (
        <div className="space-y-2">
          <MediaView type="AUDIO" url={audioUrl} />
          <button
            type="button"
            onClick={() => onChange("audioUrl", null)}
            className="text-red-300 text-sm underline"
          >
            Remover áudio
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <MediaUploadButton
          type="IMAGE"
          label={imageUrl ? "Trocar imagem" : "+ Imagem"}
          onPendingChange={onPendingChange}
          className="bg-indigo-700 hover:bg-indigo-600"
          onUploaded={(m) => onChange("imageUrl", m.url)}
        />
        <MediaUploadButton
          type="AUDIO"
          label={audioUrl ? "Trocar áudio" : "+ Áudio"}
          onPendingChange={onPendingChange}
          className="bg-indigo-700 hover:bg-indigo-600"
          onUploaded={(m) => onChange("audioUrl", m.url)}
        />
        <AudioRecorderButton
          onUploaded={(m) => onChange("audioUrl", m.url)}
          onPendingChange={onPendingChange}
          className="bg-red-700 hover:bg-red-600"
        />
      </div>
    </div>
  );
}
