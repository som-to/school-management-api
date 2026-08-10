import { relations } from "drizzle-orm";
import {
  users,
  students,
  teachers,
  classes,
  subjects,
  teacherSubjects,
  enrollments,
  exams,
  grades,
  attendance,
  fees,
  announcements,
  timetable,
} from "./schema.js";

export const usersRelations = relations(users, ({ one }) => ({
  student: one(students, { fields: [users.id], references: [students.userId] }),
  teacher: one(teachers, { fields: [users.id], references: [teachers.userId] }),
}));

export const classesRelations = relations(classes, ({ one, many }) => ({
  classTeacher: one(teachers, { fields: [classes.classTeacherId], references: [teachers.id] }),
  students: many(students),
  subjects: many(subjects),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  user: one(users, { fields: [students.userId], references: [users.id] }),
  currentClass: one(classes, { fields: [students.currentClassId], references: [classes.id] }),
  enrollments: many(enrollments),
  grades: many(grades),
  attendance: many(attendance),
  fees: many(fees),
}));

export const teachersRelations = relations(teachers, ({ one, many }) => ({
  user: one(users, { fields: [teachers.userId], references: [users.id] }),
  subjects: many(teacherSubjects),
}));

export const subjectsRelations = relations(subjects, ({ one, many }) => ({
  class: one(classes, { fields: [subjects.classId], references: [classes.id] }),
  teachers: many(teacherSubjects),
}));

export const teacherSubjectsRelations = relations(teacherSubjects, ({ one }) => ({
  teacher: one(teachers, { fields: [teacherSubjects.teacherId], references: [teachers.id] }),
  subject: one(subjects, { fields: [teacherSubjects.subjectId], references: [subjects.id] }),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  student: one(students, { fields: [enrollments.studentId], references: [students.id] }),
  class: one(classes, { fields: [enrollments.classId], references: [classes.id] }),
}));

export const examsRelations = relations(exams, ({ one, many }) => ({
  class: one(classes, { fields: [exams.classId], references: [classes.id] }),
  subject: one(subjects, { fields: [exams.subjectId], references: [subjects.id] }),
  grades: many(grades),
}));

export const gradesRelations = relations(grades, ({ one }) => ({
  student: one(students, { fields: [grades.studentId], references: [students.id] }),
  exam: one(exams, { fields: [grades.examId], references: [exams.id] }),
  subject: one(subjects, { fields: [grades.subjectId], references: [subjects.id] }),
}));

export const attendanceRelations = relations(attendance, ({ one }) => ({
  student: one(students, { fields: [attendance.studentId], references: [students.id] }),
  class: one(classes, { fields: [attendance.classId], references: [classes.id] }),
}));

export const feesRelations = relations(fees, ({ one }) => ({
  student: one(students, { fields: [fees.studentId], references: [students.id] }),
  class: one(classes, { fields: [fees.classId], references: [classes.id] }),
}));

export const announcementsRelations = relations(announcements, ({ one }) => ({
  targetClass: one(classes, { fields: [announcements.targetClassId], references: [classes.id] }),
  author: one(users, { fields: [announcements.publishedBy], references: [users.id] }),
}));

export const timetableRelations = relations(timetable, ({ one }) => ({
  class: one(classes, { fields: [timetable.classId], references: [classes.id] }),
  subject: one(subjects, { fields: [timetable.subjectId], references: [subjects.id] }),
  teacher: one(teachers, { fields: [timetable.teacherId], references: [teachers.id] }),
}));
