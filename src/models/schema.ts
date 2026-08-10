import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  integer,
  numeric,
  time,
} from "drizzle-orm/pg-core";

// ============================================================================
// Enums (only columns that are actually typed as pg enums in the DB)
// ============================================================================

export const genderEnum = pgEnum("gender", ["male", "female", "other"]);
export const userRoleEnum = pgEnum("user_role", ["admin", "teacher", "student", "parent"]);
export const userStatusEnum = pgEnum("user_status", ["active", "inactive", "suspended", "pending"]);

// ============================================================================
// users
// ============================================================================

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  password: text("password").notNull(),
  firstName: varchar("first_name", { length: 100 }).notNull(),
  lastName: varchar("last_name", { length: 100 }).notNull(),
  middleName: varchar("middle_name", { length: 100 }),
  phone: varchar("phone", { length: 20 }),
  avatar: text("avatar"),
  dateOfBirth: timestamp("date_of_birth"),
  gender: genderEnum("gender"),
  address: text("address"),
  city: varchar("city", { length: 100 }),
  state: varchar("state", { length: 100 }),
  country: varchar("country", { length: 100 }),
  postalCode: varchar("postal_code", { length: 20 }),
  role: userRoleEnum("role").notNull().default("student"),
  status: userStatusEnum("status").notNull().default("pending"),
  emailVerified: boolean("email_verified").default(false),
  lastLogin: timestamp("last_login"),
  refreshToken: text("refresh_token"),
  passwordResetToken: text("password_reset_token"),
  passwordResetExpires: timestamp("password_reset_expires"),
  emailVerificationToken: text("email_verification_token"),
  emailVerificationExpires: timestamp("email_verification_expires"),
  failedLoginAttempts: varchar("failed_login_attempts", { length: 10 }).default("0"),
  lockUntil: timestamp("lock_until"),
  metadata: text("metadata"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// classes
// ============================================================================

export const classes = pgTable("classes", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 100 }).notNull(),
  code: varchar("code", { length: 50 }).notNull().unique(),
  section: varchar("section", { length: 50 }),
  academicYear: varchar("academic_year", { length: 20 }).notNull(),
  grade: integer("grade"),
  capacity: integer("capacity").default(50),
  currentStrength: integer("current_strength").default(0),
  classTeacherId: uuid("class_teacher_id").references((): any => teachers.id),
  classroom: varchar("classroom", { length: 100 }),
  floor: varchar("floor", { length: 50 }),
  description: text("description"),
  status: varchar("status", { length: 50 }).default("active"),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// students
// ============================================================================

