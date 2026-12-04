import { EducationLevel, Grade, GradeGroup, HighSchoolGrade } from "./types";

export const FUNDAMENTAL_GRADES = {
  [GradeGroup.ANOS_INICIAIS]: [
    Grade.PRIMEIRO_ANO, Grade.SEGUNDO_ANO, Grade.TERCEIRO_ANO, Grade.QUARTO_ANO, Grade.QUINTO_ANO,
  ],
  [GradeGroup.ANOS_FINAIS]: [
    Grade.SEXTO_ANO, Grade.SETIMO_ANO, Grade.OITAVO_ANO, Grade.NONO_ANO,
  ],
} as const;

export const GRADE_LABELS: Record<Grade, string> = {
  PRIMEIRO_ANO: "1º ano",
  SEGUNDO_ANO: "2º ano",
  TERCEIRO_ANO: "3º ano",
  QUARTO_ANO: "4º ano",
  QUINTO_ANO: "5º ano",
  SEXTO_ANO: "6º ano",
  SETIMO_ANO: "7º ano",
  OITAVO_ANO: "8º ano",
  NONO_ANO: "9º ano",
};

export const HIGH_SCHOOL_LABELS: Record<HighSchoolGrade, string> = {
  PRIMEIRO: "1º ano · Ensino Médio",
  SEGUNDO: "2º ano · Ensino Médio",
  TERCEIRO: "3º ano · Ensino Médio",
};

export type FundamentalGroup = keyof typeof FUNDAMENTAL_GRADES;

export type ActivityGrade =
  | { educationLevel: "ENSINO_FUNDAMENTAL"; gradeGroup: FundamentalGroup; grade: Grade; highSchoolYear: null }
  | { educationLevel: "ENSINO_MEDIO"; gradeGroup: "ENSINO_MEDIO"; grade: null; highSchoolYear: HighSchoolGrade };

export const DEFAULT_ACTIVITY_GRADE: ActivityGrade = {
  educationLevel: EducationLevel.ENSINO_FUNDAMENTAL,
  gradeGroup: GradeGroup.ANOS_INICIAIS,
  grade: Grade.PRIMEIRO_ANO,
  highSchoolYear: null,
};
