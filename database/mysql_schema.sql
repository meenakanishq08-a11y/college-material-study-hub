-- College Material Study Hub - MySQL Schema
-- Bansal Institute of Science & Technology, Bhopal (CSE)

CREATE DATABASE IF NOT EXISTS college_study_hub;
USE college_study_hub;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  enrollment_no VARCHAR(40),
  department_code VARCHAR(20) DEFAULT 'CSE',
  semester INT DEFAULT 5,
  role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS subjects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  department_code VARCHAR(20) NOT NULL,
  semester INT NOT NULL,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(150) NOT NULL,
  UNIQUE KEY uq_dept_sem_sub (department_code, semester, code)
);

CREATE TABLE IF NOT EXISTS materials (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  department_code VARCHAR(20) NOT NULL,
  semester INT NOT NULL,
  subject_id INT NOT NULL,
  material_type ENUM('Notes', 'Assignment', 'PYQ', 'Important Questions', 'Lab Manual') NOT NULL,
  unit VARCHAR(60),
  file_name VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  file_size INT NOT NULL DEFAULT 0,
  mime_type VARCHAR(100) DEFAULT 'application/pdf',
  uploaded_by INT,
  downloads INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id INT NOT NULL,
  material_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, material_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE
);