export const students = pgTable("students", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  admissionNumber: varchar("admission_number", { length: 50 }).notNull().unique(),
  rollNumber: varchar("roll_number", { length: 50 }),
  admissionDate: timestamp("admission_date").notNull(),
  currentClassId: uuid("current_class_id").references(() => classes.id),
  section: varchar("section", { length: 50 }),
  bloodGroup: varchar("blood_group", { length: 5 }),
  caste: varchar("caste", { length: 100 }),
  religion: varchar("religion", { length: 100 }),
  nationality: varchar("nationality", { length: 100 }),
  motherTongue: varchar("mother_tongue", { length: 50 }),
  fatherName: varchar("father_name", { length: 200 }),
  fatherOccupation: varchar("father_occupation", { length: 200 }),
  fatherPhone: varchar("father_phone", { length: 20 }),
  motherName: varchar("mother_name", { length: 200 }),
  motherOccupation: varchar("mother_occupation", { length: 200 }),
  motherPhone: varchar("mother_phone", { length: 20 }),
  guardianName: varchar("guardian_name", { length: 200 }),
  guardianPhone: varchar("guardian_phone", { length: 20 }),
  guardianRelation: varchar("guardian_relation", { length: 50 }),
  previousSchool: varchar("previous_school", { length: 255 }),
  medicalConditions: text("medical_conditions"),
  allergies: text("allergies"),
  emergencyContactName: varchar("emergency_contact_name", { length: 200 }),
  emergencyContactPhone: varchar("emergency_contact_phone", { length: 20 }),
  emergencyContactRelation: varchar("emergency_contact_relation", { length: 50 }),
  transportMode: varchar("transport_mode", { length: 50 }),
  busRoute: varchar("bus_route", { length: 100 }),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// teachers
// ============================================================================

export const teachers = pgTable("teachers", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  employeeId: varchar("employee_id", { length: 50 }).notNull().unique(),
  designation: varchar("designation", { length: 100 }).notNull(),
  department: varchar("department", { length: 100 }),
  qualification: varchar("qualification", { length: 100 }),
  specialization: varchar("specialization", { length: 200 }),
  experience: integer("experience"),
  joiningDate: timestamp("joining_date").notNull(),
  leavingDate: timestamp("leaving_date"),
  salary: numeric("salary", { precision: 10, scale: 2 }),
  teacherType: varchar("teacher_type", { length: 50 }).default("permanent"),
  bankName: varchar("bank_name", { length: 100 }),
  bankAccountNumber: varchar("bank_account_number", { length: 50 }),
  bankIfsc: varchar("bank_ifsc", { length: 20 }),
  panNumber: varchar("pan_number", { length: 20 }),
  aadharNumber: varchar("aadhar_number", { length: 20 }),
  emergencyContactName: varchar("emergency_contact_name", { length: 200 }),
  emergencyContactPhone: varchar("emergency_contact_phone", { length: 20 }),
  emergencyContactRelation: varchar("emergency_contact_relation", { length: 50 }),
  bio: text("bio"),
  certifications: text("certifications"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// subjects
// ============================================================================

export const subjects = pgTable("subjects", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 100 }).notNull(),
  code: varchar("code", { length: 50 }).notNull().unique(),
  type: varchar("type", { length: 50 }).default("core"),
  classId: uuid("class_id").references(() => classes.id),
  description: text("description"),
  creditHours: varchar("credit_hours", { length: 20 }),
  maxMarks: integer("max_marks").default(100),
  passMarks: integer("pass_marks").default(35),
  syllabus: text("syllabus"),
  textbook: varchar("textbook", { length: 255 }),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// teacher_subjects
// ============================================================================

export const teacherSubjects = pgTable("teacher_subjects", {
  id: uuid("id").primaryKey().defaultRandom(),
  teacherId: uuid("teacher_id")
    .notNull()
    .references(() => teachers.id, { onDelete: "cascade" }),
  subjectId: uuid("subject_id")
    .notNull()
    .references(() => subjects.id, { onDelete: "cascade" }),
  assignedDate: timestamp("assigned_date").defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ============================================================================
// enrollments
// ============================================================================

export const enrollments = pgTable("enrollments", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id")
    .notNull()
    .references(() => students.id, { onDelete: "cascade" }),
  classId: uuid("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" }),
  academicYear: varchar("academic_year", { length: 20 }).notNull(),
  section: varchar("section", { length: 50 }),
  rollNumber: varchar("roll_number", { length: 50 }),
  status: varchar("status", { length: 50 }).default("active"),
  enrollmentDate: timestamp("enrollment_date").notNull().defaultNow(),
  endDate: timestamp("end_date"),
  remarks: text("remarks"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// exams
// ============================================================================

export const exams = pgTable("exams", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 200 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(),
  classId: uuid("class_id").references(() => classes.id),
  subjectId: uuid("subject_id").references(() => subjects.id),
  examDate: timestamp("exam_date").notNull(),
  startTime: timestamp("start_time"),
  endTime: timestamp("end_time"),
  duration: integer("duration"),
  totalMarks: integer("total_marks").default(100),
  passMarks: integer("pass_marks").default(35),
  instructions: text("instructions"),
  venue: varchar("venue", { length: 200 }),
  invigilatorId: uuid("invigilator_id"),
  academicYear: varchar("academic_year", { length: 20 }),
  term: varchar("term", { length: 50 }),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// grades
// ============================================================================

export const grades = pgTable("grades", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id")
    .notNull()
    .references(() => students.id, { onDelete: "cascade" }),
  examId: uuid("exam_id").references(() => exams.id, { onDelete: "cascade" }),
  subjectId: uuid("subject_id").references(() => subjects.id),
  marksObtained: numeric("marks_obtained", { precision: 5, scale: 2 }),
  totalMarks: numeric("total_marks", { precision: 5, scale: 2 }),
  percentage: numeric("percentage", { precision: 5, scale: 2 }),
  grade: varchar("grade", { length: 10 }),
  gradePoint: numeric("grade_point", { precision: 3, scale: 2 }),
  remarks: text("remarks"),
  gradedBy: uuid("graded_by"),
  gradedAt: timestamp("graded_at"),
  status: varchar("status", { length: 50 }).default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// attendance
// ============================================================================

export const attendance = pgTable("attendance", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id")
    .notNull()
    .references(() => students.id, { onDelete: "cascade" }),
  classId: uuid("class_id").references(() => classes.id),
  date: timestamp("date").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("present"),
  checkInTime: timestamp("check_in_time"),
  checkOutTime: timestamp("check_out_time"),
  remarks: text("remarks"),
  markedBy: uuid("marked_by"),
  subjectId: uuid("subject_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// fees
// ============================================================================

export const fees = pgTable("fees", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id")
    .notNull()
    .references(() => students.id, { onDelete: "cascade" }),
  classId: uuid("class_id").references(() => classes.id),
  type: varchar("type", { length: 50 }).notNull(),
  description: text("description"),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  discount: numeric("discount", { precision: 10, scale: 2 }).default("0"),
  fine: numeric("fine", { precision: 10, scale: 2 }).default("0"),
  totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull(),
  amountPaid: numeric("amount_paid", { precision: 10, scale: 2 }).default("0"),
  balance: numeric("balance", { precision: 10, scale: 2 }).notNull(),
  status: varchar("status", { length: 50 }).default("pending"),
  dueDate: timestamp("due_date").notNull(),
  paidDate: timestamp("paid_date"),
  academicYear: varchar("academic_year", { length: 20 }),
  term: varchar("term", { length: 50 }),
  receiptNumber: varchar("receipt_number", { length: 100 }),
  paymentMode: varchar("payment_mode", { length: 50 }),
  transactionId: varchar("transaction_id", { length: 200 }),
  remarks: text("remarks"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// announcements
// ============================================================================

export const announcements = pgTable("announcements", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: varchar("title", { length: 255 }).notNull(),
  content: text("content").notNull(),
  type: varchar("type", { length: 50 }).default("general"),
  priority: varchar("priority", { length: 50 }).default("medium"),
  targetAudience: varchar("target_audience", { length: 100 }),
  targetClassId: uuid("target_class_id").references(() => classes.id),
  publishedBy: uuid("published_by").references(() => users.id),
  publishedAt: timestamp("published_at"),
  expiresAt: timestamp("expires_at"),
  isPublished: boolean("is_published").default(false),
  isImportant: boolean("is_important").default(false),
  attachments: text("attachments"),
  views: varchar("views", { length: 10 }).default("0"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// timetable
// ============================================================================

export const timetable = pgTable("timetable", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" }),
  subjectId: uuid("subject_id").references(() => subjects.id),
  teacherId: uuid("teacher_id").references(() => teachers.id),
  dayOfWeek: varchar("day_of_week", { length: 20 }).notNull(),
  startTime: time("start_time").notNull(),
  endTime: time("end_time").notNull(),
  room: varchar("room", { length: 100 }),
  period: integer("period"),
  academicYear: varchar("academic_year", { length: 20 }),
  term: varchar("term", { length: 50 }),
  remarks: text("remarks"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ============================================================================
// audit_logs
// ============================================================================

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id),
  action: varchar("action", { length: 100 }).notNull(),
  entity: varchar("entity", { length: 100 }),
  entityId: uuid("entity_id"),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  ipAddress: varchar("ip_address", { length: 50 }),
  userAgent: text("user_agent"),
  metadata: text("metadata"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
