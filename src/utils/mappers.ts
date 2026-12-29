import type { users, students, teachers, classes, grades, attendance, fees, announcements } from "../models/schema.js";
import { shownStatus } from "./accountStatus.js";

type UserRow = typeof users.$inferSelect;
type StudentRow = typeof students.$inferSelect;
type TeacherRow = typeof teachers.$inferSelect;
type ClassRow = typeof classes.$inferSelect;
type GradeRow = typeof grades.$inferSelect;
type AttendanceRow = typeof attendance.$inferSelect;
type FeeRow = typeof fees.$inferSelect;
type AnnouncementRow = typeof announcements.$inferSelect;

export function toUserDto(row: UserRow) {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    role: row.role,
    phone: row.phone,
    address: row.address,
    avatarUrl: row.avatar,
    status: row.status,
    emailVerified: !!row.emailVerified,
    lastLoginAt: row.lastLogin?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toStudentDto(row: StudentRow & { user: UserRow; currentClass?: ClassRow | null }) {
  return {
    id: row.id,
    userId: row.userId,
    admissionNumber: row.admissionNumber,
    admissionDate: row.admissionDate.toISOString(),
    firstName: row.user.firstName,
    lastName: row.user.lastName,
    dateOfBirth: row.user.dateOfBirth?.toISOString() ?? null,
    gender: row.user.gender,
    email: row.user.email,
    phone: row.user.phone,
    bloodGroup: row.bloodGroup,

    classId: row.currentClassId,
    className: row.currentClass?.name ?? "",
    section: row.section ?? row.currentClass?.section ?? "",
    rollNumber: row.rollNumber ?? "",

    fatherName: row.fatherName,
    fatherOccupation: row.fatherOccupation,
    fatherPhone: row.fatherPhone,
    motherName: row.motherName,
    motherOccupation: row.motherOccupation,
    motherPhone: row.motherPhone,
    guardianName: row.guardianName,
    guardianRelation: row.guardianRelation,
    guardianPhone: row.guardianPhone,

    medicalConditions: row.medicalConditions,
    allergies: row.allergies,
    emergencyContactName: row.emergencyContactName,
    emergencyContactPhone: row.emergencyContactPhone,

    transportMode: row.transportMode,
    busRoute: row.busRoute,

    address: row.user.address,

    status: shownStatus(row.isActive, row.user.status),
    avatarUrl: row.user.avatar,

    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toTeacherDto(row: TeacherRow & { user: UserRow }) {
  return {
    id: row.id,
    userId: row.userId,
    employeeId: row.employeeId,
    firstName: row.user.firstName,
    lastName: row.user.lastName,
    email: row.user.email,
    phone: row.user.phone,
    designation: row.designation,
    department: row.department ?? "",
    qualification: row.qualification ?? "",
    specialization: row.specialization,
    experienceYears: row.experience ?? 0,
    joiningDate: row.joiningDate.toISOString(),
    salary: row.salary ? Number(row.salary) : null,
    teacherType: row.teacherType,

    bankName: row.bankName,
    accountNumber: row.bankAccountNumber,
    accountName: null,
    sortCode: null,

    emergencyContactName: row.emergencyContactName,
    emergencyContactPhone: row.emergencyContactPhone,
    bio: row.bio,

    status: shownStatus(row.isActive, row.user.status),
    avatarUrl: row.user.avatar,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toClassDto(row: ClassRow & { classTeacher?: (TeacherRow & { user: UserRow }) | null }) {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    section: row.section ?? "",
    academicYear: row.academicYear,
    grade: row.grade != null ? String(row.grade) : "",
    capacity: row.capacity ?? 0,
    currentStrength: row.currentStrength ?? 0,
    classTeacherId: row.classTeacherId,
    classTeacherName: row.classTeacher ? `${row.classTeacher.user.firstName} ${row.classTeacher.user.lastName}` : null,
    classroom: row.classroom,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toGradeDto(
  row: GradeRow & {
    student?: (StudentRow & { user: UserRow }) | null;
    subject?: { name: string } | null;
    exam?: { name: string; type: string; academicYear: string | null; term: string | null } | null;
  },
) {
  return {
    id: row.id,
    studentId: row.studentId,
    studentName: row.student ? `${row.student.user.firstName} ${row.student.user.lastName}` : undefined,
    subject: row.subject?.name ?? "",
    examType: row.exam?.type ?? "",
    examName: row.exam?.name,
    marksObtained: row.marksObtained ? Number(row.marksObtained) : 0,
    totalMarks: row.totalMarks ? Number(row.totalMarks) : 0,
    percentage: row.percentage ? Number(row.percentage) : 0,
    grade: row.grade ?? "",
    gradePoint: row.gradePoint ? Number(row.gradePoint) : 0,
    remarks: row.remarks,
    term: row.exam?.term ?? "",
    academicYear: row.exam?.academicYear ?? "",
    createdAt: row.createdAt.toISOString(),
  };
}

export function toAttendanceDto(row: AttendanceRow & { student?: (StudentRow & { user: UserRow }) | null; class?: ClassRow | null }) {
  return {
    id: row.id,
    studentId: row.studentId,
    studentName: row.student ? `${row.student.user.firstName} ${row.student.user.lastName}` : "",
    rollNumber: row.student?.rollNumber ?? undefined,
    classId: row.classId,
    className: row.class?.name,
    date: row.date.toISOString(),
    status: row.status,
    remarks: row.remarks,
    markedById: row.markedBy ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toFeeDto(row: FeeRow & { student?: (StudentRow & { user: UserRow }) | null; class?: ClassRow | null }) {
  return {
    id: row.id,
    studentId: row.studentId,
    studentName: row.student ? `${row.student.user.firstName} ${row.student.user.lastName}` : "",
    admissionNumber: row.student?.admissionNumber,
    className: row.class?.name,
    feeType: row.type,
    description: row.description,
    amount: Number(row.amount),
    discount: row.discount ? Number(row.discount) : 0,
    fine: row.fine ? Number(row.fine) : 0,
    paidAmount: row.amountPaid ? Number(row.amountPaid) : 0,
    balance: Number(row.balance),
    status: row.status,
    dueDate: row.dueDate.toISOString(),
    academicYear: row.academicYear ?? "",
    term: row.term ?? "",
    receiptNumber: row.receiptNumber,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toAnnouncementDto(row: AnnouncementRow & { targetClass?: ClassRow | null; author?: UserRow | null }) {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    type: row.type,
    priority: row.priority,
    targetAudience: row.targetAudience ?? "all",
    targetClassId: row.targetClassId,
    targetClassName: row.targetClass?.name ?? null,
    isImportant: !!row.isImportant,
    status: row.isPublished ? "published" : "draft",
    publishedAt: row.publishedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    authorId: row.publishedBy ?? undefined,
    authorName: row.author ? `${row.author.firstName} ${row.author.lastName}` : undefined,
    createdAt: row.createdAt.toISOString(),
  };
}
