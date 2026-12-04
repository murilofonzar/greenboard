import type { Question } from "./types";

export interface QuestionContentValue {
  text: string;
  imageUrl: string;
  audioUrl: string;
}

export interface DraftOption extends QuestionContentValue {
  id: number;
}

export interface DraftQuestion extends QuestionContentValue {
  id: number;
  options: DraftOption[];
  multipleSelection: boolean;
  correctIds: number[];
}

let draftId = 0;
export function createDraftOption(text = "", imageUrl = "", audioUrl = ""): DraftOption {
  return { id: ++draftId, text, imageUrl, audioUrl };
}

export function createDraftQuestion(question?: Question): DraftQuestion {
  const options = question
    ? question.options.map((text, index) => createDraftOption(text, question.optionImageUrls?.[index], question.optionAudioUrls?.[index]))
    : [createDraftOption(), createDraftOption()];
  const correct = question?.correctOptions?.length
    ? question.correctOptions
    : question?.answer === undefined ? [] : [question.answer];
  return {
    id: ++draftId,
    text: question?.statement ?? "",
    imageUrl: question?.imageUrl ?? "",
    audioUrl: question?.audioUrl ?? "",
    options,
    multipleSelection: question?.multipleSelection ?? false,
    correctIds: correct.flatMap((index) => options[index] ? [options[index].id] : []),
  };
}

export function toQuestionPayload(questions: DraftQuestion[]) {
  return questions.map((question) => ({
    statement: question.text.trim(),
    imageUrl: question.imageUrl || undefined,
    audioUrl: question.audioUrl || undefined,
    multipleSelection: question.multipleSelection,
    correctOptions: question.options.flatMap((option, index) => question.correctIds.includes(option.id) ? [index] : []),
    options: question.options.map((option) => option.text.trim()),
    optionImageUrls: question.options.map((option) => option.imageUrl),
    optionAudioUrls: question.options.map((option) => option.audioUrl),
  }));
}

export function getOptionContent(question: Question, index: number): QuestionContentValue {
  return {
    text: question.options[index] ?? "",
    imageUrl: question.optionImageUrls?.[index] ?? "",
    audioUrl: question.optionAudioUrls?.[index] ?? "",
  };
}
