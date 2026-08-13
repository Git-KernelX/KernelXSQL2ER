/**
 * Example SQL schema for KernelX SQL → ER.
 *
 * Demonstrates: primary keys, foreign keys, NOT NULL, UNIQUE,
 * multiple tables, and 1:N / N:1 relationships.
 */

export const EXAMPLE_SQL = `-- KernelX SQL → ER — Example Schema
-- A university attendance tracking system

CREATE TABLE students (
    id UUID PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    enrolled_at DATE DEFAULT CURRENT_DATE
);

CREATE TABLE subjects (
    id UUID PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20) UNIQUE NOT NULL,
    credits INTEGER DEFAULT 3
);

CREATE TABLE lectures (
    id UUID PRIMARY KEY,
    subject_id UUID NOT NULL,
    lecture_date DATE NOT NULL,
    room VARCHAR(50),
    FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

CREATE TABLE attendance (
    id UUID PRIMARY KEY,
    lecture_id UUID NOT NULL,
    student_id UUID NOT NULL,
    status VARCHAR(20) NOT NULL,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lecture_id) REFERENCES lectures(id),
    FOREIGN KEY (student_id) REFERENCES students(id)
);
`;
