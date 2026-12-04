import { MediaView } from "./Media";
import type { QuestionContentValue } from "../questionDrafts";

export default function QuestionContent({
  text,
  imageUrl,
  audioUrl,
  label,
}: QuestionContentValue & { label: string }) {
  return (
    <div className="min-w-0 space-y-2">
      {text && <p className="whitespace-pre-wrap break-words">{text}</p>}
      {imageUrl && <MediaView type="IMAGE" url={imageUrl} alt={label} />}
      {audioUrl && <MediaView type="AUDIO" url={audioUrl} alt={label} />}
    </div>
  );
}
