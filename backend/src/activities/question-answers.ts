export function getCorrectOptions(question: { correctOptions: number[]; answer: number }): number[] {
  return question.correctOptions.length ? question.correctOptions : [question.answer];
}

export function matchesCorrectOptions(selection: number[], correct: number[]): boolean {
  return selection.length === correct.length &&
    new Set(selection).size === selection.length &&
    selection.every((option) => correct.includes(option));
}
