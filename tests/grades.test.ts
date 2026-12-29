import { describe, expect, it } from "vitest";
import { as, createStudent, createUser } from "./helpers/factories.js";

const result = (studentId: string, marksObtained: number, change = {}) => ({
  studentId,
  subject: "Mathematics",
  examType: "Mid-Term Exam",
  marksObtained,
  totalMarks: 100,
  term: "Term 1",
  academicYear: "2025/2026",
  ...change,
});

describe("recording grades", () => {
  it.each([
    [90, "A+"],
    [89.9, "A"],
    [80, "A"],
    [70, "B+"],
    [60, "B"],
    [50, "C+"],
    [40, "C"],
    [35, "D"],
    [34.9, "F"],
    [0, "F"],
  ])("gives %d%% the grade %s", async (marks, grade) => {
    const teacher = await createUser("teacher");
    const { student } = await createStudent();
    const res = await as(teacher).post("/grades", result(student.id, marks));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ percentage: marks, grade, subject: "Mathematics" });
  });

  it("works out the percentage when the total is not 100", async () => {
    const teacher = await createUser("teacher");
    const { student } = await createStudent();
    const res = await as(teacher).post("/grades", result(student.id, 27, { totalMarks: 40 }));
    expect(res.body.data).toMatchObject({ percentage: 67.5, grade: "B" });
  });

  it("updates the letter grade when the marks change", async () => {
    const teacher = await createUser("teacher");
    const { student } = await createStudent();
    const { id } = (await as(teacher).post("/grades", result(student.id, 45))).body.data;
    const res = await as(teacher).put(`/grades/${id}`, { marksObtained: 85 });
    expect(res.body.data).toMatchObject({ marksObtained: 85, percentage: 85, grade: "A", examType: "Mid-Term Exam" });
  });

  it("averages grade points into a GPA", async () => {
    const teacher = await createUser("teacher");
    const { student } = await createStudent();
    await as(teacher).post("/grades", result(student.id, 85));
    await as(teacher).post("/grades", result(student.id, 60, { subject: "French" }));
    const res = await as(teacher).get(`/grades/gpa/${student.id}`);
    expect(res.body.data).toEqual({ studentId: student.id, gpa: 3.5, totalSubjects: 2 });
  });

  it("deletes a grade", async () => {
    const teacher = await createUser("teacher");
    const { student } = await createStudent();
    const { id } = (await as(teacher).post("/grades", result(student.id, 45))).body.data;
    expect((await as(teacher).delete(`/grades/${id}`)).status).toBe(200);
    expect((await as(teacher).get(`/grades/student/${student.id}`)).body.data).toEqual([]);
  });
});

describe("whose grades you can see", () => {
  it("shows students their own grades and nobody else's", async () => {
    const teacher = await createUser("teacher");
    const mine = await createStudent();
    const other = await createStudent();
    await as(teacher).post("/grades", result(mine.student.id, 72));

    const own = await as(mine.user).get(`/grades/student/${mine.student.id}`);
    expect(own.body.data).toHaveLength(1);
    expect((await as(mine.user).get(`/grades/gpa/${mine.student.id}`)).status).toBe(200);

    const parent = await createUser("parent");
    for (const outsider of [other.user, parent]) {
      expect((await as(outsider).get(`/grades/student/${mine.student.id}`)).status).toBe(403);
      expect((await as(outsider).get(`/grades/gpa/${mine.student.id}`)).status).toBe(403);
    }
  });
});
