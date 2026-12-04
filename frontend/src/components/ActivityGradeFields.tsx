import { EducationLevel, GradeGroup, HighSchoolGrade } from "../types";
import type { Grade } from "../types";
import { DEFAULT_ACTIVITY_GRADE, FUNDAMENTAL_GRADES, GRADE_LABELS, HIGH_SCHOOL_LABELS } from "../schoolYears";
import type { ActivityGrade, FundamentalGroup } from "../schoolYears";

export default function ActivityGradeFields({
  value,
  onChange,
}: {
  value: ActivityGrade;
  onChange: (value: ActivityGrade) => void;
}) {
  const fieldClass = "w-full rounded-xl bg-white p-3 text-black";

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <label className="space-y-1">
        <span className="block text-sm">Nível de ensino</span>
        <select
          aria-label="Nível de ensino"
          className={fieldClass}
          value={value.educationLevel}
          onChange={(event) => onChange(event.target.value === EducationLevel.ENSINO_MEDIO
            ? { educationLevel: EducationLevel.ENSINO_MEDIO, gradeGroup: GradeGroup.ENSINO_MEDIO, grade: null, highSchoolYear: HighSchoolGrade.PRIMEIRO }
            : DEFAULT_ACTIVITY_GRADE)}
        >
          <option value={EducationLevel.ENSINO_FUNDAMENTAL}>Ensino Fundamental</option>
          <option value={EducationLevel.ENSINO_MEDIO}>Ensino Médio</option>
        </select>
      </label>
      {value.educationLevel === EducationLevel.ENSINO_FUNDAMENTAL ? (
        <>
          <label className="space-y-1">
            <span className="block text-sm">Etapa</span>
            <select
              aria-label="Etapa"
              className={fieldClass}
              value={value.gradeGroup}
              onChange={(event) => {
                const gradeGroup = event.target.value as FundamentalGroup;
                onChange({ ...value, gradeGroup, grade: FUNDAMENTAL_GRADES[gradeGroup][0] });
              }}
            >
              <option value={GradeGroup.ANOS_INICIAIS}>Anos iniciais</option>
              <option value={GradeGroup.ANOS_FINAIS}>Anos finais</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="block text-sm">Ano escolar</span>
            <select aria-label="Ano escolar" className={fieldClass} value={value.grade} onChange={(event) => onChange({ ...value, grade: event.target.value as Grade })}>
              {FUNDAMENTAL_GRADES[value.gradeGroup].map((grade) => (
                <option key={grade} value={grade}>{GRADE_LABELS[grade]}</option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <label className="space-y-1">
          <span className="block text-sm">Ano escolar</span>
          <select aria-label="Ano escolar" className={fieldClass} value={value.highSchoolYear} onChange={(event) => onChange({ ...value, highSchoolYear: event.target.value as HighSchoolGrade })}>
            {Object.values(HighSchoolGrade).map((year) => (
              <option key={year} value={year}>{HIGH_SCHOOL_LABELS[year]}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
